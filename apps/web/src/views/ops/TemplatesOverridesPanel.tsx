import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import type {
  ChecklistTemplateDto,
  JobTypeDto,
  SiteDto,
  SiteItemOverrideDto,
  TemplateItemDto,
} from '../../api/types.js';
import { useLocale } from '../../context/LocaleContext.js';

export function TemplatesOverridesPanel() {
  const { t } = useLocale();
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [items, setItems] = useState<TemplateItemDto[]>([]);
  const [overrides, setOverrides] = useState<SiteItemOverrideDto[]>([]);
  const [jobTypeId, setJobTypeId] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [itemKey, setItemKey] = useState('');
  const [itemLang, setItemLang] = useState<SupportedLocale>('sv');
  const [itemText, setItemText] = useState('');
  const [addText, setAddText] = useState('');
  const [addLang, setAddLang] = useState<SupportedLocale>('sv');
  const [error, setError] = useState<string | null>(null);

  const loadBase = useCallback(async () => {
    setError(null);
    try {
      const [jtRes, tplRes, siteRes] = await Promise.all([
        api.listJobTypes(),
        api.listTemplates(),
        api.listSites(),
      ]);
      setJobTypes(jtRes.jobTypes);
      setTemplates(tplRes.templates);
      setSites(siteRes.sites);
      setJobTypeId((p) => p || jtRes.jobTypes[0]?.id || '');
      setSelectedTemplateId((p) => p || tplRes.templates[0]?.id || '');
      setSelectedSiteId((p) => p || siteRes.sites[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

  const loadDetail = useCallback(async () => {
    if (!selectedTemplateId) return;
    try {
      const detail = await api.getTemplate(selectedTemplateId);
      setItems(detail.items);
      if (selectedSiteId) {
        const ovRes = await api.listSiteOverrides(selectedSiteId, selectedTemplateId);
        setOverrides(ovRes.overrides);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [selectedSiteId, selectedTemplateId, t]);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleCreateTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!jobTypeId) return;
    setError(null);
    try {
      const res = await api.createTemplate({
        jobTypeId,
        name: templateName.trim(),
        items: [{ itemKey: 'item_1', sourceLanguage: itemLang, sourceText: itemText.trim(), sortOrder: 10, isActive: true }],
      });
      setTemplateName('');
      setItemText('');
      await loadBase();
      setSelectedTemplateId(res.template.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleAddTemplateItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTemplateId) return;
    setError(null);
    try {
      await api.addTemplateItem(selectedTemplateId, {
        itemKey: itemKey.trim(),
        sourceLanguage: itemLang,
        sourceText: itemText.trim(),
        sortOrder: (items.length + 1) * 10,
        isActive: true,
      });
      setItemKey('');
      setItemText('');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleAddOverride = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSiteId || !selectedTemplateId) return;
    setError(null);
    try {
      await api.createSiteOverride({
        siteId: selectedSiteId,
        templateId: selectedTemplateId,
        overrideType: 'add',
        sourceLanguage: addLang,
        sourceText: addText.trim(),
        sortOrder: 1000,
      });
      setAddText('');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleSubtractItem = async (templateItemId: string) => {
    if (!selectedSiteId || !selectedTemplateId) return;
    setError(null);
    try {
      await api.createSiteOverride({
        siteId: selectedSiteId,
        templateId: selectedTemplateId,
        overrideType: 'subtract',
        targetTemplateItemId: templateItemId,
      });
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleDeleteOverride = async (overrideId: string) => {
    setError(null);
    try {
      await api.deleteSiteOverride(overrideId);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <div className="cl-grid-2">
        <form className="cl-card cl-stack" onSubmit={(e) => void handleCreateTemplate(e)}>
          <h3 style={{ margin: 0 }}>{t('opsLead.manageTemplates')}</h3>
          <select className="cl-select" value={jobTypeId} onChange={(e) => setJobTypeId(e.target.value)}>
            {jobTypes.map((jt) => (
              <option key={jt.id} value={jt.id}>{jt.name} ({jt.code})</option>
            ))}
          </select>
          <input className="cl-input" placeholder="Template name" required value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
          <div className="cl-row">
            <select className="cl-select" style={{ width: 'auto' }} value={itemLang} onChange={(e) => setItemLang(e.target.value as SupportedLocale)}>
              {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{loc.toUpperCase()}</option>)}
            </select>
            <input className="cl-input" style={{ flex: 1 }} placeholder="First item text" required value={itemText} onChange={(e) => setItemText(e.target.value)} />
          </div>
          <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
        </form>

        <form className="cl-card cl-stack" onSubmit={(e) => void handleAddTemplateItem(e)}>
          <h3 style={{ margin: 0 }}>+ Template Item</h3>
          <select className="cl-select" value={selectedTemplateId} onChange={(e) => setSelectedTemplateId(e.target.value)}>
            {templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}
          </select>
          <input className="cl-input cl-mono" placeholder="item_key" required value={itemKey} onChange={(e) => setItemKey(e.target.value)} />
          <div className="cl-row">
            <select className="cl-select" style={{ width: 'auto' }} value={itemLang} onChange={(e) => setItemLang(e.target.value as SupportedLocale)}>
              {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{loc.toUpperCase()}</option>)}
            </select>
            <input className="cl-input" style={{ flex: 1 }} placeholder="Source text" required value={itemText} onChange={(e) => setItemText(e.target.value)} />
          </div>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={!selectedTemplateId}>{t('common.save')}</button>
        </form>
      </div>

      <div className="cl-card cl-stack">
        <div className="cl-row-between">
          <h3 style={{ margin: 0 }}>{t('opsLead.siteOverrides')}</h3>
          <select className="cl-select" style={{ width: 'auto' }} value={selectedSiteId} onChange={(e) => setSelectedSiteId(e.target.value)}>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <ul className="cl-list">
          {items.map((item) => (
            <li key={item.id} className="cl-list-item cl-row-between">
              <span><strong>[{item.sourceLanguage.toUpperCase()}]</strong> {item.sourceText}</span>
              <button type="button" className="cl-btn cl-btn-sm" onClick={() => void handleSubtractItem(item.id)}>
                {t('opsLead.subtractItem')}
              </button>
            </li>
          ))}
        </ul>
        <form className="cl-row" onSubmit={(e) => void handleAddOverride(e)}>
          <select className="cl-select" style={{ width: 'auto' }} value={addLang} onChange={(e) => setAddLang(e.target.value as SupportedLocale)}>
            {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{loc.toUpperCase()}</option>)}
          </select>
          <input className="cl-input" style={{ flex: 1 }} placeholder={t('opsLead.addItem')} required value={addText} onChange={(e) => setAddText(e.target.value)} />
          <button type="submit" className="cl-btn cl-btn-primary" disabled={!selectedSiteId || !selectedTemplateId}>{t('opsLead.addItem')}</button>
        </form>
        <ul className="cl-list">
          {overrides.map((ov) => (
            <li key={ov.id} className="cl-list-item cl-row-between">
              <span><strong>{ov.overrideType.toUpperCase()}</strong> {ov.sourceText ?? ov.targetTemplateItemId}</span>
              <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" onClick={() => void handleDeleteOverride(ov.id)}>
                {t('common.delete')}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
