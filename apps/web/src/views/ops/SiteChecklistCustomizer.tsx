import { useCallback, useEffect, useState } from 'react';
import {
  formatSekFromOre,
  type ChecklistAddonDto,
  type ChecklistTemplateDto,
  type CustomerDto,
  type RoomBlockDto,
  type SiteDto,
  type SiteResolvedChecklistResponseDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SiteAddItemForm } from './SiteAddItemForm.js';
import { SiteChecklistItemsList } from './SiteChecklistItemsList.js';
import { SitePricingProfileForm } from './SitePricingProfileForm.js';
import { SiteRoomsEditor } from './SiteRoomsEditor.js';
import { SiteSchedulesEditor } from './SiteSchedulesEditor.js';

export interface SiteChecklistCustomizerProps {
  customers: CustomerDto[];
  sites: SiteDto[];
  templates: ChecklistTemplateDto[];
  roomBlocks?: RoomBlockDto[];
  addons?: ChecklistAddonDto[];
  initialSiteId?: string;
  onBaseChanged?: () => Promise<void>;
}

export function SiteChecklistCustomizer({
  customers,
  sites,
  templates,
  roomBlocks = [],
  addons = [],
  initialSiteId,
  onBaseChanged,
}: SiteChecklistCustomizerProps) {
  const { t } = useLocale();
  const [selectedSiteId, setSelectedSiteId] = useState(initialSiteId || sites[0]?.id || '');
  const [visitNumber, setVisitNumber] = useState(1);
  const [previewAddonIds, setPreviewAddonIds] = useState<string[]>([]);
  const [resolved, setResolved] = useState<SiteResolvedChecklistResponseDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSiteId) setSelectedSiteId(initialSiteId);
    else if (!selectedSiteId && sites[0]?.id) setSelectedSiteId(sites[0].id);
  }, [initialSiteId, selectedSiteId, sites]);

  const loadResolved = useCallback(async () => {
    if (!selectedSiteId) return;
    setError(null);
    try {
      setResolved(
        await api.getSiteResolvedChecklist(selectedSiteId, {
          visitNumber,
          addonIds: previewAddonIds.length > 0 ? previewAddonIds.join(',') : undefined,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [previewAddonIds, selectedSiteId, t, visitNumber]);

  useEffect(() => {
    void loadResolved();
  }, [loadResolved]);

  const handleSetSiteBase = async (templateId: string) => {
    if (!selectedSiteId) return;
    setError(null);
    try {
      await api.updateSite(selectedSiteId, { baseTemplateId: templateId || null });
      await onBaseChanged?.();
      await loadResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleToggleBaseItem = async (baseItemId: string, subtractOverrideId?: string) => {
    if (!selectedSiteId || !resolved?.effectiveTemplate) return;
    setError(null);
    try {
      if (subtractOverrideId) {
        await api.deleteSiteOverride(subtractOverrideId);
      } else {
        await api.createSiteOverride({
          siteId: selectedSiteId,
          templateId: resolved.effectiveTemplate.id,
          overrideType: 'subtract',
          targetTemplateItemId: baseItemId,
        });
      }
      await loadResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleSaveEdit = async (overrideId: string, nextText: string) => {
    if (!nextText.trim()) return;
    setError(null);
    try {
      await api.updateSiteOverride(overrideId, { sourceText: nextText.trim() });
      await loadResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleDeleteOverride = async (overrideId: string) => {
    setError(null);
    try {
      await api.deleteSiteOverride(overrideId);
      await loadResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const togglePreviewAddon = (addonId: string) => {
    setPreviewAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId],
    );
  };

  const custMap = new Map(customers.map((c) => [c.id, c]));
  const activeSite = sites.find((s) => s.id === selectedSiteId) ?? null;
  const activeCustomer = activeSite ? custMap.get(activeSite.customerId) ?? null : null;
  const siteRoomBlockIds = new Set((resolved?.siteRooms ?? []).map((r) => r.roomBlockId));
  const applicableAddons =
    siteRoomBlockIds.size === 0
      ? addons
      : addons.filter((a) => {
          const scoped = a.applicableRoomBlockIds ?? [];
          return scoped.length === 0 || scoped.some((id) => siteRoomBlockIds.has(id));
        });

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between">
        <h3 style={{ margin: 0 }}>{t('opsLead.customizeChecklist')}</h3>
        <div className="cl-row">
          <select
            className="cl-select"
            style={{ width: 'auto' }}
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {custMap.get(s.customerId)?.name ?? ''} — {s.name}
              </option>
            ))}
          </select>
          <select
            className="cl-select"
            style={{ width: 'auto' }}
            value={visitNumber}
            onChange={(e) => setVisitNumber(Number(e.target.value))}
          >
            {[1, 2, 3, 4].map((v) => (
              <option key={v} value={v}>
                {t('opsLead.visitNumber')} {v}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="cl-error">{error}</div>}

      {activeSite && (
        <SitePricingProfileForm
          site={activeSite}
          customerType={activeCustomer?.customerType}
          customerIsRutEligible={activeCustomer?.isRutEligible}
          onSaved={async () => {
            await onBaseChanged?.();
            await loadResolved();
          }}
          onError={setError}
        />
      )}

      {selectedSiteId && (
        <SiteSchedulesEditor
          siteId={selectedSiteId}
          onChanged={onBaseChanged}
          onError={setError}
        />
      )}

      {resolved && (
        <>
          <SiteRoomsEditor
            siteId={resolved.site.id}
            rooms={resolved.siteRooms ?? []}
            roomBlocks={roomBlocks}
            onChanged={loadResolved}
            onError={setError}
          />

          <div className="cl-grid-2">
            <label className="cl-label">
              {t('opsLead.baseChecklist')} (Site override)
              <select
                className="cl-select"
                value={resolved.site.baseTemplateId ?? ''}
                onChange={(e) => void handleSetSiteBase(e.target.value)}
              >
                <option value="">Inherit customer/job-type default</option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
                ))}
              </select>
            </label>
            <div className="cl-list-item cl-stack" style={{ gap: 2 }}>
              <div className="cl-row-between">
                <span className="cl-muted">{t('opsLead.resolvedPreview')}</span>
                <span className="cl-badge cl-badge-accent">
                  {t('opsLead.estimatedTime')}: {resolved.estimatedMinutes ?? 0} min
                </span>
              </div>
              {(resolved.occupancyExtraMinutes ?? 0) > 0 && (
                <span className="cl-muted">
                  {t('opsLead.occupancyExtraMin')}: +{resolved.occupancyExtraMinutes} min
                </span>
              )}
              <strong>
                {resolved.effectiveTemplate
                  ? `${resolved.effectiveTemplate.name} (${resolved.resolvedItems.length} active)`
                  : t('common.empty')}
              </strong>
              {resolved.priceEstimate && (
                <div className="cl-row">
                  <span className="cl-badge">
                    {t('pricing.grossTotal')}: {formatSekFromOre(resolved.priceEstimate.grossTotalOre)}
                  </span>
                  {resolved.priceEstimate.isRutEligible && (
                    <span className="cl-badge">
                      {t('pricing.rutDiscount')}: -{formatSekFromOre(resolved.priceEstimate.rutDiscountOre)}
                    </span>
                  )}
                  <span className="cl-badge cl-badge-accent">
                    {t('pricing.customerPayable')}: {formatSekFromOre(resolved.priceEstimate.customerPayableOre)}{' '}
                    ({resolved.priceEstimate.isRutEligible ? t('pricing.inclVat') : t('pricing.exclVat')})
                  </span>
                </div>
              )}
            </div>
          </div>

          {applicableAddons.length > 0 && (
            <div className="cl-row">
              <span className="cl-muted">{t('opsLead.addons')}:</span>
              {applicableAddons.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`cl-role-chip ${previewAddonIds.includes(a.id) ? 'cl-role-chip-active' : ''}`}
                  onClick={() => togglePreviewAddon(a.id)}
                >
                  + {a.translatedName ?? a.name} ({a.estimatedMinutes}m)
                </button>
              ))}
            </div>
          )}

          {resolved.effectiveTemplate && (
            <>
              <SiteChecklistItemsList
                baseItems={resolved.baseItems}
                overrides={resolved.overrides}
                resolvedItems={resolved.resolvedItems}
                onToggleBaseItem={(id, ovId) => void handleToggleBaseItem(id, ovId)}
                onSaveEdit={handleSaveEdit}
                onDeleteOverride={(id) => void handleDeleteOverride(id)}
              />
              <SiteAddItemForm
                siteId={resolved.site.id}
                templateId={resolved.effectiveTemplate.id}
                onAdded={loadResolved}
                onError={setError}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
