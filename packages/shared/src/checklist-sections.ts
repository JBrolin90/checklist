export interface SectionGroupableItem {
  sectionName?: string | null;
  translatedSectionName?: string | null;
}

export interface ChecklistSectionGroup<T extends SectionGroupableItem> {
  key: string;
  title: string | null;
  items: T[];
}

/**
 * Groups checklist items by section label while preserving order of first appearance.
 */
export function groupChecklistItemsBySection<T extends SectionGroupableItem>(
  items: readonly T[],
): Array<ChecklistSectionGroup<T>> {
  const groups: Array<ChecklistSectionGroup<T>> = [];
  const byKey = new Map<string, ChecklistSectionGroup<T>>();

  for (const item of items) {
    const rawTitle = (item.translatedSectionName ?? item.sectionName ?? '').trim();
    const key = rawTitle.length > 0 ? rawTitle.toLowerCase() : '__general__';
    let group = byKey.get(key);
    if (!group) {
      group = { key, title: rawTitle.length > 0 ? rawTitle : null, items: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }

  return groups;
}

export interface ResolveJobTemplateParams {
  explicitJobTemplateId: string | null | undefined;
  siteBaseTemplateId: string | null | undefined;
  customerBaseTemplateId: string | null | undefined;
  effectiveDefaultJobTypeId: string | null | undefined;
  jobTypeId: string;
  jobTypeDefaultTemplateId: string | null | undefined;
  firstLinkedJobTypeTemplateId?: string | null | undefined;
}

export interface JobTemplateResolution {
  templateId: string | null;
  source: 'explicit' | 'site_base' | 'customer_base' | 'job_type_default' | 'none';
}

/**
 * Resolves which base checklist template applies to a job or site preview.
 */
export function resolveJobTemplateChoice(params: ResolveJobTemplateParams): JobTemplateResolution {
  if (params.explicitJobTemplateId) {
    return { templateId: params.explicitJobTemplateId, source: 'explicit' };
  }

  const matchesDefaultJobType =
    !params.effectiveDefaultJobTypeId || params.jobTypeId === params.effectiveDefaultJobTypeId;

  if (matchesDefaultJobType) {
    if (params.siteBaseTemplateId) {
      return { templateId: params.siteBaseTemplateId, source: 'site_base' };
    }
    if (params.customerBaseTemplateId) {
      return { templateId: params.customerBaseTemplateId, source: 'customer_base' };
    }
  }

  const fallbackId = params.jobTypeDefaultTemplateId ?? params.firstLinkedJobTypeTemplateId ?? null;
  if (fallbackId) {
    return { templateId: fallbackId, source: 'job_type_default' };
  }

  return { templateId: null, source: 'none' };
}
