import type {
  ChecklistAddonDto,
  JobPriceSnapshotDto,
  PriceLineItemDto,
  PricingMode,
  SiteAddonConfigDto,
} from './types-structured.js';

export interface PriceCalculationInput {
  jobTypeCode: string;
  jobTypeName: string;
  pricingMode: PricingMode;
  defaultHourlyRateOre: number | null | undefined;
  defaultPerSqmRateOre: number | null | undefined;
  defaultIsRutEligible: boolean;
  vatRateBps?: number;
  customerIsRutEligible?: boolean | null;
  customerHourlyRateOverrideOre?: number | null;
  customerPerSqmRateOverrideOre?: number | null;
  siteIsRutEligible?: boolean | null;
  siteHourlyRateOverrideOre?: number | null;
  sitePerSqmRateOverrideOre?: number | null;
  siteAreaSqm?: number | null;
  travelFeeOre?: number;
  materialFeeOre?: number;
  fixedBaseOre?: number;
  baseMinutes: number;
  addonMinutes: number;
  totalEstimatedMinutes: number;
  addons?: ReadonlyArray<{
    addon: ChecklistAddonDto;
    quantity: number;
    siteConfig?: SiteAddonConfigDto | null;
  }>;
}

/**
 * Computes an immutable Swedish price breakdown in integer öre (100 öre = 1 SEK).
 *
 * - Private RUT-eligible pricing (`isRutEligible = true`) treats rates as **inkl. moms** (gross),
 *   applies 50% RUT deduction strictly to RUT-eligible labor (excluding travel/material fees),
 *   and extracts VAT (`vatOre = gross - round(gross / (1 + vatRate))`).
 * - Commercial B2B pricing (`isRutEligible = false`) treats rates as **exkl. moms**, adds VAT on top,
 *   and applies `rutDiscountOre = 0`.
 */
export function calculateJobPriceEstimate(input: PriceCalculationInput): JobPriceSnapshotDto {
  const isRutEligible =
    input.siteIsRutEligible ?? input.customerIsRutEligible ?? input.defaultIsRutEligible;
  const vatRateBps = input.vatRateBps ?? 2500;

  const hourlyRateOre =
    input.siteHourlyRateOverrideOre ??
    input.customerHourlyRateOverrideOre ??
    input.defaultHourlyRateOre ??
    0;
  const perSqmRateOre =
    input.sitePerSqmRateOverrideOre ??
    input.customerPerSqmRateOverrideOre ??
    input.defaultPerSqmRateOre ??
    0;

  const lineItems: PriceLineItemDto[] = [];
  const baseMins = Math.max(0, input.baseMinutes);

  let baseUnitOre = 0;
  let baseQty = 1;
  let baseGrossOre = 0;

  if (input.pricingMode === 'per_sqm' && (input.siteAreaSqm ?? 0) > 0 && perSqmRateOre > 0) {
    baseUnitOre = perSqmRateOre;
    baseQty = input.siteAreaSqm ?? 0;
    baseGrossOre = baseUnitOre * baseQty;
  } else if (input.pricingMode === 'fixed' && (input.fixedBaseOre ?? 0) > 0) {
    baseUnitOre = input.fixedBaseOre ?? 0;
    baseQty = 1;
    baseGrossOre = baseUnitOre;
  } else {
    baseUnitOre = hourlyRateOre;
    baseQty = Math.round((baseMins / 60) * 100) / 100;
    baseGrossOre = Math.round((baseMins / 60) * hourlyRateOre);
  }

  if (baseGrossOre > 0 || baseMins > 0) {
    const rutDiscountOre = isRutEligible ? Math.round(baseGrossOre * 0.5) : 0;
    lineItems.push({
      kind: 'base_labor',
      code: input.jobTypeCode,
      label: input.jobTypeName,
      quantity: baseQty,
      unitPriceOre: baseUnitOre,
      grossTotalOre: baseGrossOre,
      rutEligible: isRutEligible,
      rutDiscountOre,
    });
  }

  for (const { addon, quantity, siteConfig } of input.addons ?? []) {
    const qty = Math.max(1, quantity);
    const effectiveMins = siteConfig?.customMinutes ?? addon.estimatedMinutes ?? 0;
    let unitPriceOre = siteConfig?.customPriceOre ?? addon.defaultPriceOre;
    let grossAddonOre = 0;

    if (addon.pricingMode === 'hourly' && siteConfig?.customPriceOre == null) {
      unitPriceOre = Math.round((effectiveMins / 60) * hourlyRateOre);
      grossAddonOre = unitPriceOre * qty;
    } else if (addon.pricingMode === 'fixed') {
      grossAddonOre = unitPriceOre;
    } else {
      grossAddonOre = unitPriceOre * qty;
    }

    const addonRutEligible = isRutEligible && addon.isRutEligible;
    const rutDiscountOre = addonRutEligible ? Math.round(grossAddonOre * 0.5) : 0;
    lineItems.push({
      kind: 'addon',
      code: addon.code,
      label: addon.name,
      quantity: qty,
      unitPriceOre,
      grossTotalOre: grossAddonOre,
      rutEligible: addonRutEligible,
      rutDiscountOre,
    });
  }

  const travelFeeOre = Math.max(0, input.travelFeeOre ?? 0);
  if (travelFeeOre > 0) {
    lineItems.push({
      kind: 'travel_fee',
      code: 'travel_fee',
      label: 'Inställelse / Resa',
      quantity: 1,
      unitPriceOre: travelFeeOre,
      grossTotalOre: travelFeeOre,
      rutEligible: false,
      rutDiscountOre: 0,
    });
  }

  const materialFeeOre = Math.max(0, input.materialFeeOre ?? 0);
  if (materialFeeOre > 0) {
    lineItems.push({
      kind: 'material_fee',
      code: 'material_fee',
      label: 'Städmaterial',
      quantity: 1,
      unitPriceOre: materialFeeOre,
      grossTotalOre: materialFeeOre,
      rutEligible: false,
      rutDiscountOre: 0,
    });
  }

  const rawTotalOre = lineItems.reduce((sum, item) => sum + item.grossTotalOre, 0);
  const rutDiscountOre = lineItems.reduce((sum, item) => sum + item.rutDiscountOre, 0);

  let subtotalExclVatOre: number;
  let vatOre: number;
  let grossTotalOre: number;

  if (isRutEligible) {
    grossTotalOre = rawTotalOre;
    subtotalExclVatOre = Math.round(grossTotalOre / (1 + vatRateBps / 10_000));
    vatOre = grossTotalOre - subtotalExclVatOre;
  } else {
    subtotalExclVatOre = rawTotalOre;
    vatOre = Math.round((subtotalExclVatOre * vatRateBps) / 10_000);
    grossTotalOre = subtotalExclVatOre + vatOre;
  }

  return {
    currency: 'SEK',
    pricingMode: input.pricingMode,
    isRutEligible,
    vatRateBps,
    estimatedMinutes: Math.max(0, input.totalEstimatedMinutes),
    subtotalExclVatOre,
    vatOre,
    grossTotalOre,
    rutDiscountOre,
    customerPayableOre: Math.max(0, grossTotalOre - rutDiscountOre),
    lineItems,
  };
}

export function formatSekFromOre(ore: number): string {
  const sek = ore / 100;
  return Number.isInteger(sek) ? `${sek} kr` : `${sek.toFixed(2)} kr`;
}
