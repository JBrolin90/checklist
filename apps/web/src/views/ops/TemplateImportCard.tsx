import { useState, type FormEvent } from 'react';
import {
  SUPPORTED_LOCALES,
  type JobTypeDto,
  type SupportedLocale,
  type TemplateImportItemDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';
import { TemplateDraftReview, type DraftTemplateState } from './TemplateDraftReview.js';

export interface TemplateImportCardProps {
  jobTypes: JobTypeDto[];
  onImported: (templateId?: string) => Promise<void>;
}

function makeSlug(raw: string, idx: number): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return clean.length >= 2 ? clean : `item_${idx + 1}`;
}

export function TemplateImportCard({ jobTypes, onImported }: TemplateImportCardProps) {
  const { t } = useLocale();
  const [file, setFile] = useState<File | null>(null);
  const [hintName, setHintName] = useState('');
  const [hintLang, setHintLang] = useState<'' | SupportedLocale>('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<DraftTemplateState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setParsing(true);
    setError(null);
    try {
      const res = await api.parseTemplateDocument(file, {
        templateName: hintName.trim() || undefined,
        defaultSourceLanguage: hintLang || undefined,
      });
      setDraft({
        extractedFormat: res.extractedFormat,
        templateName: res.draft.templateName,
        defaultSourceLanguage: res.draft.defaultSourceLanguage,
        links: res.suggestedJobTypeIds.map((jobTypeId) => ({ jobTypeId, isDefault: true })),
        items: res.draft.items,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setParsing(false);
    }
  };

  const handleSave = async () => {
    if (!draft || draft.items.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const usedKeys = new Set<string>();
      const normalizedItems: TemplateImportItemDto[] = draft.items
        .filter((it) => it.sourceText.trim().length > 0)
        .map((it, idx) => {
          let key = it.itemKey.trim() || makeSlug(it.sourceText, idx);
          while (usedKeys.has(key)) key = `${key.slice(0, 75)}_${idx + 1}`;
          usedKeys.add(key);
          return {
            itemKey: key,
            sectionName: it.sectionName?.trim() || null,
            sourceLanguage: it.sourceLanguage,
            sourceText: it.sourceText.trim(),
            sortOrder: (idx + 1) * 10,
          };
        });

      const res = await api.importTemplate({
        dryRun: false,
        mode: 'create',
        payload: {
          version: 1,
          templateName: draft.templateName.trim(),
          defaultSourceLanguage: draft.defaultSourceLanguage,
          jobTypeLinks: draft.links,
          items: normalizedItems,
        },
      });
      setDraft(null);
      setFile(null);
      setHintName('');
      await onImported(res.template?.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cl-card cl-stack">
      <h3 style={{ margin: 0 }}>{t('opsLead.importTemplate')}</h3>
      {error && <div className="cl-error">{error}</div>}

      <form className="cl-stack" onSubmit={(e) => void handleAnalyze(e)}>
        <div className="cl-grid-2">
          <input
            type="file"
            className="cl-input"
            accept=".pdf,.docx,.odp,.odt,.xlsx,.xls,.csv,.ods,.txt,.md,.json"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <input
            className="cl-input"
            placeholder="Optional template name override"
            value={hintName}
            onChange={(e) => setHintName(e.target.value)}
          />
        </div>
        <div className="cl-row">
          <select
            className="cl-select"
            style={{ width: 'auto' }}
            value={hintLang}
            onChange={(e) => setHintLang(e.target.value as '' | SupportedLocale)}
          >
            <option value="">Auto-detect language</option>
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc} value={loc}>{loc.toUpperCase()}</option>
            ))}
          </select>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={!file || parsing}>
            {parsing ? t('opsLead.analyzingDocument') : t('opsLead.analyzeWithLlm')}
          </button>
        </div>
      </form>

      {draft && (
        <TemplateDraftReview
          draft={draft}
          jobTypes={jobTypes}
          saving={saving}
          onChange={setDraft}
          onSave={() => void handleSave()}
          onCancel={() => setDraft(null)}
        />
      )}
    </div>
  );
}
