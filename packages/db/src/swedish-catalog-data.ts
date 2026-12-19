import type { AddonPricingMode, PricingMode, RoomCategory } from '@checklist/shared';

export interface SeedJobTypeDef {
  code: string;
  name: string;
  description: string;
  category: RoomCategory;
  parentJobTypeCode?: string;
  aliases?: string[];
  pricingMode: PricingMode;
  defaultHourlyRateOre: number | null;
  defaultPerSqmRateOre: number | null;
  defaultIsRutEligible: boolean;
  vatRateBps: number;
}

export interface SeedAddonDef {
  code: string;
  name: string;
  description: string;
  instructions?: string;
  prerequisites?: string;
  estimatedMinutes: number;
  pricingMode: AddonPricingMode;
  defaultPriceOre: number;
  unitLabel?: string;
  isRutEligible: boolean;
  customerBookable: boolean;
  applicableRoomBlockCodes?: string[];
}

export const SWEDISH_JOB_TYPES: SeedJobTypeDef[] = [
  {
    code: 'hemstadning',
    name: 'Hemstädning',
    description: 'Löpande underhållsstädning i möblerat hem (RUT-berättigad)',
    category: 'residential',
    pricingMode: 'hourly',
    defaultHourlyRateOre: 68_000,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'storstadning',
    name: 'Storstädning',
    description: 'Djuprengöring av bostad inklusive lister, karmar och badrumsfogar',
    category: 'residential',
    aliases: ['Vårstädning', 'Julstädning'],
    pricingMode: 'hourly',
    defaultHourlyRateOre: 64_000,
    defaultPerSqmRateOre: 6_800,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'varstadning',
    name: 'Vårstädning',
    description: 'Marknadsföringsnamn/variant av storstädning inför vårsäsongen',
    category: 'residential',
    parentJobTypeCode: 'storstadning',
    pricingMode: 'hourly',
    defaultHourlyRateOre: null,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'flyttstadning',
    name: 'Flyttstädning',
    description: 'Nollställd besiktningsstädning enligt Mäklarsamfundets riktlinjer',
    category: 'residential',
    pricingMode: 'per_sqm',
    defaultHourlyRateOre: 68_000,
    defaultPerSqmRateOre: 6_800,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'visningsstadning',
    name: 'Visningsstädning',
    description: 'Detaljstädning inför bostadsfotografering och visning',
    category: 'residential',
    pricingMode: 'hourly',
    defaultHourlyRateOre: 66_000,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'engangsstadning',
    name: 'Engångsstädning',
    description: 'Enstaka städtillfälle utan löpande abonnemang (RUT-berättigad)',
    category: 'residential',
    pricingMode: 'hourly',
    defaultHourlyRateOre: 68_000,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'provstadning',
    name: 'Provstädning',
    description: 'Första provtillfälle inför löpande hemstädning',
    category: 'residential',
    parentJobTypeCode: 'hemstadning',
    pricingMode: 'hourly',
    defaultHourlyRateOre: null,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'fonsterputs',
    name: 'Fönsterputs',
    description: 'Fristående fönsterputsning för privatbostäder (RUT-berättigad)',
    category: 'residential',
    pricingMode: 'hourly',
    defaultHourlyRateOre: 68_000,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'flytthjalp',
    name: 'Flytthjälp',
    description: 'Bär- och packhjälp vid flytt (RUT-berättigad)',
    category: 'residential',
    pricingMode: 'hourly',
    defaultHourlyRateOre: 68_000,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'tradgardsstadning',
    name: 'Trädgårdsstädning',
    description: 'Enklare trädgårds- och utomhusstädning (RUT-berättigad)',
    category: 'residential',
    pricingMode: 'hourly',
    defaultHourlyRateOre: 68_000,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: true,
    vatRateBps: 2500,
  },
  {
    code: 'kontorsstadning',
    name: 'Kontorsstädning',
    description: 'Löpande lokalvård för kontor och arbetsplatser (exkl. moms, ej RUT)',
    category: 'commercial',
    pricingMode: 'hourly',
    defaultHourlyRateOre: 57_500,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: false,
    vatRateBps: 2500,
  },
  {
    code: 'trappstadning',
    name: 'Trappstädning',
    description: 'Trapphus, entré och hiss för BRF och fastighetsägare (ej RUT)',
    category: 'property',
    pricingMode: 'hourly',
    defaultHourlyRateOre: 52_000,
    defaultPerSqmRateOre: null,
    defaultIsRutEligible: false,
    vatRateBps: 2500,
  },
];

export const SWEDISH_ADDONS: SeedAddonDef[] = [
  {
    code: 'ugn_invandigt',
    name: 'Ugn invändigt (inkl. plåtar)',
    description: 'Grundlig invändig rengöring av ugn, ugnslucka och plåtar/galler',
    instructions: 'Använd skonsamt ugnsmedel på emaljerade ytor',
    prerequisites: 'Plocka ur lösa ugnsformar före städning',
    estimatedMinutes: 45,
    pricingMode: 'fixed',
    defaultPriceOre: 50_000,
    isRutEligible: true,
    customerBookable: true,
    applicableRoomBlockCodes: ['kok'],
  },
  {
    code: 'kyl_invandigt',
    name: 'Kylskåp invändigt',
    description: 'Urplockning, rengöring av hyllplan, lådor och gummilister',
    prerequisites: 'Ställ ömtåliga matvaror samlat på en hylla',
    estimatedMinutes: 45,
    pricingMode: 'fixed',
    defaultPriceOre: 50_000,
    isRutEligible: true,
    customerBookable: true,
    applicableRoomBlockCodes: ['kok'],
  },
  {
    code: 'frys_invandigt',
    name: 'Frys invändigt',
    description: 'Invändig rengöring av frys och lister',
    prerequisites: 'Frysen måste vara avstängd och helt avfrostad före ankomst',
    estimatedMinutes: 45,
    pricingMode: 'fixed',
    defaultPriceOre: 50_000,
    isRutEligible: true,
    customerBookable: true,
    applicableRoomBlockCodes: ['kok'],
  },
  {
    code: 'baddning_lakan',
    name: 'Byte av sängkläder',
    description: 'Avtagning av gamla och påbäddning av rena sängkläder per säng',
    prerequisites: 'Rena sängkläder ska ligga framme på respektive säng',
    estimatedMinutes: 15,
    pricingMode: 'per_unit',
    defaultPriceOre: 16_000,
    unitLabel: 'säng',
    isRutEligible: true,
    customerBookable: true,
    applicableRoomBlockCodes: ['sovrum'],
  },
  {
    code: 'strykning',
    name: 'Strykning (30 min)',
    description: 'Strykning av kläder och textilier',
    prerequisites: 'Strykjärn och strykbräda tillhandahålls av kunden',
    estimatedMinutes: 30,
    pricingMode: 'per_unit',
    defaultPriceOre: 34_000,
    unitLabel: '30 min',
    isRutEligible: true,
    customerBookable: true,
  },
  {
    code: 'fonsterputs_4sidig',
    name: 'Fönsterputs (4-sidig standard)',
    description: 'Putsning av kopplade fönster på alla fyra sidor (per fönsterenhet)',
    prerequisites: 'Plocka undan från fönsterbrädor och lägg fram fönsternycklar',
    estimatedMinutes: 12,
    pricingMode: 'per_unit',
    defaultPriceOre: 24_000,
    unitLabel: 'fönster',
    isRutEligible: true,
    customerBookable: true,
  },
];
