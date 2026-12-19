import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  calculateJobPriceEstimate,
  resolveEffectiveRutEligibility,
  type CustomerAddonCatalogItemDto,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { resolveViewerLanguage } from '../translations/service.js';
import { toLocale } from '../jobs/snapshot.js';

export const catalogQuerySchema = z.object({
  siteId: z.string().uuid().optional(),
  lang: z.string().optional(),
  locale: z.string().optional(),
});

export async function registerCustomerCatalogRoute(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/catalog/addons',
    { preHandler: requireRole('customer', 'ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const query = parseOrThrow(catalogQuerySchema, request.query ?? {});
      const viewerLang = resolveViewerLanguage(
        query.lang ?? query.locale,
        actor.preferredLanguage,
        request.headers['accept-language'],
      );

      const site = query.siteId
        ? await ctx.repos.master.findSiteById(actor.tenantId, query.siteId)
        : actor.customerId
          ? ((await ctx.repos.master.listSitesByCustomer(actor.tenantId, actor.customerId))[0] ?? null)
          : null;
      const customer = site?.customerId
        ? await ctx.repos.master.findCustomerById(actor.tenantId, site.customerId)
        : actor.customerId
          ? await ctx.repos.master.findCustomerById(actor.tenantId, actor.customerId)
          : null;

      const addons = (await ctx.repos.catalog.listAddons(actor.tenantId, true)).filter(
        (a) => a.customerBookable,
      );
      const [siteConfigs, roomLinks, trNames, trInstr, trPrereq] = await Promise.all([
        site ? ctx.repos.siteStructure.listSiteAddonConfigs(actor.tenantId, site.id, true) : [],
        addons.length > 0
          ? ctx.repos.catalog.listAddonRoomBlocks(actor.tenantId, addons.map((a) => a.id))
          : [],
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

      const cfgByAddon = new Map(siteConfigs.map((c) => [c.addonId, c]));
      const blocksByAddon = new Map<string, string[]>();
      for (const l of roomLinks) {
        const arr = blocksByAddon.get(l.addonId) ?? [];
        arr.push(l.roomBlockId);
        blocksByAddon.set(l.addonId, arr);
      }

      const result: CustomerAddonCatalogItemDto[] = addons.map((addon) => {
        const cfg = cfgByAddon.get(addon.id);
        const rut = resolveEffectiveRutEligibility({
          customerType: customer?.customerType,
          customerIsRutEligible: customer?.isRutEligible,
          siteIsRutEligible: site?.isRutEligible,
          itemIsRutEligible: addon.isRutEligible,
        });
        const priceCalc = calculateJobPriceEstimate({
          jobTypeCode: addon.code,
          jobTypeName: addon.name,
          pricingMode: 'fixed',
          defaultHourlyRateOre: site?.hourlyRateOverrideOre ?? customer?.hourlyRateOverrideOre ?? 0,
          defaultPerSqmRateOre: null,
          defaultIsRutEligible: addon.isRutEligible,
          customerType: customer?.customerType,
          customerIsRutEligible: customer?.isRutEligible,
          siteIsRutEligible: site?.isRutEligible,
          baseMinutes: 0,
          addonMinutes: cfg?.customMinutes ?? addon.estimatedMinutes,
          totalEstimatedMinutes: cfg?.customMinutes ?? addon.estimatedMinutes,
          addons: [
            {
              addon: { ...addon, sourceLanguage: toLocale(addon.sourceLanguage) },
              quantity: 1,
              siteConfig: cfg ?? null,
            },
          ],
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
          isRutEligible: rut.isRutEligible,
          applicableRoomBlockIds: blocksByAddon.get(addon.id) ?? [],
        };
      });

      return { viewerLanguage: viewerLang, addons: result };
    },
  );
}
