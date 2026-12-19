import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  ChecklistTemplateDto,
  CustomerDto,
  JobTypeDto,
  RoomBlockDto,
  SiteDto,
  SiteRoomDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { api } from '../../api/endpoints.js';
import { CollapsibleSection } from '../../components/CollapsibleSection.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SitePricingProfileForm } from './SitePricingProfileForm.js';
import { SiteRoomsEditor } from './SiteRoomsEditor.js';
import { SiteSchedulesEditor } from './SiteSchedulesEditor.js';

export interface PremiseEditorModalProps {
  site: SiteDto;
  customers: CustomerDto[];
  templates: ChecklistTemplateDto[];
  roomBlocks: RoomBlockDto[];
  jobTypes: JobTypeDto[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function PremiseEditorModal({
  site,
  customers,
  templates,
  roomBlocks,
  jobTypes,
  onClose,
  onChanged,
}: PremiseEditorModalProps) {
  const { locale, t } = useLocale();
  const [premiseName, setPremiseName] = useState(site.name);
  const [address, setAddress] = useState(site.address ?? '');
  const [customerId, setCustomerId] = useState(site.customerId ?? '');
  const [headerSaved, setHeaderSaved] = useState(false);
  const [rooms, setRooms] = useState<SiteRoomDto[]>([]);
  const [scheduleCount, setScheduleCount] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPremiseName(site.name);
    setAddress(site.address ?? '');
    setCustomerId(site.customerId ?? '');
    setHeaderSaved(false);
  }, [site.id]);

  const flashHeaderSaved = () => {
    setHeaderSaved(true);
    window.setTimeout(() => setHeaderSaved(false), 2500);
  };

  const loadRooms = useCallback(async () => {
    try {
      const res = await catalogApi.listSiteRooms(site.id, locale);
      setRooms(res.rooms);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [locale, site.id, t]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const activeCustomer = customers.find((c) => c.id === customerId);
  const activeTemplates = templates.filter((tpl) => tpl.isActive);
  const activeRoomBlocks = roomBlocks.filter((rb) => rb.isActive);

  const handleSaveInfo = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = premiseName.trim();
    if (!trimmedName) return;
    setError(null);
    try {
      await api.updateSite(site.id, {
        name: trimmedName,
        address: address.trim() || null,
      });
      await onChanged();
      flashHeaderSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleCustomerChange = async (nextCustomerId: string) => {
    setCustomerId(nextCustomerId);
    setError(null);
    try {
      await api.updateSite(site.id, { customerId: nextCustomerId || null });
      await onChanged();
      flashHeaderSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const nameDirty = premiseName.trim() !== site.name && premiseName.trim().length > 0;
  const addressDirty = address.trim() !== (site.address ?? '').trim();
  const infoDirty = nameDirty || addressDirty;

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 920, width: '100%', maxHeight: '92vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between">
          <div className="cl-row" style={{ gap: 8 }}>
            <h2 style={{ margin: 0 }}>{t('premise.editorTitle')}</h2>
            {headerSaved && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
          </div>
          <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>

        {error && <div className="cl-error">{error}</div>}

        <CollapsibleSection
          title={t('premise.infoSection')}
          badge={headerSaved ? <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span> : undefined}
          defaultOpen
        >
          <form className="cl-stack" style={{ gap: 8 }} onSubmit={(e) => void handleSaveInfo(e)}>
            <label className="cl-row" style={{ gap: 8, alignItems: 'center' }}>
              <span className="cl-label" style={{ minWidth: 110 }}>{t('premise.namePrefix')}</span>
              <input
                className="cl-input"
                style={{ flex: 1 }}
                required
                value={premiseName}
                onChange={(e) => setPremiseName(e.target.value)}
              />
            </label>
            <label className="cl-row" style={{ gap: 8, alignItems: 'center' }}>
              <span className="cl-label" style={{ minWidth: 110 }}>{t('premise.address')}</span>
              <input
                className="cl-input"
                style={{ flex: 1 }}
                placeholder={t('premise.addressPlaceholder')}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </label>
            <label className="cl-row" style={{ gap: 8, alignItems: 'center' }}>
              <span className="cl-label" style={{ minWidth: 110 }}>{t('premise.customer')}</span>
              <select
                className="cl-select"
                style={{ flex: 1 }}
                value={customerId}
                onChange={(e) => void handleCustomerChange(e.target.value)}
              >
                <option value="">{t('premise.unassigned')}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <div className="cl-row" style={{ justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className={`cl-btn cl-btn-sm ${infoDirty ? 'cl-btn-primary' : ''}`}
                disabled={!infoDirty}
              >
                {t('common.save')}
              </button>
            </div>
          </form>
        </CollapsibleSection>

        <CollapsibleSection title={t('opsLead.siteProfilePricing')} defaultOpen>
          <SitePricingProfileForm
            site={site}
            templates={activeTemplates}
            customerType={activeCustomer?.customerType}
            customerIsRutEligible={activeCustomer?.isRutEligible}
            hideHeader
            onSaved={async () => {
              await onChanged();
              await loadRooms();
            }}
            onPremiseTypeSelected={async (templateId) => {
              if (templateId && rooms.length === 0) {
                await catalogApi.populateSiteRoomsFromTemplate(site.id, {
                  templateId,
                  replace: false,
                });
              }
              await onChanged();
              await loadRooms();
            }}
            onError={setError}
          />
        </CollapsibleSection>

        <CollapsibleSection
          title={t('schedule.sectionTitle')}
          badge={scheduleCount > 0 ? <span className="cl-badge">{scheduleCount}</span> : undefined}
          defaultOpen
        >
          <SiteSchedulesEditor
            siteId={site.id}
            customerType={activeCustomer?.customerType}
            jobTypes={jobTypes}
            hideHeader
            onCountChange={setScheduleCount}
            onChanged={onChanged}
            onError={setError}
          />
        </CollapsibleSection>

        <CollapsibleSection
          title={t('opsLead.siteRooms')}
          badge={<span className="cl-badge">{rooms.length}</span>}
          defaultOpen
        >
          <SiteRoomsEditor
            siteId={site.id}
            baseTemplateId={site.baseTemplateId}
            rooms={rooms}
            roomBlocks={activeRoomBlocks}
            hideHeader
            onChanged={loadRooms}
            onError={setError}
          />
        </CollapsibleSection>
      </div>
    </div>
  );
}
