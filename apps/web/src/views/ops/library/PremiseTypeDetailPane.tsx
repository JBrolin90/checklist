import { useState } from 'react';
import {
  ROOM_CATEGORIES,
  groupChecklistItemsBySection,
  type ChecklistTemplateDto,
  type JobTypeDto,
  type RoomBlockDto,
  type RoomCategory,
  type TemplateBlockDto,
  type TemplateItemDto,
} from '@checklist/shared';
import { useLocale } from '../../../context/LocaleContext.js';
import { TemplateAddItemForm } from '../TemplateAddItemForm.js';
import { TemplateItemRow } from '../TemplateItemRow.js';

export interface PremiseTypeDetailPaneProps {
  selected: ChecklistTemplateDto;
  templates: ChecklistTemplateDto[];
  jobTypes: JobTypeDto[];
  roomBlocks: RoomBlockDto[];
  items: TemplateItemDto[];
  blocks: TemplateBlockDto[];
  parentItems: TemplateItemDto[];
  onSelectTemplate: (id: string) => void;
  onUpdateMeta: (patch: { category?: RoomCategory | null; parentTemplateId?: string | null }) => Promise<void>;
  onLinkJobType: (jobTypeId: string) => Promise<void>;
  onUnlinkJobType: (jobTypeId: string) => Promise<void>;
  onToggleDefault: (jobTypeId: string) => Promise<void>;
  onToggleBlock: (roomBlockId: string) => Promise<void>;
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
  onSelectTemplate,
  onUpdateMeta,
  onLinkJobType,
  onUnlinkJobType,
  onToggleDefault,
  onToggleBlock,
  onRefreshDetail,
  onError,
}: PremiseTypeDetailPaneProps) {
  const { t } = useLocale();
  const [showAllCats, setShowAllCats] = useState(false);
  const [showAddItem, setShowAddItem] = useState(false);
  const [showInherited, setShowInherited] = useState(false);
  const [linkJtId, setLinkJtId] = useState('');

  const jtMap = new Map(jobTypes.map((jt) => [jt.id, jt]));
  const attachedBlockIds = new Set(blocks.map((b) => b.roomBlockId));
  const linkedJtIds = new Set((selected.jobTypes ?? []).map((l) => l.jobTypeId));
  const activeUnlinkedJts = jobTypes.filter((jt) => jt.isActive && !linkedJtIds.has(jt.id));
  const filteredBlocks =
    showAllCats || !selected.category
      ? roomBlocks
      : roomBlocks.filter((rb) => rb.category === selected.category || attachedBlockIds.has(rb.id));
  const grouped = groupChecklistItemsBySection(items);

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between">
        <h3 style={{ margin: 0 }}>{selected.name}</h3>
        <div className="cl-row">
          <select
            className="cl-select"
            style={{ width: 'auto' }}
            value={selected.category ?? ''}
            onChange={(e) => void onUpdateMeta({ category: (e.target.value || null) as RoomCategory | null })}
          >
            <option value="">All categories</option>
            {ROOM_CATEGORIES.map((c) => <option key={c} value={c}>{t(`roomCategory.${c}`)}</option>)}
          </select>
          <select
            className="cl-select"
            style={{ width: 'auto' }}
            value={selected.parentTemplateId ?? ''}
            onChange={(e) => void onUpdateMeta({ parentTemplateId: e.target.value || null })}
          >
            <option value="">{t('opsLead.parentTemplate')}: None</option>
            {templates.filter((tpl) => tpl.id !== selected.id).map((tpl) => (
              <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
        <div className="cl-section-header">{t('library.linkedJobTypes')}</div>
        <div className="cl-row">
          {(selected.jobTypes ?? []).map((link) => {
            const jt = jtMap.get(link.jobTypeId);
            return (
              <span key={link.jobTypeId} className={`cl-badge ${link.isDefault ? 'cl-badge-accent' : ''}`}>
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
              <option key={jt.id} value={jt.id}>{jt.translatedName ?? jt.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
        <div className="cl-row-between">
          <div className="cl-section-header" style={{ flex: 1 }}>{t('library.includedRooms')}</div>
          {selected.category && (
            <label className="cl-row cl-muted" style={{ gap: 4 }}>
              <input type="checkbox" checked={showAllCats} onChange={(e) => setShowAllCats(e.target.checked)} />
              <span>{t('library.showAllCategories')}</span>
            </label>
          )}
        </div>
        <div className="cl-row">
          {filteredBlocks.map((rb) => (
            <button
              key={rb.id}
              type="button"
              className={`cl-role-chip ${attachedBlockIds.has(rb.id) ? 'cl-role-chip-active' : ''}`}
              onClick={() => void onToggleBlock(rb.id)}
            >
              {rb.translatedName ?? rb.name}
            </button>
          ))}
        </div>
      </div>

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
                <li key={pi.id} className="cl-list-item cl-muted">{pi.sourceText}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
        <div className="cl-row-between">
          <div className="cl-section-header" style={{ flex: 1 }}>{t('library.extraItems')}</div>
          <button type="button" className="cl-btn cl-btn-sm" onClick={() => setShowAddItem((p) => !p)}>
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
    </div>
  );
}
