import { useCallback, useEffect, useRef, useState } from 'react';
import {
  userHasRole,
  type CatalogItemDto,
  type ChecklistTemplateDto,
  type JobTypeDto,
  type RoomBlockDto,
} from '@checklist/shared';
import { catalogApi } from '../../../api/catalog-endpoints.js';
import { api } from '../../../api/endpoints.js';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useAuth } from '../../../context/AuthContext.js';
import { useLocale } from '../../../context/LocaleContext.js';
import { TranslationProgressBanner } from '../../../components/TranslationProgressBanner.js';
import { ItemsLibraryTab } from './ItemsLibraryTab.js';
import { JobTypesLibraryTab } from './JobTypesLibraryTab.js';
import { PremiseTypesLibraryTab } from './PremiseTypesLibraryTab.js';
import { RoomTypesLibraryTab } from './RoomTypesLibraryTab.js';

type LibrarySubTab = 'items' | 'rooms' | 'premises' | 'jobTypes';

export function LibraryPanel() {
  const { user } = useAuth();
  const { locale, t } = useLocale();
  const [subTab, setSubTab] = useState<LibrarySubTab>('items');
  const [catalogItems, setCatalogItems] = useState<CatalogItemDto[]>([]);
  const [roomBlocks, setRoomBlocks] = useState<RoomBlockDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [seedInfo, setSeedInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [translateProgress, setTranslateProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runTokenRef = useRef(0);

  const loadAll = useCallback(async () => {
    const token = ++runTokenRef.current;
    setError(null);
    setLoading(true);
    setTranslateProgress(null);
    try {
      const [ciRes, rbRes, tplRes, jtRes] = await Promise.all([
        libraryApi.listCatalogItems(locale, 'cache'),
        catalogApi.listRoomBlocks(locale),
        api.listTemplates(locale),
        api.listJobTypes(locale),
      ]);
      if (token !== runTokenRef.current) return;
      setCatalogItems(ciRes.items);
      setRoomBlocks(rbRes.roomBlocks);
      setTemplates(tplRes.templates);
      setJobTypes(jtRes.jobTypes);
      setLoading(false);

      const missingIds = ciRes.missingTranslationItemIds ?? [];
      if (missingIds.length === 0) return;

      const chunkSize = 10;
      let done = 0;
      setTranslateProgress({ done: 0, total: missingIds.length });
      for (let i = 0; i < missingIds.length; i += chunkSize) {
        if (token !== runTokenRef.current) return;
        const chunk = missingIds.slice(i, i + chunkSize);
        const trRes = await libraryApi.translatePendingItems({ lang: locale, itemIds: chunk });
        if (token !== runTokenRef.current) return;
        const byId = new Map(trRes.translatedItems.map((tItem) => [tItem.id, tItem]));
        setCatalogItems((prev) =>
          prev.map((item) => {
            const hit = byId.get(item.id);
            return hit ? { ...item, ...hit } : item;
          }),
        );
        done += chunk.length;
        setTranslateProgress({ done: Math.min(done, missingIds.length), total: missingIds.length });
      }
      if (token === runTokenRef.current) setTranslateProgress(null);
    } catch (err) {
      if (token !== runTokenRef.current) return;
      setError(err instanceof Error ? err.message : t('error.unknownError'));
      setLoading(false);
      setTranslateProgress(null);
    }
  }, [locale, t]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSeed = async () => {
    setError(null);
    setSeedInfo(null);
    try {
      const res = await catalogApi.seedCatalog(false);
      setSeedInfo(JSON.stringify(res.summary));
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const isSysAdmin = user ? userHasRole(user, 'sys_admin') : false;

  const subTabs: Array<{ id: LibrarySubTab; label: string }> = [
    { id: 'items', label: `${t('library.items')} (${catalogItems.filter((i) => i.isActive).length})` },
    { id: 'rooms', label: `${t('library.roomTypes')} (${roomBlocks.filter((b) => b.isActive).length})` },
    { id: 'premises', label: `${t('library.premiseTypes')} (${templates.filter((tpl) => tpl.isActive).length})` },
    { id: 'jobTypes', label: `${t('library.jobTypes')} (${jobTypes.length})` },
  ];

  return (
    <div className="cl-stack">
      <div className="cl-row-between">
        <div className="cl-tabs" role="tablist">
          {subTabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={subTab === entry.id}
              className={`cl-tab ${subTab === entry.id ? 'cl-tab-active' : ''}`}
              onClick={() => setSubTab(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {isSysAdmin && (
          <button type="button" className="cl-btn cl-btn-primary cl-btn-sm" onClick={() => void handleSeed()}>
            {t('opsLead.seedSwedishCatalog')}
          </button>
        )}
      </div>

      {loading && <TranslationProgressBanner label={t('library.translating')} />}
      {error && <div className="cl-error">{error}</div>}
      {seedInfo && <div className="cl-banner-info cl-mono">{seedInfo}</div>}

      {subTab === 'items' && (
        <ItemsLibraryTab
          items={catalogItems}
          roomBlocks={roomBlocks}
          translateProgress={translateProgress}
          onChanged={loadAll}
          onError={setError}
        />
      )}
      {subTab === 'rooms' && (
        <RoomTypesLibraryTab roomBlocks={roomBlocks} catalogItems={catalogItems} onChanged={loadAll} onError={setError} />
      )}
      {subTab === 'premises' && (
        <PremiseTypesLibraryTab templates={templates} jobTypes={jobTypes} roomBlocks={roomBlocks} onChanged={loadAll} onError={setError} />
      )}
      {subTab === 'jobTypes' && (
        <JobTypesLibraryTab jobTypes={jobTypes} onChanged={loadAll} onError={setError} />
      )}
    </div>
  );
}
