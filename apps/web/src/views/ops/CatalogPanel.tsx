import { useCallback, useEffect, useState } from 'react';
import { userHasRole, type ChecklistAddonDto, type RoomBlockDto } from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { useAuth } from '../../context/AuthContext.js';
import { useLocale } from '../../context/LocaleContext.js';
import { AddonsSection } from './AddonsSection.js';
import { RoomBlocksSection } from './RoomBlocksSection.js';

export function CatalogPanel() {
  const { user } = useAuth();
  const { t } = useLocale();
  const [roomBlocks, setRoomBlocks] = useState<RoomBlockDto[]>([]);
  const [addons, setAddons] = useState<ChecklistAddonDto[]>([]);
  const [seedInfo, setSeedInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setError(null);
    try {
      const [rbRes, adRes] = await Promise.all([
        catalogApi.listRoomBlocks(),
        catalogApi.listAddons(),
      ]);
      setRoomBlocks(rbRes.roomBlocks);
      setAddons(adRes.addons);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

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

      <RoomBlocksSection roomBlocks={roomBlocks} onChanged={loadCatalog} onError={setError} />
      <AddonsSection addons={addons} onChanged={loadCatalog} onError={setError} />
    </div>
  );
}
