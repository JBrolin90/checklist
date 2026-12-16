import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  addonItemInputSchema,
  calculateJobPriceEstimate,
  createAddonRequestSchema,
  createRoomBlockRequestSchema,
  roomBlockItemInputSchema,
  updateAddonRequestSchema,
  updateRoomBlockItemRequestSchema,
  updateRoomBlockRequestSchema,
  type CustomerAddonCatalogItemDto,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { resolveViewerLanguage } from '../translations/service.js';
import { toLocale } from '../jobs/snapshot.js';

const customerCatalogQuerySchema = z.object({
  siteId: z.string().uuid().optional(),
  lang: z.string().optional(),
  locale: z.string().optional(),
});

export async function registerCatalogRoutes(app: FastifyInstance, ctx: ApiContext): Promise<void> {
  app.get(
    '/api/v1/room-blocks',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const blocks = await ctx.repos.catalog.listRoomBlocks(actor.tenantId, false);
      const allItems = await ctx.repos.catalog.listRoomBlockItems(
        actor.tenantId,
        blocks.map((b) => b.id),
        false,
      );
      const itemsByBlock = new Map<string, typeof allItems>();
      for (const item of allItems) {
        const arr = itemsByBlock.get(item.roomBlockId) ?? [];
        arr.push(item);
        itemsByBlock.set(item.roomBlockId, arr);
      }
      return {
        roomBlocks: blocks.map((b) => ({ ...b, items: itemsByBlock.get(b.id) ?? [] })),
      };
    },
  );

  app.post(
    '/api/v1/room-blocks',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createRoomBlockRequestSchema, request.body);
      const block = await ctx.repos.catalog.createRoomBlock(actor.tenantId, body);
      const items = [];
      for (const item of body.items ?? []) {
        items.push(
          await ctx.repos.catalog.addRoomBlockItem(actor.tenantId, {
            roomBlockId: block.id,
            ...item,
          }),
        );
      }
      return reply.status(201).send({ roomBlock: { ...block, items } });
    },
  );

  app.patch(
    '/api/v1/room-blocks/:blockId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { blockId } = request.params as { blockId: string };
      assertUuid(blockId, 'blockId');
      const body = parseOrThrow(updateRoomBlockRequestSchema, request.body);
      const updated = await ctx.repos.catalog.updateRoomBlock(actor.tenantId, blockId, body);
      if (!updated) throw notFound('Room block not found');
      return { roomBlock: updated };
    },
  );

  app.post(
    '/api/v1/room-blocks/:blockId/items',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { blockId } = request.params as { blockId: string };
      assertUuid(blockId, 'blockId');
      const block = await ctx.repos.catalog.findRoomBlockById(actor.tenantId, blockId);
      if (!block) throw notFound('Room block not found');
      const body = parseOrThrow(roomBlockItemInputSchema, request.body);
      const item = await ctx.repos.catalog.addRoomBlockItem(actor.tenantId, {
        roomBlockId: blockId,
        ...body,
      });
      return reply.status(201).send({ item });
    },
  );

  app.patch(
    '/api/v1/room-blocks/:blockId/items/:itemId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { blockId, itemId } = request.params as { blockId: string; itemId: string };
      assertUuid(blockId, 'blockId');
      assertUuid(itemId, 'itemId');
      const body = parseOrThrow(updateRoomBlockItemRequestSchema, request.body);
      const updated = await ctx.repos.catalog.updateRoomBlockItem(actor.tenantId, itemId, body);
      if (!updated) throw notFound('Room block item not found');
      return { item: updated };
    },
  );

  app.get(
    '/api/v1/addons',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const addons = await ctx.repos.catalog.listAddons(actor.tenantId, false);
      const items = await ctx.repos.catalog.listAddonItems(
        actor.tenantId,
        addons.map((a) => a.id),
      );
      const itemsByAddon = new Map<string, typeof items>();
      for (const item of items) {
        const arr = itemsByAddon.get(item.addonId) ?? [];
        arr.push(item);
        itemsByAddon.set(item.addonId, arr);
      }
      return { addons: addons.map((a) => ({ ...a, items: itemsByAddon.get(a.id) ?? [] })) };
    },
  );

  app.post(
    '/api/v1/addons',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createAddonRequestSchema, request.body);
      const addon = await ctx.repos.catalog.createAddon(actor.tenantId, body);
      const items = [];
      for (const item of body.items ?? []) {
        items.push(
          await ctx.repos.catalog.addAddonItem(actor.tenantId, {
            addonId: addon.id,
            ...item,
          }),
        );
      }
      return reply.status(201).send({ addon: { ...addon, items } });
    },
  );

  app.patch(
    '/api/v1/addons/:addonId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { addonId } = request.params as { addonId: string };
      assertUuid(addonId, 'addonId');
      const body = parseOrThrow(updateAddonRequestSchema, request.body);
      const updated = await ctx.repos.catalog.updateAddon(actor.tenantId, addonId, body);
      if (!updated) throw notFound('Add-on not found');
      return { addon: updated };
    },
  );

  app.post(
    '/api/v1/addons/:addonId/items',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { addonId } = request.params as { addonId: string };
      assertUuid(addonId, 'addonId');
      const addon = await ctx.repos.catalog.findAddonById(actor.tenantId, addonId);
      if (!addon) throw notFound('Add-on not found');
      const body = parseOrThrow(addonItemInputSchema, request.body);
      const item = await ctx.repos.catalog.addAddonItem(actor.tenantId, {
        addonId,
        ...body,
      });
      return reply.status(201).send({ item });
    },
  );

  app.get(
    '/api/v1/catalog/addons',
    { preHandler: requireRole('customer', 'ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const query = parseOrThrow(customerCatalogQuerySchema, request.query ?? {});
      const viewerLang = resolveViewerLanguage(
        query.lang ?? query.locale,
        actor.preferredLanguage,
        request.headers['accept-language'],
      );

      const site = query.siteId
        ? await ctx.repos.master.findSiteById(actor.tenantId, query.siteId)
        : actor.customerId
          ? (await ctx.repos.master.listSitesByCustomer(actor.tenantId, actor.customerId))[0] ?? null
          : null;
      const customer = site
        ? await ctx.repos.master.findCustomerById(actor.tenantId, site.customerId)
        : actor.customerId
          ? await ctx.repos.master.findCustomerById(actor.tenantId, actor.customerId)
          : null;

      const addons = (await ctx.repos.catalog.listAddons(actor.tenantId, true)).filter(
        (a) => a.customerBookable,
      );
      const siteConfigs = site
        ? await ctx.repos.siteStructure.listSiteAddonConfigs(actor.tenantId, site.id, true)
        : [];
      const cfgByAddon = new Map(siteConfigs.map((c) => [c.addonId, c]));

      const [trNames, trInstr, trPrereq] = await Promise.all([
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'addon_name',
          viewerLang,
          addons.map((a) => ({ key: a.id, sourceLanguage: a.sourceLanguage, sourceText: a.name })),
        ),
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_instruction',
          viewerLang,
          addons
            .filter((a) => a.instructions)
            .map((a) => ({ key: a.id, sourceLanguage: a.sourceLanguage, sourceText: a.instructions! })),
        ),
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_prerequisite',
          viewerLang,
          addons
            .filter((a) => a.prerequisites)
            .map((a) => ({ key: a.id, sourceLanguage: a.sourceLanguage, sourceText: a.prerequisites! })),
        ),
      ]);

      const isRutEligible = site?.isRutEligible ?? customer?.isRutEligible ?? true;
      const result: CustomerAddonCatalogItemDto[] = addons.map((addon) => {
        const cfg = cfgByAddon.get(addon.id);
        const priceCalc = calculateJobPriceEstimate({
          jobTypeCode: addon.code,
          jobTypeName: addon.name,
          pricingMode: 'fixed',
          defaultHourlyRateOre: site?.hourlyRateOverrideOre ?? customer?.hourlyRateOverrideOre ?? 0,
          defaultPerSqmRateOre: null,
          defaultIsRutEligible: isRutEligible,
          baseMinutes: 0,
          addonMinutes: cfg?.customMinutes ?? addon.estimatedMinutes,
          totalEstimatedMinutes: cfg?.customMinutes ?? addon.estimatedMinutes,
          addons: [{ addon: { ...addon, sourceLanguage: toLocale(addon.sourceLanguage) }, quantity: 1, siteConfig: cfg ?? null }],
        });
        return {
          id: addon.id,
          code: addon.code,
          name: addon.name,
          translatedName: trNames.get(addon.id)?.translatedText ?? addon.name,
          sourceLanguage: toLocale(addon.sourceLanguage),
          description: addon.description,
          instructions: addon.instructions,
          translatedInstructions: addon.instructions
            ? (trInstr.get(addon.id)?.translatedText ?? addon.instructions)
            : null,
          prerequisites: addon.prerequisites,
          translatedPrerequisites: addon.prerequisites
            ? (trPrereq.get(addon.id)?.translatedText ?? addon.prerequisites)
            : null,
          estimatedMinutes: cfg?.customMinutes ?? addon.estimatedMinutes,
          pricingMode: addon.pricingMode,
          unitLabel: addon.unitLabel,
          effectiveGrossPriceOre: priceCalc.grossTotalOre,
          effectivePayableOre: priceCalc.customerPayableOre,
          isRutEligible: isRutEligible && addon.isRutEligible,
        };
      });

      return { viewerLanguage: viewerLang, addons: result };
    },
  );
}
