import { useState } from 'react';
import {
  groupChecklistItemsBySection,
  type ChecklistTemplateDto,
  type JobTypeDto,
  type RoomBlockDto,
  type TemplateBlockDto,
  type TemplateItemDto,
} from '@checklist/shared';
import { useLocale } from '../../../context/LocaleContext.js';
import { TemplateAddItemForm } from '../TemplateAddItemForm.js';
import { TemplateItemRow } from '../TemplateItemRow.js';
import { PremiseTypeBlocksTable } from './PremiseTypeBlocksTable.js';

export interface PremiseTypeDetailPaneProps {
  selected: ChecklistTemplateDto;
  templates: ChecklistTemplateDto[];
  jobTypes: JobTypeDto[];
  roomBlocks: RoomBlockDto[];
  items: TemplateItemDto[];
  blocks: TemplateBlockDto[];
  parentItems: TemplateItemDto[];
  onEdit: () => void;
  onSelectTemplate: (id: string) => void;
  onLinkJobType: (jobTypeId: string) => Promise<void>;
  onUnlinkJobType: (jobTypeId: string) => Promise<void>;
  onToggleDefault: (jobTypeId: string) => Promise<void>;
  onSaveBlocks: (next: TemplateBlockDto[]) => Promise<void>;
  onRefreshDetail: () => Promise<void>;
  onError: (msg: string) => void;
}

export function PremiseTypeDetailPane({
  selected,
  templates,
  jobTypes,
  roomBlocks,
  items,
  blocks,
  parentItems,
  onEdit,
  onSelectTemplate,
  onLinkJobType,
  onUnlinkJobType,
  onToggleDefault,
  onSaveBlocks,
  onRefreshDetail,
  onError,
}: PremiseTypeDetailPaneProps) {
  const { t } = useLocale();
  const [showAddItem, setShowAddItem] = useState(false);
  const [showInherited, setShowInherited] = useState(false);
  const [linkJtId, setLinkJtId] = useState('');

  const jtMap = new Map(jobTypes.map((jt) => [jt.id, jt]));
  const tplNameById = new Map(templates.map((tpl) => [tpl.id, tpl.translatedName ?? tpl.name]));
  const linkedJtIds = new Set((selected.jobTypes ?? []).map((l) => l.jobTypeId));
  const activeUnlinkedJts = jobTypes.filter((jt) => jt.isActive && !linkedJtIds.has(jt.id));
  const grouped = groupChecklistItemsBySection(items);

  const categoryLabel =
    selected.category === 'commercial'
      ? `${t('library.commercialGroup')} · ${t('library.officesSubgroup')}`
      : selected.category === 'property'
        ? `${t('library.commercialGroup')} · ${t('library.propertiesSubgroup')}`
        : t('library.residentialGroup');

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between">
        <div>
          <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>{selected.translatedName ?? selected.name}</h3>
            <span className="cl-badge">{categoryLabel}</span>
            {selected.parentTemplateId && (
              <span className="cl-badge">
                {t('library.inheritsFrom')}:{' '}
                {tplNameById.get(selected.parentTemplateId) ?? selected.parentTemplateId.slice(0, 6)}
              </span>
            )}
          </div>
          {(selected.translatedDescription ?? selected.description) && (
            <span className="cl-muted">
              {selected.translatedDescription ?? selected.description}
            </span>
          )}
        </div>
        <button type="button" className="cl-btn cl-btn-sm" onClick={onEdit}>
          {t('common.edit')}
        </button>
      </div>

      <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
        <div className="cl-section-header">{t('library.linkedJobTypes')}</div>
        <div className="cl-row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {(selected.jobTypes ?? []).map((link) => {
            const jt = jtMap.get(link.jobTypeId);
            return (
              <span
                key={link.jobTypeId}
                className={`cl-badge ${link.isDefault ? 'cl-badge-accent' : ''}`}
              >
                {jt?.translatedName ?? jt?.name ?? link.jobTypeId.slice(0, 6)}
                <button
                  type="button"
                  className="cl-btn cl-btn-sm"
                  style={{ minHeight: 0, padding: '0 4px', border: 'none', background: 'transparent' }}
                  onClick={() => void onToggleDefault(link.jobTypeId)}
                  title={t('opsLead.defaultForJobType')}
                >
                  {link.isDefault ? '★' : '☆'}
                </button>
                <button
                  type="button"
                  className="cl-btn cl-btn-sm"
                  style={{ minHeight: 0, padding: '0 4px', border: 'none', background: 'transparent' }}
                  onClick={() => void onUnlinkJobType(link.jobTypeId)}
                >
                  ×
                </button>
              </span>
            );
          })}
          <select
            className="cl-select"
            style={{ width: 'auto' }}
            value={linkJtId}
            onChange={(e) => {
              const val = e.target.value;
              setLinkJtId('');
              void onLinkJobType(val);
            }}
          >
            <option value="">+ {t('library.linkJobType')}...</option>
            {activeUnlinkedJts.map((jt) => (
              <option key={jt.id} value={jt.id}>
                {jt.translatedName ?? jt.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <PremiseTypeBlocksTable
        blocks={blocks}
        roomBlocks={roomBlocks}
        category={selected.category}
        onSaveBlocks={onSaveBlocks}
      />

      {parentItems.length > 0 && (
        <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
          <button
            type="button"
            className="cl-btn cl-btn-sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => setShowInherited((p) => !p)}
          >
            {showInherited ? '▾ ' : '▸ '}
            {t('library.inheritedFrom')} ({parentItems.length})
          </button>
          {showInherited && (
            <ul className="cl-list">
              {parentItems.map((pi) => (
                <li key={pi.id} className="cl-list-item cl-muted">
                  {pi.sourceText}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {(items.length > 0 || showAddItem) && (
        <div className="cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
          <div className="cl-row-between">
            <div className="cl-section-header" style={{ flex: 1 }}>
              {t('library.extraItems')} ({items.length})
            </div>
            <button
              type="button"
              className="cl-btn cl-btn-sm"
              onClick={() => setShowAddItem((p) => !p)}
            >
              {showAddItem ? t('common.close') : '+ Add Item'}
            </button>
          </div>
          {showAddItem && (
            <TemplateAddItemForm
              templates={templates}
              selectedTemplateId={selected.id}
              itemCount={items.length}
              onSelectTemplate={onSelectTemplate}
              onAdded={async () => {
                setShowAddItem(false);
                await onRefreshDetail();
              }}
              onError={onError}
            />
          )}
          {grouped.map((grp) => (
            <div key={grp.key} className="cl-section-group">
              {grp.title && <div className="cl-muted" style={{ fontWeight: 600 }}>{grp.title}</div>}
              <ul className="cl-list">
                {grp.items.map((item) => (
                  <TemplateItemRow
                    key={item.id}
                    templateId={selected.id}
                    item={item}
                    onChanged={onRefreshDetail}
                    onError={onError}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
