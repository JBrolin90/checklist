import { useCallback, useEffect, useState } from 'react';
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
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [ciRes, rbRes, tplRes, jtRes] = await Promise.all([
        libraryApi.listCatalogItems(locale),
        catalogApi.listRoomBlocks(locale),
        api.listTemplates(),
        api.listJobTypes(locale),
      ]);
      setCatalogItems(ciRes.items);
      setRoomBlocks(rbRes.roomBlocks);
      setTemplates(tplRes.templates);
      setJobTypes(jtRes.jobTypes);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setLoading(false);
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
    { id: 'rooms', label: `${t('library.roomTypes')} (${roomBlocks.length})` },
    { id: 'premises', label: `${t('library.premiseTypes')} (${templates.length})` },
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

      {loading && (
        <div className="cl-banner-info" role="status" aria-live="polite">
          {t('library.translating')}
        </div>
      )}
      {error && <div className="cl-error">{error}</div>}
      {seedInfo && <div className="cl-banner-info cl-mono">{seedInfo}</div>}

      {subTab === 'items' && (
        <ItemsLibraryTab items={catalogItems} onChanged={loadAll} onError={setError} />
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
