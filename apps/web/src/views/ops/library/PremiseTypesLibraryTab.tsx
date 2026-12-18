import { useCallback, useEffect, useState } from 'react';
import type {
  ChecklistTemplateDto,
  JobTypeDto,
  RoomBlockDto,
  RoomCategory,
  TemplateBlockDto,
  TemplateItemDto,
} from '@checklist/shared';
import { catalogApi } from '../../../api/catalog-endpoints.js';
import { api } from '../../../api/endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';
import { TemplateCreateForm } from '../TemplateCreateForm.js';
import { TemplateImportCard } from '../TemplateImportCard.js';
import { PremiseTypeDetailPane } from './PremiseTypeDetailPane.js';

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
  const [selectedId, setSelectedId] = useState(templates[0]?.id ?? '');
  const [items, setItems] = useState<TemplateItemDto[]>([]);
  const [blocks, setBlocks] = useState<TemplateBlockDto[]>([]);
  const [parentItems, setParentItems] = useState<TemplateItemDto[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const selected = templates.find((tpl) => tpl.id === selectedId) ?? templates[0] ?? null;
  const attachedBlockIds = new Set(blocks.map((b) => b.roomBlockId));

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

  const handleToggleBlock = async (roomBlockId: string) => {
    if (!selected) return;
    const next = attachedBlockIds.has(roomBlockId)
      ? blocks.filter((b) => b.roomBlockId !== roomBlockId)
      : [
          ...blocks,
          {
            id: '',
            templateId: selected.id,
            roomBlockId,
            defaultQuantity: 1,
            sortOrder: (blocks.length + 1) * 10,
            isActive: true,
          },
        ];
    try {
      await catalogApi.setTemplateBlocks(selected.id, {
        blocks: next.map((b, i) => ({
          roomBlockId: b.roomBlockId,
          defaultQuantity: b.defaultQuantity,
          sortOrder: (i + 1) * 10,
          isActive: true,
        })),
      });
      await loadDetail();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleUpdateMeta = async (patch: {
    category?: RoomCategory | null;
    parentTemplateId?: string | null;
  }) => {
    if (!selected) return;
    try {
      await api.updateTemplate(selected.id, patch);
      await onChanged();
      await loadDetail();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const rootTemplates = templates.filter((tpl) => !tpl.parentTemplateId);

  return (
    <div className="cl-master-detail">
      <div className="cl-card cl-tree-sidebar">
        <div className="cl-row-between">
          <strong>{t('library.premiseTypes')}</strong>
          <div className="cl-row" style={{ gap: 4 }}>
            <button type="button" className="cl-btn cl-btn-sm" onClick={() => setShowImport(true)}>
              Import
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-sm cl-btn-primary"
              onClick={() => setShowCreate(true)}
            >
              +
            </button>
          </div>
        </div>
        {rootTemplates.map((root) => {
          const children = templates.filter((c) => c.parentTemplateId === root.id);
          return (
            <div key={root.id}>
              <button
                type="button"
                className={`cl-tree-item ${selected?.id === root.id ? 'cl-tree-item-active' : ''}`}
                onClick={() => setSelectedId(root.id)}
              >
                <span>{root.name}</span>
                {root.category && <span className="cl-badge">{t(`roomCategory.${root.category}`)}</span>}
              </button>
              {children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  className={`cl-tree-item cl-tree-child ${selected?.id === child.id ? 'cl-tree-item-active' : ''}`}
                  onClick={() => setSelectedId(child.id)}
                >
                  <span>↳ {child.name}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>

      {selected && (
        <PremiseTypeDetailPane
          selected={selected}
          templates={templates}
          jobTypes={jobTypes}
          roomBlocks={roomBlocks}
          items={items}
          blocks={blocks}
          parentItems={parentItems}
          onSelectTemplate={setSelectedId}
          onUpdateMeta={handleUpdateMeta}
          onLinkJobType={handleLinkJobType}
          onUnlinkJobType={handleUnlinkJobType}
          onToggleDefault={handleToggleDefault}
          onToggleBlock={handleToggleBlock}
          onRefreshDetail={loadDetail}
          onError={onError}
        />
      )}

      {showCreate && (
        <div className="cl-modal-backdrop" onClick={() => setShowCreate(false)}>
          <div className="cl-modal-card" onClick={(e) => e.stopPropagation()}>
            <TemplateCreateForm
              templates={templates}
              onCreated={async (id) => {
                setShowCreate(false);
                await onChanged();
                setSelectedId(id);
              }}
              onError={onError}
            />
          </div>
        </div>
      )}

      {showImport && (
        <div className="cl-modal-backdrop" onClick={() => setShowImport(false)}>
          <div className="cl-modal-card" onClick={(e) => e.stopPropagation()}>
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
    </div>
  );
}
