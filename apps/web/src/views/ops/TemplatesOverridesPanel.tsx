import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/endpoints.js';
import type {
  ChecklistTemplateDto,
  CustomerDto,
  JobTypeDto,
  SiteDto,
  TemplateItemDto,
} from '../../api/types.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SiteChecklistCustomizer } from './SiteChecklistCustomizer.js';
import { TemplateImportCard } from './TemplateImportCard.js';
import { TemplateListEditorCard } from './TemplateListEditorCard.js';

export function TemplatesOverridesPanel() {
  const { t } = useLocale();
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [items, setItems] = useState<TemplateItemDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadBase = useCallback(async () => {
    setError(null);
    try {
      const [jtRes, tplRes, custRes, siteRes] = await Promise.all([
        api.listJobTypes(),
        api.listTemplates(),
        api.listCustomers(),
        api.listSites(),
      ]);
      setJobTypes(jtRes.jobTypes);
      setTemplates(tplRes.templates);
      setCustomers(custRes.customers);
      setSites(siteRes.sites);
      setSelectedTemplateId((prev) => prev || tplRes.templates[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

  const loadTemplateDetail = useCallback(async () => {
    if (!selectedTemplateId) {
      setItems([]);
      return;
    }
    try {
      const detail = await api.getTemplate(selectedTemplateId);
      setItems(detail.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [selectedTemplateId, t]);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  useEffect(() => {
    void loadTemplateDetail();
  }, [loadTemplateDetail]);

  const handleRefresh = async (selectId?: string) => {
    await loadBase();
    if (selectId) setSelectedTemplateId(selectId);
    await loadTemplateDetail();
  };

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <TemplateImportCard jobTypes={jobTypes} onImported={handleRefresh} />

      <TemplateListEditorCard
        templates={templates}
        jobTypes={jobTypes}
        selectedTemplateId={selectedTemplateId}
        items={items}
        onSelectTemplate={setSelectedTemplateId}
        onChanged={handleRefresh}
      />

      <SiteChecklistCustomizer
        customers={customers}
        sites={sites}
        templates={templates}
        onBaseChanged={loadBase}
      />
    </div>
  );
}
