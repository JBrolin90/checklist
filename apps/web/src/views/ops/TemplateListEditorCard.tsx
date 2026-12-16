import { useState } from 'react';
import {
  groupChecklistItemsBySection,
  type ChecklistTemplateDto,
  type JobTypeDto,
  type RoomBlockDto,
  type TemplateBlockDto,
  type TemplateItemDto,
  type TemplateJobTypeLinkDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';
import { TemplateAddItemForm } from './TemplateAddItemForm.js';
import { TemplateCreateForm } from './TemplateCreateForm.js';

export interface TemplateListEditorCardProps {
  templates: ChecklistTemplateDto[];
  jobTypes: JobTypeDto[];
  roomBlocks?: RoomBlockDto[];
  selectedTemplateId: string;
  items: TemplateItemDto[];
  blocks?: TemplateBlockDto[];
  onSelectTemplate: (id: string) => void;
  onChanged: (selectId?: string) => Promise<void>;
}

export function TemplateListEditorCard({
  templates,
  jobTypes,
  roomBlocks = [],
  selectedTemplateId,
  items,
  blocks = [],
  onSelectTemplate,
  onChanged,
}: TemplateListEditorCardProps) {
  const { t } = useLocale();
  const [error, setError] = useState<string | null>(null);

  const selected = templates.find((tpl) => tpl.id === selectedTemplateId) ?? null;
  const jtMap = new Map(jobTypes.map((jt) => [jt.id, jt]));
  const attachedBlockIds = new Set(blocks.map((b) => b.roomBlockId));

  const updateLinks = async (nextLinks: TemplateJobTypeLinkDto[]) => {
    if (!selected) return;
    setError(null);
    try {
      await api.setTemplateJobTypes(selected.id, { jobTypeLinks: nextLinks });
      await onChanged(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const toggleLink = (jobTypeId: string) => {
    if (!selected) return;
    const current = selected.jobTypes ?? [];
    const exists = current.some((l) => l.jobTypeId === jobTypeId);
    const next = exists
      ? current.filter((l) => l.jobTypeId !== jobTypeId)
      : [...current, { jobTypeId, isDefault: false }];
    void updateLinks(next);
  };

  const toggleDefault = (jobTypeId: string) => {
    if (!selected) return;
    const current = selected.jobTypes ?? [];
    const next = current.map((l) =>
      l.jobTypeId === jobTypeId ? { ...l, isDefault: !l.isDefault } : l,
    );
    void updateLinks(next);
  };

  const toggleBlock = async (roomBlockId: string) => {
    if (!selected) return;
    setError(null);
    const next = attachedBlockIds.has(roomBlockId)
      ? blocks.filter((b) => b.roomBlockId !== roomBlockId).map((b, i) => ({
          roomBlockId: b.roomBlockId,
          defaultQuantity: b.defaultQuantity,
          sortOrder: (i + 1) * 10,
          isActive: true,
        }))
      : [
          ...blocks.map((b, i) => ({
            roomBlockId: b.roomBlockId,
            defaultQuantity: b.defaultQuantity,
            sortOrder: (i + 1) * 10,
            isActive: true,
          })),
          { roomBlockId, defaultQuantity: 1, sortOrder: (blocks.length + 1) * 10, isActive: true },
        ];
    try {
      await catalogApi.setTemplateBlocks(selected.id, { blocks: next });
      await onChanged(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleParentChange = async (parentTemplateId: string) => {
    if (!selected) return;
    setError(null);
    try {
      await api.updateTemplate(selected.id, { parentTemplateId: parentTemplateId || null });
      await onChanged(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const grouped = groupChecklistItemsBySection(items);

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <div className="cl-grid-2">
        <TemplateCreateForm
          templates={templates}
          onCreated={(id) => onChanged(id)}
          onError={setError}
        />
        <TemplateAddItemForm
          templates={templates}
          selectedTemplateId={selectedTemplateId}
          itemCount={items.length}
          onSelectTemplate={onSelectTemplate}
          onAdded={() => onChanged(selectedTemplateId)}
          onError={setError}
        />
      </div>

      {selected && (
        <div className="cl-card cl-stack">
          <div className="cl-row-between">
            <h3 style={{ margin: 0 }}>{selected.name}</h3>
            <div className="cl-row">
              {(selected.jobTypes ?? []).map((link) => {
                const jt = jtMap.get(link.jobTypeId);
                return (
                  <span
                    key={link.jobTypeId}
                    className={`cl-badge ${link.isDefault ? 'cl-badge-accent' : ''}`}
                  >
                    {jt?.name ?? link.jobTypeId}
                    {link.isDefault ? ' ★ Default' : ''}
                  </span>
                );
              })}
            </div>
          </div>

          <label className="cl-label">
            {t('opsLead.parentTemplate')}
            <select
              className="cl-select"
              value={selected.parentTemplateId ?? ''}
              onChange={(e) => void handleParentChange(e.target.value)}
            >
              <option value="">None</option>
              {templates
                .filter((tpl) => tpl.id !== selected.id)
                .map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
                ))}
            </select>
          </label>

          {roomBlocks.length > 0 && (
            <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
              <span className="cl-muted">{t('opsLead.roomBlocks')}</span>
              <div className="cl-row">
                {roomBlocks.map((rb) => (
                  <button
                    key={rb.id}
                    type="button"
                    className={`cl-role-chip ${attachedBlockIds.has(rb.id) ? 'cl-role-chip-active' : ''}`}
                    onClick={() => void toggleBlock(rb.id)}
                  >
                    {rb.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="cl-role-grid">
            {jobTypes.map((jt) => {
              const link = (selected.jobTypes ?? []).find((l) => l.jobTypeId === jt.id);
              return (
                <div key={jt.id} className="cl-row" style={{ gap: 'var(--cl-space-1)' }}>
                  <button
                    type="button"
                    className={`cl-role-chip ${link ? 'cl-role-chip-active' : ''}`}
                    onClick={() => toggleLink(jt.id)}
                  >
                    {jt.name}
                  </button>
                  {link && (
                    <label className="cl-muted" style={{ display: 'inline-flex', gap: 4 }}>
                      <input
                        type="checkbox"
                        checked={link.isDefault}
                        onChange={() => toggleDefault(jt.id)}
                      />
                      {t('opsLead.defaultForJobType')}
                    </label>
                  )}
                </div>
              );
            })}
          </div>

          <div className="cl-stack">
            {grouped.map((grp) => (
              <div key={grp.key} className="cl-section-group">
                {grp.title && <div className="cl-section-header">{grp.title}</div>}
                <ul className="cl-list">
                  {grp.items.map((item) => (
                    <li key={item.id} className="cl-list-item cl-row-between">
                      <span>
                        <strong>[{item.sourceLanguage.toUpperCase()}]</strong> {item.sourceText}
                      </span>
                      <span className="cl-row">
                        {item.frequencyType && (
                          <span className="cl-badge">{t(`frequency.${item.frequencyType}`)}</span>
                        )}
                        {(item.estimatedMinutes ?? 0) > 0 && (
                          <span className="cl-badge">{item.estimatedMinutes} min</span>
                        )}
                        <span className="cl-mono cl-muted">{item.itemKey}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
