import { useCallback, useEffect, useState } from 'react';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { api } from '../../api/endpoints.js';
import type {
  ChecklistAddonDto,
  ChecklistTemplateDto,
  CustomerDto,
  JobTypeDto,
  RoomBlockDto,
  SiteDto,
  TemplateBlockDto,
  TemplateItemDto,
} from '../../api/types.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SiteChecklistCustomizer } from './SiteChecklistCustomizer.js';
import { TemplateImportCard } from './TemplateImportCard.js';
import { TemplateListEditorCard } from './TemplateListEditorCard.js';

export function TemplatesOverridesPanel() {
  const { locale, t } = useLocale();
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [roomBlocks, setRoomBlocks] = useState<RoomBlockDto[]>([]);
  const [addons, setAddons] = useState<ChecklistAddonDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [items, setItems] = useState<TemplateItemDto[]>([]);
  const [blocks, setBlocks] = useState<TemplateBlockDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadBase = useCallback(async () => {
    setError(null);
    try {
      const [jtRes, tplRes, rbRes, adRes, custRes, siteRes] = await Promise.all([
        api.listJobTypes(locale),
        api.listTemplates(),
        catalogApi.listRoomBlocks(locale),
        catalogApi.listAddons(locale),
        api.listCustomers(),
        api.listSites(),
      ]);
      setJobTypes(jtRes.jobTypes);
      setTemplates(tplRes.templates);
      setRoomBlocks(rbRes.roomBlocks);
      setAddons(adRes.addons);
      setCustomers(custRes.customers);
      setSites(siteRes.sites);
      setSelectedTemplateId((prev) => prev || tplRes.templates[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [locale, t]);

  const loadTemplateDetail = useCallback(async () => {
    if (!selectedTemplateId) {
      setItems([]);
      setBlocks([]);
      return;
    }
    try {
      const detail = await api.getTemplate(selectedTemplateId);
      setItems(detail.items);
      setBlocks(detail.blocks ?? []);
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
        roomBlocks={roomBlocks}
        selectedTemplateId={selectedTemplateId}
        items={items}
        blocks={blocks}
        onSelectTemplate={setSelectedTemplateId}
        onChanged={handleRefresh}
      />

      <SiteChecklistCustomizer
        customers={customers}
        sites={sites}
        templates={templates}
        roomBlocks={roomBlocks}
        addons={addons}
        onBaseChanged={loadBase}
      />
    </div>
  );
}
