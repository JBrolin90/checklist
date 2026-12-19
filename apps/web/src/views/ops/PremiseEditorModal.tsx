import { useCallback, useEffect, useState } from 'react';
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
  const [customerId, setCustomerId] = useState(site.customerId);
  const [rooms, setRooms] = useState<SiteRoomDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCustomerId(site.customerId);
  }, [site.id, site.customerId]);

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

  const handleCustomerChange = async (nextCustomerId: string) => {
    setCustomerId(nextCustomerId);
    setError(null);
    try {
      await api.updateSite(site.id, { customerId: nextCustomerId });
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 920, width: '100%', maxHeight: '92vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between">
          <h2 style={{ margin: 0 }}>{t('premise.editorTitle')}</h2>
          <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>

        <div className="cl-list-item cl-stack" style={{ gap: 8 }}>
          <div>
            <span className="cl-muted">{t('premise.namePrefix')}: </span>
            <strong>{site.name}</strong>
          </div>
          <label className="cl-row" style={{ gap: 8, alignItems: 'center' }}>
            <span className="cl-label" style={{ minWidth: 90 }}>{t('premise.customer')}</span>
            <select
              className="cl-select"
              style={{ flex: 1 }}
              value={customerId}
              onChange={(e) => void handleCustomerChange(e.target.value)}
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        </div>

        {error && <div className="cl-error">{error}</div>}

        <SitePricingProfileForm
          site={site}
          templates={activeTemplates}
          customerType={activeCustomer?.customerType}
          customerIsRutEligible={activeCustomer?.isRutEligible}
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

        <SiteSchedulesEditor
          siteId={site.id}
          jobTypes={jobTypes}
          onChanged={onChanged}
          onError={setError}
        />

        <SiteRoomsEditor
          siteId={site.id}
          baseTemplateId={site.baseTemplateId}
          rooms={rooms}
          roomBlocks={activeRoomBlocks}
          onChanged={loadRooms}
          onError={setError}
        />
      </div>
    </div>
  );
}
