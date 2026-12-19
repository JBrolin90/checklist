import { useCallback, useEffect, useState } from 'react';
import type {
  ChecklistTemplateDto,
  JobTypeDto,
  RoomBlockDto,
  TemplateBlockDto,
  TemplateItemDto,
} from '@checklist/shared';
import { catalogApi } from '../../../api/catalog-endpoints.js';
import { api } from '../../../api/endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';
import { TemplateImportCard } from '../TemplateImportCard.js';
import { PremiseTypeDetailPane } from './PremiseTypeDetailPane.js';
import { PremiseTypeEditorModal } from './PremiseTypeEditorModal.js';
import { LibraryEntitySanitizeModal } from './LibraryEntitySanitizeModal.js';

export interface PremiseTypesLibraryTabProps {
  templates: ChecklistTemplateDto[];
  jobTypes: JobTypeDto[];
  roomBlocks: RoomBlockDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function PremiseTypesLibraryTab({
  templates,
  jobTypes,
  roomBlocks,
  onChanged,
  onError,
}: PremiseTypesLibraryTabProps) {
  const { t } = useLocale();
  const activeTemplates = templates.filter((tpl) => tpl.isActive);
  const [selectedId, setSelectedId] = useState(activeTemplates[0]?.id ?? '');
  const [items, setItems] = useState<TemplateItemDto[]>([]);
  const [blocks, setBlocks] = useState<TemplateBlockDto[]>([]);
  const [parentItems, setParentItems] = useState<TemplateItemDto[]>([]);
  const [editorTarget, setEditorTarget] = useState<'new' | ChecklistTemplateDto | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showSanitize, setShowSanitize] = useState(false);

  const selected =
    activeTemplates.find((tpl) => tpl.id === selectedId) ?? activeTemplates[0] ?? null;

  const loadDetail = useCallback(async () => {
    if (!selected) {
      setItems([]);
      setBlocks([]);
      setParentItems([]);
      return;
    }
    try {
      const detail = await api.getTemplate(selected.id);
      setItems(detail.items);
      setBlocks(detail.blocks ?? []);
      if (selected.parentTemplateId) {
        const parent = await api.getTemplate(selected.parentTemplateId);
        setParentItems(parent.items);
      } else {
        setParentItems([]);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [onError, selected, t]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleLinkJobType = async (jobTypeId: string) => {
    if (!selected || !jobTypeId) return;
    const current = selected.jobTypes ?? [];
    if (current.some((l) => l.jobTypeId === jobTypeId)) return;
    try {
      await api.setTemplateJobTypes(selected.id, {
        jobTypeLinks: [...current, { jobTypeId, isDefault: false }],
      });
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleUnlinkJobType = async (jobTypeId: string) => {
    if (!selected) return;
    try {
      await api.setTemplateJobTypes(selected.id, {
        jobTypeLinks: (selected.jobTypes ?? []).filter((l) => l.jobTypeId !== jobTypeId),
      });
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleToggleDefault = async (jobTypeId: string) => {
    if (!selected) return;
    try {
      await api.setTemplateJobTypes(selected.id, {
        jobTypeLinks: (selected.jobTypes ?? []).map((l) =>
          l.jobTypeId === jobTypeId ? { ...l, isDefault: !l.isDefault } : l,
        ),
      });
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleSaveBlocks = async (next: TemplateBlockDto[]) => {
    if (!selected) return;
    try {
      await catalogApi.setTemplateBlocks(selected.id, {
        blocks: next.map((b, i) => ({
          roomBlockId: b.roomBlockId,
          defaultQuantity: b.defaultQuantity,
          sortOrder: (i + 1) * 10,
          isActive: true,
        })),
      });
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const renderGroupNodes = (group: ChecklistTemplateDto[]) => {
    const groupIds = new Set(group.map((g) => g.id));
    const roots = group.filter((g) => !g.parentTemplateId || !groupIds.has(g.parentTemplateId));
    return roots.map((root) => {
      const children = group.filter((c) => c.parentTemplateId === root.id);
      return (
        <div key={root.id}>
          <button
            type="button"
            className={`cl-tree-item ${selected?.id === root.id ? 'cl-tree-item-active' : ''}`}
            onClick={() => setSelectedId(root.id)}
          >
            <span>{root.translatedName ?? root.name}</span>
            <span className="cl-badge">{root.blockCount ?? 0}</span>
          </button>
          {children.map((child) => (
            <button
              key={child.id}
              type="button"
              className={`cl-tree-item cl-tree-child ${selected?.id === child.id ? 'cl-tree-item-active' : ''}`}
              onClick={() => setSelectedId(child.id)}
            >
              <span>↳ {child.translatedName ?? child.name}</span>
              <span className="cl-badge">{child.blockCount ?? 0}</span>
            </button>
          ))}
        </div>
      );
    });
  };

  const residential = activeTemplates.filter((tpl) => !tpl.category || tpl.category === 'residential');
  const offices = activeTemplates.filter((tpl) => tpl.category === 'commercial');
  const properties = activeTemplates.filter((tpl) => tpl.category === 'property');

  return (
    <div className="cl-master-detail">
      <div className="cl-card cl-tree-sidebar">
        <div className="cl-row-between">
          <strong>{t('library.premiseTypes')}</strong>
          <div className="cl-row" style={{ gap: 4 }}>
            <button
              type="button"
              className="cl-btn cl-btn-sm"
              onClick={() => setShowSanitize(true)}
            >
              {t('library.sanitizeShort')}
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-sm"
              title={t('library.extractDocNote')}
              onClick={() => setShowImport(true)}
            >
              {t('library.extractDoc')}
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-sm cl-btn-primary"
              onClick={() => setEditorTarget('new')}
            >
              +
            </button>
          </div>
        </div>

        <div className="cl-tree-group-title">{t('library.residentialGroup')}</div>
        {residential.length === 0 ? (
          <div className="cl-muted" style={{ padding: '0 8px' }}>—</div>
        ) : (
          renderGroupNodes(residential)
        )}

        <div className="cl-tree-group-title" style={{ marginTop: 8 }}>
          {t('library.commercialGroup')}
        </div>
        {offices.length > 0 && (
          <>
            <div className="cl-muted" style={{ padding: '2px 8px', fontSize: '0.78rem' }}>
              {t('library.officesSubgroup')}
            </div>
            {renderGroupNodes(offices)}
          </>
        )}
        {properties.length > 0 && (
          <>
            <div className="cl-muted" style={{ padding: '2px 8px', fontSize: '0.78rem' }}>
              {t('library.propertiesSubgroup')}
            </div>
            {renderGroupNodes(properties)}
          </>
        )}
        {offices.length === 0 && properties.length === 0 && (
          <div className="cl-muted" style={{ padding: '0 8px' }}>—</div>
        )}
      </div>

      {selected && (
        <PremiseTypeDetailPane
          selected={selected}
          templates={activeTemplates}
          jobTypes={jobTypes}
          roomBlocks={roomBlocks}
          items={items}
          blocks={blocks}
          parentItems={parentItems}
          onEdit={() => setEditorTarget(selected)}
          onSelectTemplate={setSelectedId}
          onLinkJobType={handleLinkJobType}
          onUnlinkJobType={handleUnlinkJobType}
          onToggleDefault={handleToggleDefault}
          onSaveBlocks={handleSaveBlocks}
          onRefreshDetail={loadDetail}
          onError={onError}
        />
      )}

      {editorTarget !== null && (
        <PremiseTypeEditorModal
          template={editorTarget === 'new' ? null : editorTarget}
          allTemplates={activeTemplates}
          onClose={() => setEditorTarget(null)}
          onSaved={async (nextId) => {
            await onChanged();
            if (nextId !== undefined) setSelectedId(nextId);
          }}
          onError={onError}
        />
      )}

      {showImport && (
        <div className="cl-modal-backdrop" onClick={() => setShowImport(false)}>
          <div className="cl-modal-card cl-stack" onClick={(e) => e.stopPropagation()}>
            <div className="cl-banner-info">{t('library.extractDocNote')}</div>
            <TemplateImportCard
              jobTypes={jobTypes}
              onImported={async (id) => {
                setShowImport(false);
                await onChanged();
                if (id) setSelectedId(id);
              }}
            />
          </div>
        </div>
      )}

      {showSanitize && (
        <LibraryEntitySanitizeModal
          scope="premise_types"
          onClose={() => setShowSanitize(false)}
          onApplied={async () => {
            await onChanged();
          }}
          onError={onError}
        />
      )}
    </div>
  );
}
