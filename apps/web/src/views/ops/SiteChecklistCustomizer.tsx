import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  SUPPORTED_LOCALES,
  type ChecklistTemplateDto,
  type CustomerDto,
  type SiteDto,
  type SiteResolvedChecklistResponseDto,
  type SupportedLocale,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SiteChecklistItemsList } from './SiteChecklistItemsList.js';

export interface SiteChecklistCustomizerProps {
  customers: CustomerDto[];
  sites: SiteDto[];
  templates: ChecklistTemplateDto[];
  initialSiteId?: string;
  onBaseChanged?: () => Promise<void>;
}

export function SiteChecklistCustomizer({
  customers,
  sites,
  templates,
  initialSiteId,
  onBaseChanged,
}: SiteChecklistCustomizerProps) {
  const { t } = useLocale();
  const [selectedSiteId, setSelectedSiteId] = useState(initialSiteId || sites[0]?.id || '');
  const [resolved, setResolved] = useState<SiteResolvedChecklistResponseDto | null>(null);
  const [addSection, setAddSection] = useState('');
  const [addLang, setAddLang] = useState<SupportedLocale>('sv');
  const [addText, setAddText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSiteId) setSelectedSiteId(initialSiteId);
    else if (!selectedSiteId && sites[0]?.id) setSelectedSiteId(sites[0].id);
  }, [initialSiteId, selectedSiteId, sites]);

  const loadResolved = useCallback(async () => {
    if (!selectedSiteId) return;
    setError(null);
    try {
      setResolved(await api.getSiteResolvedChecklist(selectedSiteId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [selectedSiteId, t]);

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

  const handleAddCustomItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSiteId || !resolved?.effectiveTemplate) return;
    setError(null);
    try {
      await api.createSiteOverride({
        siteId: selectedSiteId,
        templateId: resolved.effectiveTemplate.id,
        overrideType: 'add',
        sectionName: addSection.trim() || null,
        sourceLanguage: addLang,
        sourceText: addText.trim(),
        sortOrder: 1000,
      });
      setAddSection('');
      setAddText('');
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

  const custMap = new Map(customers.map((c) => [c.id, c]));

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between">
        <h3 style={{ margin: 0 }}>{t('opsLead.customizeChecklist')}</h3>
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
      </div>

      {error && <div className="cl-error">{error}</div>}

      {resolved && (
        <>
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
            <div className="cl-list-item">
              <div className="cl-muted">{t('opsLead.resolvedPreview')}</div>
              <strong>
                {resolved.effectiveTemplate
                  ? `${resolved.effectiveTemplate.name} (${resolved.resolvedItems.length} active)`
                  : t('common.empty')}
              </strong>
              <div className="cl-muted">Source: {resolved.templateSource}</div>
            </div>
          </div>

          {resolved.effectiveTemplate && (
            <>
              <SiteChecklistItemsList
                baseItems={resolved.baseItems}
                overrides={resolved.overrides}
                onToggleBaseItem={(id, ovId) => void handleToggleBaseItem(id, ovId)}
                onSaveEdit={handleSaveEdit}
                onDeleteOverride={(id) => void handleDeleteOverride(id)}
              />

              <form className="cl-row" onSubmit={(e) => void handleAddCustomItem(e)}>
                <input
                  className="cl-input"
                  style={{ flex: 1, minWidth: 120 }}
                  placeholder={`${t('opsLead.sectionName')} (optional)`}
                  value={addSection}
                  onChange={(e) => setAddSection(e.target.value)}
                />
                <select
                  className="cl-select"
                  style={{ width: 'auto' }}
                  value={addLang}
                  onChange={(e) => setAddLang(e.target.value as SupportedLocale)}
                >
                  {SUPPORTED_LOCALES.map((loc) => (
                    <option key={loc} value={loc}>{loc.toUpperCase()}</option>
                  ))}
                </select>
                <input
                  className="cl-input"
                  style={{ flex: 2, minWidth: 180 }}
                  placeholder={t('opsLead.addItem')}
                  required
                  value={addText}
                  onChange={(e) => setAddText(e.target.value)}
                />
                <button type="submit" className="cl-btn cl-btn-primary">
                  {t('opsLead.addItem')}
                </button>
              </form>
            </>
          )}
        </>
      )}
    </div>
  );
}
