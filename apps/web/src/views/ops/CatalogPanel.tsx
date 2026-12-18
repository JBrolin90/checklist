import { useCallback, useEffect, useState } from 'react';
import { userHasRole, type ChecklistAddonDto, type RoomBlockDto } from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { useAuth } from '../../context/AuthContext.js';
import { useLocale } from '../../context/LocaleContext.js';
import { AddonsSection } from './AddonsSection.js';
import { RoomBlocksSection } from './RoomBlocksSection.js';

export function CatalogPanel() {
  const { user } = useAuth();
  const { locale, t } = useLocale();
  const [roomBlocks, setRoomBlocks] = useState<RoomBlockDto[]>([]);
  const [addons, setAddons] = useState<ChecklistAddonDto[]>([]);
  const [selectedBlockId, setSelectedBlockId] = useState('');
  const [seedInfo, setSeedInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setError(null);
    try {
      const [rbRes, adRes] = await Promise.all([
        catalogApi.listRoomBlocks(locale),
        catalogApi.listAddons(locale),
      ]);
      setRoomBlocks(rbRes.roomBlocks);
      setAddons(adRes.addons);
      setSelectedBlockId((prev) => prev || rbRes.roomBlocks[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [locale, t]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const handleSeed = async () => {
    setError(null);
    setSeedInfo(null);
    try {
      const res = await catalogApi.seedCatalog(false);
      setSeedInfo(JSON.stringify(res.summary));
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const isSysAdmin = user ? userHasRole(user, 'sys_admin') : false;
  const activeBlock = roomBlocks.find((b) => b.id === selectedBlockId) ?? roomBlocks[0] ?? null;

  return (
    <div className="cl-stack">
      <div className="cl-row-between">
        <h2 style={{ margin: 0 }}>{t('opsLead.catalog')}</h2>
        {isSysAdmin && (
          <button type="button" className="cl-btn cl-btn-primary" onClick={() => void handleSeed()}>
            {t('opsLead.seedSwedishCatalog')}
          </button>
        )}
      </div>

      {error && <div className="cl-error">{error}</div>}
      {seedInfo && <div className="cl-banner-info cl-mono">{seedInfo}</div>}

      <RoomBlocksSection
        roomBlocks={roomBlocks}
        selectedBlockId={activeBlock?.id ?? ''}
        onSelectBlockId={setSelectedBlockId}
        onChanged={loadCatalog}
        onError={setError}
      />
      <AddonsSection
        addons={addons}
        roomBlocks={roomBlocks}
        activeRoomBlockId={activeBlock?.id ?? null}
        onChanged={loadCatalog}
        onError={setError}
      />
    </div>
  );
}
