import {
  calculateJobPriceEstimate,
  resolveStructuredChecklist,
  type ChecklistAddonDto,
  type JobPriceSnapshotDto,
  type LayeredTemplateLayer,
  type RoomBlockDto,
  type RoomBlockItemDto,
  type SiteAddonConfigDto,
  type SiteRoomDto,
  type StructuredResolveResult,
  type TemplateBlockDto,
  type TemplateItemDto,
} from '@checklist/shared';
import type { ApiRepos } from '../../types.js';
import { toLocale } from '../jobs/snapshot.js';
import { getAncestorRoomBlocks } from '../catalog/room-block-inheritance.js';

export async function loadTemplateInheritanceLayers(
  repos: ApiRepos,
  tenantId: string,
  rootTemplateId: string,
): Promise<LayeredTemplateLayer[]> {
  const chain: LayeredTemplateLayer[] = [];
  const visited = new Set<string>();
  let currentId: string | null | undefined = rootTemplateId;

  while (currentId && !visited.has(currentId) && chain.length < 3) {
    visited.add(currentId);
    const tpl = await repos.template.findTemplateById(tenantId, currentId);
    if (!tpl) break;
    const [items, blocks] = await Promise.all([
      repos.template.listTemplateItems(tenantId, tpl.id, true),
      repos.catalog.listTemplateBlocks(tenantId, tpl.id),
    ]);
    chain.unshift({
      templateId: tpl.id,
      items: items.map((i): TemplateItemDto => ({
        id: i.id,
        templateId: i.templateId,
        itemKey: i.itemKey,
        sectionName: i.sectionName,
        sourceLanguage: toLocale(i.sourceLanguage),
        sourceText: i.sourceText,
        instructions: i.instructions,
        prerequisites: i.prerequisites,
        frequencyType: i.frequencyType,
        cadenceInterval: i.cadenceInterval,
        cadenceOffset: i.cadenceOffset,
        calendarUnit: i.calendarUnit,
        estimatedMinutes: i.estimatedMinutes,
        sortOrder: i.sortOrder,
        isActive: i.isActive,
      })),
      blocks: blocks.map((b): TemplateBlockDto => ({
        id: b.id,
        templateId: b.templateId,
        roomBlockId: b.roomBlockId,
        defaultQuantity: b.defaultQuantity,
        sortOrder: b.sortOrder,
        isActive: b.isActive,
      })),
    });
    currentId = tpl.parentTemplateId;
  }

  return chain;
}

export interface ResolveSiteContextParams {
  repos: ApiRepos;
  tenantId: string;
  siteId: string;
  templateId: string;
  jobTypeId?: string | null;
  visitNumber?: number;
  scheduledDate?: string;
  explicitAddons?: Array<{ addonId: string; quantity: number }>;
}

export async function resolveSiteStructuredEstimate(params: ResolveSiteContextParams): Promise<{
  resolved: StructuredResolveResult;
  priceEstimate: JobPriceSnapshotDto | null;
  siteRooms: SiteRoomDto[];
  resolvedAddons: Array<{ addon: ChecklistAddonDto; quantity: number; siteConfig?: SiteAddonConfigDto | null }>;
}> {
  const { repos, tenantId, siteId, templateId } = params;
  const [site, tenant, templateLayers, siteRoomsRaw, siteOverrides, siteAddonConfigsRaw, allAddons, completions] =
    await Promise.all([
      repos.master.findSiteById(tenantId, siteId),
      repos.auth.findTenantById(tenantId),
      loadTemplateInheritanceLayers(repos, tenantId, templateId),
      repos.siteStructure.listSiteRooms(tenantId, siteId, true),
      repos.template.listSiteOverrides(tenantId, siteId, templateId, true),
      repos.siteStructure.listSiteAddonConfigs(tenantId, siteId, true),
      repos.catalog.listAddons(tenantId, true),
      repos.siteStructure.listSiteItemCompletions(tenantId, siteId),
    ]);

  const customer = site?.customerId ? await repos.master.findCustomerById(tenantId, site.customerId) : null;
  const effectiveJobTypeId = params.jobTypeId ?? site?.defaultJobTypeId ?? customer?.defaultJobTypeId;
  const jobType = effectiveJobTypeId
    ? await repos.master.findJobTypeById(tenantId, effectiveJobTypeId)
    : null;

  const [blocksRaw, allBlockItemsRaw, addonItemsRaw] = await Promise.all([
    repos.catalog.listRoomBlocks(tenantId, true),
    repos.catalog.listRoomBlockItems(tenantId, undefined, true),
    allAddons.length > 0
      ? repos.catalog.listAddonItems(tenantId, allAddons.map((a) => a.id))
      : Promise.resolve([]),
  ]);

  const blockItemsByBlock = new Map<string, RoomBlockItemDto[]>();
  for (const bi of allBlockItemsRaw) {
    const arr = blockItemsByBlock.get(bi.roomBlockId) ?? [];
    arr.push({ ...bi, sourceLanguage: toLocale(bi.sourceLanguage) });
    blockItemsByBlock.set(bi.roomBlockId, arr);
  }

  const rawById = new Map(blocksRaw.map((b) => [b.id, b]));
  const roomBlocksById = new Map<string, RoomBlockDto & { items: RoomBlockItemDto[] }>();
  for (const blk of blocksRaw) {
    const ownItems = blockItemsByBlock.get(blk.id) ?? [];
    const seenKeys = new Set(ownItems.map((i) => i.itemKey));
    const mergedItems: RoomBlockItemDto[] = [...ownItems];
    for (const anc of getAncestorRoomBlocks(blk.id, rawById)) {
      for (const item of blockItemsByBlock.get(anc.id) ?? []) {
        if (seenKeys.has(item.itemKey)) continue;
        seenKeys.add(item.itemKey);
        mergedItems.push(item);
      }
    }
    roomBlocksById.set(blk.id, {
      ...blk,
      sourceLanguage: toLocale(blk.sourceLanguage),
      items: mergedItems,
    });
  }

  const addonItemsByAddon = new Map<string, typeof addonItemsRaw>();
  for (const ai of addonItemsRaw) {
    const arr = addonItemsByAddon.get(ai.addonId) ?? [];
    arr.push(ai);
    addonItemsByAddon.set(ai.addonId, arr);
  }

  const addonsById = new Map<string, ChecklistAddonDto>();
  for (const ad of allAddons) {
    addonsById.set(ad.id, {
      ...ad,
      sourceLanguage: toLocale(ad.sourceLanguage),
      items: (addonItemsByAddon.get(ad.id) ?? []).map((i) => ({
        ...i,
        sourceLanguage: toLocale(i.sourceLanguage),
      })),
    });
  }

  const siteRooms: SiteRoomDto[] = siteRoomsRaw.map((r) => ({
    ...r,
    sourceLanguage: toLocale(r.sourceLanguage),
    roomBlockName: roomBlocksById.get(r.roomBlockId)?.name,
  }));

  const siteAddonConfigs: SiteAddonConfigDto[] = siteAddonConfigsRaw;
  const cfgByAddon = new Map(siteAddonConfigs.map((c) => [c.addonId, c]));
  const jobAddons = (params.explicitAddons ?? [])
    .map((ea) => {
      const addon = addonsById.get(ea.addonId);
      return addon ? { addon, quantity: ea.quantity } : null;
    })
    .filter((x): x is { addon: ChecklistAddonDto; quantity: number } => Boolean(x));

  const lastCompletedAtByKey = new Map<string, string>();
  for (const c of completions) lastCompletedAtByKey.set(c.itemKey, c.lastCompletedAt.toISOString());

  const visitNumber = params.visitNumber ?? (site ? site.completedVisitCount + 1 : 1);
  const resolved = resolveStructuredChecklist({
    templateLayers,
    roomBlocksById,
    siteRooms,
    siteOverrides: siteOverrides.map((o) => ({
      ...o,
      sourceLanguage: o.sourceLanguage ? toLocale(o.sourceLanguage) : null,
    })),
    siteAddonConfigs,
    jobAddons,
    addonsById,
    visitNumber,
    scheduledDate: params.scheduledDate,
    lastCompletedAtByKey,
    firstVisitExtraMinutes: site?.firstVisitExtraMinutes ?? 0,
    occupantCount: site?.occupantCount,
    petCount: site?.petCount ?? 0,
    occupancySettings: tenant
      ? {
          baselineOccupants: tenant.baselineOccupants,
          extraMinutesPerOccupant: tenant.extraMinutesPerOccupant,
          extraMinutesPerPet: tenant.extraMinutesPerPet,
        }
      : null,
  });

  // Collect applied add-ons from resolved items + explicit/recurring addons for price estimation
  const usedAddonMap = new Map<string, { addon: ChecklistAddonDto; quantity: number; siteConfig?: SiteAddonConfigDto | null }>();
  for (const ja of jobAddons) {
    usedAddonMap.set(ja.addon.id, { addon: ja.addon, quantity: ja.quantity, siteConfig: cfgByAddon.get(ja.addon.id) });
  }
  for (const item of resolved.items) {
    if (item.addonId && !usedAddonMap.has(item.addonId)) {
      const addon = addonsById.get(item.addonId);
      const cfg = cfgByAddon.get(item.addonId);
      if (addon) usedAddonMap.set(addon.id, { addon, quantity: cfg?.quantity ?? 1, siteConfig: cfg });
    }
  }
  const resolvedAddons = Array.from(usedAddonMap.values());

  const priceEstimate = jobType
    ? calculateJobPriceEstimate({
        jobTypeCode: jobType.code,
        jobTypeName: jobType.name,
        pricingMode: jobType.pricingMode,
        defaultHourlyRateOre: jobType.defaultHourlyRateOre,
        defaultPerSqmRateOre: jobType.defaultPerSqmRateOre,
        defaultIsRutEligible: jobType.defaultIsRutEligible,
        vatRateBps: jobType.vatRateBps,
        customerType: customer?.customerType,
        customerIsRutEligible: customer?.isRutEligible,
        customerHourlyRateOverrideOre: customer?.hourlyRateOverrideOre,
        customerPerSqmRateOverrideOre: customer?.perSqmRateOverrideOre,
        siteIsRutEligible: site?.isRutEligible,
        siteHourlyRateOverrideOre: site?.hourlyRateOverrideOre,
        sitePerSqmRateOverrideOre: site?.perSqmRateOverrideOre,
        siteAreaSqm: site?.areaSqm,
        travelFeeOre: site?.travelFeeOre ?? 0,
        materialFeeOre: site?.materialFeeOre ?? 0,
        baseMinutes:
          resolved.roomBaseMinutes +
          resolved.itemMinutes +
          resolved.firstVisitExtraMinutes +
          resolved.occupancyExtraMinutes,
        addonMinutes: resolved.addonMinutes,
        occupancyExtraMinutes: resolved.occupancyExtraMinutes,
        totalEstimatedMinutes: resolved.totalEstimatedMinutes,
        addons: resolvedAddons,
      })
    : null;

  return { resolved, priceEstimate, siteRooms, resolvedAddons };
}
