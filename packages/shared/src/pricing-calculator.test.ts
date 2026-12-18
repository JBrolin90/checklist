import { describe, expect, it } from 'vitest';
import { calculateJobPriceEstimate, formatSekFromOre } from './pricing-calculator.js';
import type { ChecklistAddonDto } from './types-structured.js';

describe('calculateJobPriceEstimate', () => {
  const ovenAddon: ChecklistAddonDto = {
    id: 'ad-1',
    tenantId: 't1',
    code: 'ugn_invandigt',
    name: 'Ugn invändigt',
    sourceLanguage: 'sv',
    description: null,
    instructions: null,
    prerequisites: null,
    estimatedMinutes: 45,
    pricingMode: 'fixed',
    defaultPriceOre: 50_000, // 500 kr gross -> 250 kr after 50% RUT
    unitLabel: null,
    isRutEligible: true,
    customerBookable: true,
    isActive: true,
  };

  it('calculates hourly RUT-eligible home cleaning with add-on and non-RUT travel fee', () => {
    const estimate = calculateJobPriceEstimate({
      jobTypeCode: 'hemstadning',
      jobTypeName: 'Hemstädning',
      pricingMode: 'hourly',
      defaultHourlyRateOre: 68_000, // 680 kr/h gross -> 340 kr/h after RUT
      defaultPerSqmRateOre: null,
      defaultIsRutEligible: true,
      vatRateBps: 2500,
      travelFeeOre: 10_000, // 100 kr travel (non-RUT)
      baseMinutes: 180, // 3 hours -> 2040 kr gross -> 1020 kr after RUT
      addonMinutes: 45,
      totalEstimatedMinutes: 225,
      addons: [{ addon: ovenAddon, quantity: 1 }],
    });

    expect(estimate.isRutEligible).toBe(true);
    expect(estimate.grossTotalOre).toBe(264_000); // 2040 + 500 + 100 = 2640 kr
    expect(estimate.rutDiscountOre).toBe(127_000); // 50% of (2040 + 500) = 1270 kr
    expect(estimate.customerPayableOre).toBe(137_000); // 1020 + 250 + 100 = 1370 kr
    expect(estimate.vatOre).toBe(52_800); // 20% of 2640 kr gross
    expect(formatSekFromOre(estimate.customerPayableOre)).toBe('1370 kr');
  });

  it('calculates per_sqm Flyttstädning with RUT deduction', () => {
    const estimate = calculateJobPriceEstimate({
      jobTypeCode: 'flyttstadning',
      jobTypeName: 'Flyttstädning',
      pricingMode: 'per_sqm',
      defaultHourlyRateOre: 68_000,
      defaultPerSqmRateOre: 6_800, // 68 kr/m² gross -> 34 kr/m² after RUT
      defaultIsRutEligible: true,
      siteAreaSqm: 75,
      baseMinutes: 480,
      addonMinutes: 0,
      totalEstimatedMinutes: 480,
    });

    expect(estimate.grossTotalOre).toBe(510_000); // 75 * 68 kr = 5100 kr
    expect(estimate.rutDiscountOre).toBe(255_000);
    expect(estimate.customerPayableOre).toBe(255_000); // 2550 kr
  });

  it('calculates B2B Kontorsstädning exkl. moms with 25% VAT added and zero RUT', () => {
    const estimate = calculateJobPriceEstimate({
      jobTypeCode: 'kontorsstadning',
      jobTypeName: 'Kontorsstädning',
      pricingMode: 'hourly',
      defaultHourlyRateOre: 57_500, // 575 kr/h exkl. moms
      defaultPerSqmRateOre: null,
      defaultIsRutEligible: false,
      vatRateBps: 2500,
      baseMinutes: 120, // 2 hours = 1150 kr exkl. moms
      addonMinutes: 0,
      totalEstimatedMinutes: 120,
    });

    expect(estimate.isRutEligible).toBe(false);
    expect(estimate.subtotalExclVatOre).toBe(115_000);
    expect(estimate.vatOre).toBe(28_750);
    expect(estimate.grossTotalOre).toBe(143_750);
    expect(estimate.rutDiscountOre).toBe(0);
    expect(estimate.customerPayableOre).toBe(143_750);
  });

  it('blocks RUT for company customers even if site override and add-on are marked RUT-eligible', () => {
    const estimate = calculateJobPriceEstimate({
      jobTypeCode: 'hemstadning',
      jobTypeName: 'Hemstädning',
      pricingMode: 'hourly',
      defaultHourlyRateOre: 60_000,
      defaultPerSqmRateOre: null,
      defaultIsRutEligible: true,
      customerType: 'company',
      customerIsRutEligible: true,
      siteIsRutEligible: true,
      vatRateBps: 2500,
      baseMinutes: 60,
      addonMinutes: 45,
      totalEstimatedMinutes: 105,
      addons: [{ addon: ovenAddon, quantity: 1 }],
    });

    expect(estimate.customerRutEligible).toBe(false);
    expect(estimate.isRutEligible).toBe(false);
    expect(estimate.rutDiscountOre).toBe(0);
    // B2B exkl. moms: 600 + 500 = 1100 kr + 25% VAT (275 kr) = 1375 kr
    expect(estimate.subtotalExclVatOre).toBe(110_000);
    expect(estimate.vatOre).toBe(27_500);
    expect(estimate.customerPayableOre).toBe(137_500);
  });

  it('blocks RUT when customerIsRutEligible is false even if siteIsRutEligible is true', () => {
    const estimate = calculateJobPriceEstimate({
      jobTypeCode: 'hemstadning',
      jobTypeName: 'Hemstädning',
      pricingMode: 'hourly',
      defaultHourlyRateOre: 60_000,
      defaultPerSqmRateOre: null,
      defaultIsRutEligible: true,
      customerIsRutEligible: false,
      siteIsRutEligible: true,
      baseMinutes: 60,
      addonMinutes: 0,
      totalEstimatedMinutes: 60,
    });

    expect(estimate.customerRutEligible).toBe(false);
    expect(estimate.isRutEligible).toBe(false);
    expect(estimate.rutDiscountOre).toBe(0);
  });

  it('does not grant RUT to a non-RUT job type even when site override is true for a private customer', () => {
    const estimate = calculateJobPriceEstimate({
      jobTypeCode: 'special_non_rut',
      jobTypeName: 'Ej RUT-arbete',
      pricingMode: 'hourly',
      defaultHourlyRateOre: 60_000,
      defaultPerSqmRateOre: null,
      defaultIsRutEligible: false,
      customerType: 'private',
      siteIsRutEligible: true,
      baseMinutes: 60,
      addonMinutes: 0,
      totalEstimatedMinutes: 60,
    });

    expect(estimate.customerRutEligible).toBe(true);
    expect(estimate.isRutEligible).toBe(false);
    expect(estimate.rutDiscountOre).toBe(0);
  });
});
