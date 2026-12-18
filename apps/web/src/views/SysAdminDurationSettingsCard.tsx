import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_OCCUPANCY_SETTINGS } from '@checklist/shared';
import { catalogApi } from '../api/catalog-endpoints.js';
import { useLocale } from '../context/LocaleContext.js';

export function SysAdminDurationSettingsCard({
  onError,
}: {
  onError: (msg: string) => void;
}) {
  const { t } = useLocale();
  const [baselineOccupants, setBaselineOccupants] = useState<number>(
    DEFAULT_OCCUPANCY_SETTINGS.baselineOccupants,
  );
  const [extraPerOccupant, setExtraPerOccupant] = useState<number>(
    DEFAULT_OCCUPANCY_SETTINGS.extraMinutesPerOccupant,
  );
  const [extraPerPet, setExtraPerPet] = useState<number>(
    DEFAULT_OCCUPANCY_SETTINGS.extraMinutesPerPet,
  );
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await catalogApi.getDurationSettings();
      setBaselineOccupants(res.settings.baselineOccupants);
      setExtraPerOccupant(res.settings.extraMinutesPerOccupant);
      setExtraPerPet(res.settings.extraMinutesPerPet);
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [onError, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    try {
      const res = await catalogApi.updateDurationSettings({
        baselineOccupants,
        extraMinutesPerOccupant: extraPerOccupant,
        extraMinutesPerPet: extraPerPet,
      });
      setBaselineOccupants(res.settings.baselineOccupants);
      setExtraPerOccupant(res.settings.extraMinutesPerOccupant);
      setExtraPerPet(res.settings.extraMinutesPerPet);
      setSavedMsg(t('admin.settingsSaved'));
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <form className="cl-card cl-stack" onSubmit={(e) => void handleSave(e)}>
      <h3 style={{ margin: 0 }}>{t('admin.durationDefaults')}</h3>
      {savedMsg && <div className="cl-banner-info">{savedMsg}</div>}
      <div className="cl-grid-2">
        <label className="cl-label">
          {t('admin.baselineOccupants')}
          <input
            type="number"
            className="cl-input"
            min={0}
            max={50}
            value={baselineOccupants}
            onChange={(e) => setBaselineOccupants(Number(e.target.value))}
          />
        </label>
        <label className="cl-label">
          {t('admin.extraMinPerOccupant')}
          <input
            type="number"
            className="cl-input"
            min={0}
            max={120}
            value={extraPerOccupant}
            onChange={(e) => setExtraPerOccupant(Number(e.target.value))}
          />
        </label>
        <label className="cl-label">
          {t('admin.extraMinPerPet')}
          <input
            type="number"
            className="cl-input"
            min={0}
            max={120}
            value={extraPerPet}
            onChange={(e) => setExtraPerPet(Number(e.target.value))}
          />
        </label>
      </div>
      <div>
        <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
      </div>
    </form>
  );
}
