import type { CalendarUnit, FrequencyType, RoomCategory } from '@checklist/shared';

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
  category: RoomCategory;
  jobTypeCode?: string;
  isDefaultForJobType: boolean;
  parentTemplateName?: string;
  blockCodes: Array<{ code: string; defaultQuantity: number; sortOrder: number }>;
  directItems: SeedTemplateDirectItemDef[];
}

export const SWEDISH_TEMPLATES: SeedTemplateDef[] = [
  // Residential (5 XROK layouts — dwelling form lives on sites.dwelling_type)
  {
    name: '1 ROK',
    description: 'Bostad med 1 rum och kök (studio/etta)',
    category: 'residential',
    jobTypeCode: 'hemstadning',
    isDefaultForJobType: false,
    blockCodes: [
      { code: 'alla_rum', defaultQuantity: 1, sortOrder: 10 },
      { code: 'kok', defaultQuantity: 1, sortOrder: 20 },
      { code: 'badrum', defaultQuantity: 1, sortOrder: 30 },
      { code: 'hall', defaultQuantity: 1, sortOrder: 40 },
      { code: 'vardagsrum', defaultQuantity: 1, sortOrder: 50 },
    ],
    directItems: [],
  },
  {
    name: '2 ROK',
    description: 'Bostad med 2 rum och kök (1 sovrum)',
    category: 'residential',
    jobTypeCode: 'hemstadning',
    isDefaultForJobType: true,
    blockCodes: [
      { code: 'alla_rum', defaultQuantity: 1, sortOrder: 10 },
      { code: 'kok', defaultQuantity: 1, sortOrder: 20 },
      { code: 'badrum', defaultQuantity: 1, sortOrder: 30 },
      { code: 'hall', defaultQuantity: 1, sortOrder: 40 },
      { code: 'vardagsrum', defaultQuantity: 1, sortOrder: 50 },
      { code: 'sovrum', defaultQuantity: 1, sortOrder: 60 },
    ],
    directItems: [],
  },
  {
    name: '3 ROK',
    description: 'Bostad med 3 rum och kök (2 sovrum och gäst-WC)',
    category: 'residential',
    jobTypeCode: 'hemstadning',
    isDefaultForJobType: false,
    blockCodes: [
      { code: 'alla_rum', defaultQuantity: 1, sortOrder: 10 },
      { code: 'kok', defaultQuantity: 1, sortOrder: 20 },
      { code: 'badrum', defaultQuantity: 1, sortOrder: 30 },
      { code: 'wc', defaultQuantity: 1, sortOrder: 40 },
      { code: 'hall', defaultQuantity: 1, sortOrder: 50 },
      { code: 'vardagsrum', defaultQuantity: 1, sortOrder: 60 },
      { code: 'sovrum', defaultQuantity: 2, sortOrder: 70 },
    ],
    directItems: [],
  },
  {
    name: '4 ROK',
    description: 'Bostad med 4 rum och kök (3 sovrum, gäst-WC och klädkammare)',
    category: 'residential',
    jobTypeCode: 'hemstadning',
    isDefaultForJobType: false,
    blockCodes: [
      { code: 'alla_rum', defaultQuantity: 1, sortOrder: 10 },
      { code: 'kok', defaultQuantity: 1, sortOrder: 20 },
      { code: 'badrum', defaultQuantity: 1, sortOrder: 30 },
      { code: 'wc', defaultQuantity: 1, sortOrder: 40 },
      { code: 'hall', defaultQuantity: 1, sortOrder: 50 },
      { code: 'vardagsrum', defaultQuantity: 1, sortOrder: 60 },
      { code: 'sovrum', defaultQuantity: 3, sortOrder: 70 },
      { code: 'kladkammare', defaultQuantity: 1, sortOrder: 80 },
    ],
    directItems: [],
  },
  {
    name: '5+ ROK',
    description: 'Större bostad med 5 eller fler rum och kök',
    category: 'residential',
    jobTypeCode: 'hemstadning',
    isDefaultForJobType: false,
    blockCodes: [
      { code: 'alla_rum', defaultQuantity: 1, sortOrder: 10 },
      { code: 'kok', defaultQuantity: 1, sortOrder: 20 },
      { code: 'badrum', defaultQuantity: 2, sortOrder: 30 },
      { code: 'wc', defaultQuantity: 1, sortOrder: 40 },
      { code: 'hall', defaultQuantity: 1, sortOrder: 50 },
      { code: 'vardagsrum', defaultQuantity: 1, sortOrder: 60 },
      { code: 'sovrum', defaultQuantity: 4, sortOrder: 70 },
      { code: 'kladkammare', defaultQuantity: 1, sortOrder: 80 },
    ],
    directItems: [],
  },

  // Commercial — Offices (4)
  {
    name: 'Litet kontor',
    description: 'Mindre kontorslokal med arbetsplatser, pentry, WC och kapprum',
    category: 'commercial',
    jobTypeCode: 'kontorsstadning',
    isDefaultForJobType: true,
    blockCodes: [
      { code: 'kontor_arbetsplatser', defaultQuantity: 1, sortOrder: 10 },
      { code: 'pentry', defaultQuantity: 1, sortOrder: 20 },
      { code: 'kontor_wc', defaultQuantity: 1, sortOrder: 30 },
      { code: 'korridor_kapprum', defaultQuantity: 1, sortOrder: 40 },
    ],
    directItems: [],
  },
  {
    name: 'Mellanstort kontor',
    description: 'Medelstort kontor med reception, mötesrum, pentry och flera WC',
    category: 'commercial',
    jobTypeCode: 'kontorsstadning',
    isDefaultForJobType: false,
    blockCodes: [
      { code: 'reception', defaultQuantity: 1, sortOrder: 10 },
      { code: 'kontor_arbetsplatser', defaultQuantity: 1, sortOrder: 20 },
      { code: 'motesrum', defaultQuantity: 2, sortOrder: 30 },
      { code: 'pentry', defaultQuantity: 1, sortOrder: 40 },
      { code: 'kontor_wc', defaultQuantity: 2, sortOrder: 50 },
      { code: 'korridor_kapprum', defaultQuantity: 1, sortOrder: 60 },
    ],
    directItems: [],
  },
  {
    name: 'Stort kontor',
    description: 'Större kontorsplan med flera arbetszoner, mötesrum, pentryn och WC',
    category: 'commercial',
    jobTypeCode: 'kontorsstadning',
    isDefaultForJobType: false,
    blockCodes: [
      { code: 'reception', defaultQuantity: 1, sortOrder: 10 },
      { code: 'kontor_arbetsplatser', defaultQuantity: 2, sortOrder: 20 },
      { code: 'motesrum', defaultQuantity: 4, sortOrder: 30 },
      { code: 'pentry', defaultQuantity: 2, sortOrder: 40 },
      { code: 'kontor_wc', defaultQuantity: 4, sortOrder: 50 },
      { code: 'korridor_kapprum', defaultQuantity: 1, sortOrder: 60 },
    ],
    directItems: [],
  },
  {
    name: 'Butik / Praktik',
    description: 'Butik, salong eller mottagning med reception, behandlings-/mötesrum, pentry och WC',
    category: 'commercial',
    jobTypeCode: 'kontorsstadning',
    isDefaultForJobType: false,
    blockCodes: [
      { code: 'reception', defaultQuantity: 1, sortOrder: 10 },
      { code: 'motesrum', defaultQuantity: 1, sortOrder: 20 },
      { code: 'pentry', defaultQuantity: 1, sortOrder: 30 },
      { code: 'kontor_wc', defaultQuantity: 1, sortOrder: 40 },
    ],
    directItems: [],
  },

  // Commercial — Properties (3)
  {
    name: 'Trapphus (Litet BRF)',
    description: 'Trapphus utan hiss med entré och vilplan',
    category: 'property',
    jobTypeCode: 'trappstadning',
    isDefaultForJobType: false,
    blockCodes: [
      { code: 'entre', defaultQuantity: 1, sortOrder: 10 },
      { code: 'trapphus', defaultQuantity: 1, sortOrder: 20 },
    ],
    directItems: [],
  },
  {
    name: 'Trapphus med hiss',
    description: 'Trapphus med entré, vilplan och hiss',
    category: 'property',
    jobTypeCode: 'trappstadning',
    isDefaultForJobType: true,
    blockCodes: [
      { code: 'entre', defaultQuantity: 1, sortOrder: 10 },
      { code: 'trapphus', defaultQuantity: 1, sortOrder: 20 },
      { code: 'hiss', defaultQuantity: 1, sortOrder: 30 },
    ],
    directItems: [],
  },
  {
    name: 'Fastighet (Fullservice)',
    description: 'Komplett fastighetsskötsel inklusive gemensam tvättstuga och miljörum',
    category: 'property',
    jobTypeCode: 'trappstadning',
    isDefaultForJobType: false,
    blockCodes: [
      { code: 'entre', defaultQuantity: 1, sortOrder: 10 },
      { code: 'trapphus', defaultQuantity: 1, sortOrder: 20 },
      { code: 'hiss', defaultQuantity: 1, sortOrder: 30 },
      { code: 'fastighet_tvattstuga', defaultQuantity: 1, sortOrder: 40 },
      { code: 'miljorum', defaultQuantity: 1, sortOrder: 50 },
    ],
    directItems: [],
  },
];
