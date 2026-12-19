import type { CalendarUnit, FrequencyType } from '@checklist/shared';

export interface SeedTemplateDirectItemDef {
  itemKey: string;
  sectionName: string;
  sourceText: string;
  instructions?: string;
  prerequisites?: string;
  frequencyType: FrequencyType;
  cadenceInterval?: number;
  calendarUnit?: CalendarUnit;
  estimatedMinutes: number;
  sortOrder: number;
}

export interface SeedTemplateDef {
  name: string;
  description: string;
  jobTypeCode: string;
  isDefaultForJobType: boolean;
  parentTemplateName?: string;
  blockCodes: Array<{ code: string; defaultQuantity: number; sortOrder: number }>;
  directItems: SeedTemplateDirectItemDef[];
}

export const SWEDISH_TEMPLATES: SeedTemplateDef[] = [
  {
    name: 'Hemstädning Standard',
    description: 'Standardiserad checklista för löpande hemstädning med rumsspecifika block och intervaller',
    jobTypeCode: 'hemstadning',
    isDefaultForJobType: true,
    blockCodes: [
      { code: 'alla_rum', defaultQuantity: 1, sortOrder: 10 },
      { code: 'kok', defaultQuantity: 1, sortOrder: 20 },
      { code: 'badrum', defaultQuantity: 1, sortOrder: 30 },
      { code: 'hall', defaultQuantity: 1, sortOrder: 40 },
      { code: 'sovrum', defaultQuantity: 1, sortOrder: 50 },
      { code: 'vardagsrum', defaultQuantity: 1, sortOrder: 60 },
    ],
    directItems: [],
  },
  {
    name: 'Storstädning Standard',
    description: 'Bygger på Hemstädning Standard och lägger till djuprengöring av lister, ugn, kakelfogar och tvättstuga',
    jobTypeCode: 'storstadning',
    isDefaultForJobType: true,
    parentTemplateName: 'Hemstädning Standard',
    blockCodes: [{ code: 'tvattstuga', defaultQuantity: 1, sortOrder: 70 }],
    directItems: [
      {
        itemKey: 'stor_hoghojd_damning',
        sectionName: 'Alla rum (Djuprengöring)',
        sourceText: 'Dammtorkning ovanpå garderober, skåp och ventiler',
        frequencyType: 'every_visit',
        estimatedMinutes: 30,
        sortOrder: 500,
      },
      {
        itemKey: 'stor_ugn_invandigt',
        sectionName: 'Kök (Djuprengöring)',
        sourceText: 'Rengöring av ugn och ugnsplåtar invändigt samt skåpfronter',
        frequencyType: 'every_visit',
        estimatedMinutes: 45,
        sortOrder: 510,
      },
      {
        itemKey: 'stor_badrum_avkalkning',
        sectionName: 'Badrum (Djuprengöring)',
        sourceText: 'Avkalkning av kakelväggar, fogar, duschglas och rengöring av badrumsskåp invändigt',
        frequencyType: 'every_visit',
        estimatedMinutes: 30,
        sortOrder: 520,
      },
    ],
  },
  {
    name: 'Visningsstädning Standard',
    description: 'Bygger på Hemstädning Standard med extra detaljfinish inför fotografering och visning',
    jobTypeCode: 'visningsstadning',
    isDefaultForJobType: true,
    parentTemplateName: 'Hemstädning Standard',
    blockCodes: [],
    directItems: [
      {
        itemKey: 'visning_glas_detaljer',
        sectionName: 'Visningsfinish',
        sourceText: 'Extra putsning av glaspartier, speglar, strömbrytare och dörrhandtag',
        frequencyType: 'every_visit',
        estimatedMinutes: 25,
        sortOrder: 500,
      },
    ],
  },
  {
    name: 'Flyttstädning (Mäklarsamfundet)',
    description: 'Komplett besiktningsklar flyttstädning för tom bostad enligt Mäklarsamfundets riktlinjer',
    jobTypeCode: 'flyttstadning',
    isDefaultForJobType: true,
    blockCodes: [],
    directItems: [
      { itemKey: 'flytt_fonster_alla', sectionName: 'Fönster & Alla rum', sourceText: 'Fönsterputsning in-, utsida och mellan glas samt karmar och bågar', frequencyType: 'every_visit', estimatedMinutes: 90, sortOrder: 10 },
      { itemKey: 'flytt_element_lister', sectionName: 'Fönster & Alla rum', sourceText: 'Rengöring av element (inkl. bakom), lister, dörrar, eluttag och elskåp', frequencyType: 'every_visit', estimatedMinutes: 45, sortOrder: 20 },
      { itemKey: 'flytt_garderober', sectionName: 'Fönster & Alla rum', sourceText: 'Rengöring av garderober, hyllplan och ovansidor in- och utvändigt', frequencyType: 'every_visit', estimatedMinutes: 30, sortOrder: 30 },
      { itemKey: 'flytt_spis_ugn', sectionName: 'Kök', sourceText: 'Rengöring av spis/ugn in- och utvändigt samt bakom (om framdragen)', prerequisites: 'Kund drar fram tunga vitvaror om städning bakom önskas', frequencyType: 'every_visit', estimatedMinutes: 60, sortOrder: 40 },
      { itemKey: 'flytt_kyl_frys', sectionName: 'Kök', sourceText: 'Rengöring av kyl och frys in- och utvändigt samt köksfläkt och filter', prerequisites: 'Kyl och frys ska vara tömda och avfrostade', frequencyType: 'every_visit', estimatedMinutes: 60, sortOrder: 50 },
      { itemKey: 'flytt_koksskap', sectionName: 'Kök', sourceText: 'Rengöring av samtliga köksskåp och lådor in- och utvändigt samt diskmaskin', frequencyType: 'every_visit', estimatedMinutes: 45, sortOrder: 60 },
      { itemKey: 'flytt_badrum', sectionName: 'Badrum & Tvättstuga', sourceText: 'Avkalkning av kakel, rengöring av WC, badkar/dusch, vitvaror och rensning av golvbrunn', frequencyType: 'every_visit', estimatedMinutes: 60, sortOrder: 70 },
    ],
  },
  {
    name: 'Kontorsstädning Standard',
    description: 'Strukturerad kontorsstädning med zonblock för arbetsplatser, pentry och WC',
    jobTypeCode: 'kontorsstadning',
    isDefaultForJobType: true,
    blockCodes: [
      { code: 'kontor_arbetsplatser', defaultQuantity: 1, sortOrder: 10 },
      { code: 'pentry', defaultQuantity: 1, sortOrder: 20 },
      { code: 'kontor_wc', defaultQuantity: 1, sortOrder: 30 },
    ],
    directItems: [],
  },
  {
    name: 'Trappstädning BRF',
    description: 'Standardchecklista för trapphus, entré och hiss',
    jobTypeCode: 'trappstadning',
    isDefaultForJobType: true,
    blockCodes: [
      { code: 'entre', defaultQuantity: 1, sortOrder: 10 },
      { code: 'trapphus', defaultQuantity: 1, sortOrder: 20 },
      { code: 'hiss', defaultQuantity: 1, sortOrder: 30 },
    ],
    directItems: [],
  },
];
