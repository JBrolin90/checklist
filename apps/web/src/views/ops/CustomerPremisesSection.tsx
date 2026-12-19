import { useState } from 'react';
import {
  formatDwellingType,
  formatScheduleRule,
  type ChecklistTemplateDto,
  type SiteDto,
  type SiteScheduleDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface CustomerPremisesSectionProps {
  customerId: string;
  linkedSites: SiteDto[];
  unconnectedSites: SiteDto[];
  schedulesBySite: Map<string, SiteScheduleDto[]>;
  templates: ChecklistTemplateDto[];
  onChanged: () => Promise<void>;
  onOpenPremise: (siteId: string) => void;
  onError: (msg: string) => void;
}

export function CustomerPremisesSection({
  customerId,
  linkedSites,
  unconnectedSites,
  schedulesBySite,
  templates,
  onChanged,
  onOpenPremise,
  onError,
}: CustomerPremisesSectionProps) {
  const { locale, t } = useLocale();
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [busy, setBusy] = useState(false);

  const tplById = new Map(templates.map((tpl) => [tpl.id, tpl]));

  const handleConnect = async () => {
    if (!selectedSiteId) return;
    setBusy(true);
    try {
      await api.updateSite(selectedSiteId, { customerId });
      setSelectedSiteId('');
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async (siteId: string) => {
    setBusy(true);
    try {
      await api.updateSite(siteId, { customerId: null });
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setBusy(true);
    try {
      await api.createSite({
        customerId,
        name: newName.trim(),
        address: newAddress.trim() || undefined,
      });
      setNewName('');
      setNewAddress('');
      setShowCreate(false);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cl-stack" style={{ gap: 8 }}>
      <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {unconnectedSites.length > 0 ? (
          <>
            <select
              className="cl-select"
              style={{ flex: '1 1 220px' }}
              aria-label={t('customer.selectUnconnectedPremise')}
              value={selectedSiteId}
              disabled={busy}
              onChange={(e) => setSelectedSiteId(e.target.value)}
            >
              <option value="">{t('customer.selectUnconnectedPremise')}</option>
              {unconnectedSites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.address && s.address !== s.name ? `${s.name} (${s.address})` : s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="cl-btn cl-btn-sm cl-btn-primary"
              disabled={busy || !selectedSiteId}
              onClick={() => void handleConnect()}
            >
              {t('customer.connectPremise')}
            </button>
          </>
        ) : (
          <span className="cl-muted" style={{ flex: 1 }}>
            {t('customer.noUnconnectedPremises')}
          </span>
        )}
        <button
          type="button"
          className="cl-btn cl-btn-sm"
          disabled={busy}
          onClick={() => setShowCreate((prev) => !prev)}
        >
          + {t('customer.createPremise')}
        </button>
      </div>

      {showCreate && (
        <div className="cl-list-item cl-stack" style={{ gap: 8 }}>
          <div className="cl-grid-2">
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('premise.name')}</span>
              <input
                className="cl-input"
                placeholder={t('premise.name')}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('premise.address')}</span>
              <input
                className="cl-input"
                placeholder={t('premise.addressPlaceholder')}
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
              />
            </label>
          </div>
          <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
            <button type="button" className="cl-btn cl-btn-sm" disabled={busy} onClick={() => setShowCreate(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-sm cl-btn-primary"
              disabled={busy || !newName.trim()}
              onClick={() => void handleCreate()}
            >
              {t('customer.createPremise')}
            </button>
          </div>
        </div>
      )}

      {linkedSites.length === 0 ? (
        <div className="cl-muted">{t('customer.noPremises')}</div>
      ) : (
        <ul className="cl-list">
          {linkedSites.map((s) => {
            const sRules = schedulesBySite.get(s.id) ?? [];
            const tpl = s.baseTemplateId ? tplById.get(s.baseTemplateId) : undefined;
            const meta = [
              tpl?.translatedName ?? tpl?.name,
              s.dwellingType ? formatDwellingType(s.dwellingType, locale) : null,
              s.address,
            ].filter(Boolean).join(' · ');
            return (
              <li key={s.id} className="cl-list-item cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <div className="cl-stack" style={{ gap: 2, minWidth: 160, flex: 1 }}>
                  <strong>{s.name}</strong>
                  <span className="cl-muted">{meta || '—'}</span>
                  {sRules.length > 0 && (
                    <div className="cl-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                      {sRules.map((r) => (
                        <span key={r.id} className="cl-badge cl-badge-accent">
                          {formatScheduleRule(r, locale)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="cl-row" style={{ gap: 6 }}>
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => onOpenPremise(s.id)}>
                    {t('customer.customize')}
                  </button>
                  <button
                    type="button"
                    className="cl-btn cl-btn-sm cl-btn-danger"
                    disabled={busy}
                    onClick={() => void handleDisconnect(s.id)}
                  >
                    {t('customer.disconnectPremise')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
