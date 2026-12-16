import type { CalendarUnit, FrequencyType, RoomCategory } from '@checklist/shared';

export interface SeedRoomBlockItemDef {
  itemKey: string;
  sourceText: string;
  instructions?: string;
  prerequisites?: string;
  frequencyType: FrequencyType;
  cadenceInterval?: number;
  cadenceOffset?: number;
  calendarUnit?: CalendarUnit;
  estimatedMinutes: number;
  sortOrder: number;
}

export interface SeedRoomBlockDef {
  code: string;
  name: string;
  category: RoomCategory;
  instructions?: string;
  prerequisites?: string;
  baseMinutes: number;
  sortOrder: number;
  items: SeedRoomBlockItemDef[];
}

export const SWEDISH_ROOM_BLOCKS: SeedRoomBlockDef[] = [
  {
    code: 'alla_rum',
    name: 'Alla rum (Generellt)',
    category: 'residential',
    instructions: 'Arbeta uppifrån och ned; stäng av dammsugare vid ömtåliga trösklar.',
    baseMinutes: 5,
    sortOrder: 10,
    items: [
      { itemKey: 'dammsug_golv', sourceText: 'Dammsugning av golv och mattor', frequencyType: 'every_visit', estimatedMinutes: 15, sortOrder: 10 },
      { itemKey: 'mopp_golv', sourceText: 'Fuktmoppning av alla golv', instructions: 'Anpassa fuktmängd efter trä/sten/laminat', frequencyType: 'every_visit', estimatedMinutes: 15, sortOrder: 20 },
      { itemKey: 'dammtorka_fria_ytor', sourceText: 'Dammtorkning av fria ytor och fönsterbrädor', instructions: 'Endast fria ytor; lyft ej ömtåliga prydnadsföremål', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 30 },
      { itemKey: 'putsa_speglar', sourceText: 'Putsning av speglar', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 40 },
      { itemKey: 'tom_papperskorgar', sourceText: 'Tömning av papperskorgar', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 50 },
      { itemKey: 'torka_lister_karmar', sourceText: 'Avtorkning av golvlister, dörrar och dörrkarmar', frequencyType: 'every_n_visits', cadenceInterval: 2, cadenceOffset: 1, estimatedMinutes: 10, sortOrder: 60 },
      { itemKey: 'element_flackar', sourceText: 'Avdamning av element och fläckborttagning på väggar', frequencyType: 'as_needed', estimatedMinutes: 10, sortOrder: 70 },
    ],
  },
  {
    code: 'kok',
    name: 'Kök',
    category: 'residential',
    baseMinutes: 5,
    sortOrder: 20,
    items: [
      { itemKey: 'diskbank_ho', sourceText: 'Rengöring av köksbänk, diskho och blandare', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'spis_stankskydd', sourceText: 'Rengöring av spishäll och stänkskydd/kakel', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 20 },
      { itemKey: 'mikro_in_ut', sourceText: 'Rengöring av mikrovågsugn in- och utvändigt', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 30 },
      { itemKey: 'luckor_vitvaror_ut', sourceText: 'Avtorkning av köksluckor, fläkt och vitvaror utvändigt', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 40 },
      { itemKey: 'sopskap', sourceText: 'Rengöring av sopskåp in- och utvändigt samt tömning av hushållssopor', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 50 },
      { itemKey: 'flaktfilter', sourceText: 'Avfettning och diskning av köksfläktens fettfilter', frequencyType: 'calendar', calendarUnit: 'quarterly', estimatedMinutes: 15, sortOrder: 60 },
    ],
  },
  {
    code: 'badrum_wc',
    name: 'Badrum & WC',
    category: 'residential',
    instructions: 'Använd separata sanitetsdukar (röd) för toalettstol.',
    baseMinutes: 5,
    sortOrder: 30,
    items: [
      { itemKey: 'wc_stol', sourceText: 'Rengöring av toalettstol in- och utvändigt', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'handfat_blandare', sourceText: 'Rengöring av handfat, blandare och spegel', frequencyType: 'every_visit', estimatedMinutes: 8, sortOrder: 20 },
      { itemKey: 'dusch_badkar', sourceText: 'Rengöring av duschväggar, duschkabin eller badkar', frequencyType: 'every_visit', estimatedMinutes: 12, sortOrder: 30 },
      { itemKey: 'badrumsskap_vitvaror', sourceText: 'Avtorkning av badrumsskåp och tvättmaskin/torktumlare utvändigt', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 40 },
      { itemKey: 'golvbrunn_rensning', sourceText: 'Rensning av golvbrunn (lyft ur sil)', frequencyType: 'calendar', calendarUnit: 'monthly', estimatedMinutes: 10, sortOrder: 50 },
    ],
  },
  {
    code: 'hall',
    name: 'Hall',
    category: 'residential',
    baseMinutes: 0,
    sortOrder: 40,
    items: [
      { itemKey: 'hall_golv', sourceText: 'Dammsugning och noggrann våttorkning av hallgolv (grus/smuts)', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'hatthylla_skohylla', sourceText: 'Avtorkning av hatthylla, skohylla och dörrhandtag', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 20 },
    ],
  },
  {
    code: 'sovrum',
    name: 'Sovrum',
    category: 'residential',
    baseMinutes: 0,
    sortOrder: 50,
    items: [
      { itemKey: 'baddning_sang', sourceText: 'Bäddning av säng (om överenskommet)', prerequisites: 'Lägg fram rena lakan vid önskat byte', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 10 },
      { itemKey: 'nattduksbord_golv', sourceText: 'Dammtorkning av nattduksbord/byråer samt dammsugning under säng (fri höjd)', frequencyType: 'every_visit', estimatedMinutes: 12, sortOrder: 20 },
    ],
  },
  {
    code: 'vardagsrum',
    name: 'Vardagsrum',
    category: 'residential',
    baseMinutes: 0,
    sortOrder: 60,
    items: [
      { itemKey: 'soffor_dammsug', sourceText: 'Dammsugning av stoppade möbler (soffor och fåtöljer)', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'tvbank_bord', sourceText: 'Dammtorkning av soffbord, hyllor och TV-bänk', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 20 },
    ],
  },
  {
    code: 'tvattstuga',
    name: 'Tvättstuga / Grovkök',
    category: 'residential',
    baseMinutes: 0,
    sortOrder: 70,
    items: [
      { itemKey: 'tvatt_maskiner', sourceText: 'Avtorkning av tvättmaskin och torktumlare utvändigt samt arbetsbänk/ho', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'tvatt_ludd_fack', sourceText: 'Rengöring av tvättmedelsfack, luddfilter och golvbrunn', frequencyType: 'as_needed', estimatedMinutes: 10, sortOrder: 20 },
    ],
  },
  {
    code: 'kontor_arbetsplatser',
    name: 'Kontor — Arbetsplatser & Mötesrum',
    category: 'commercial',
    baseMinutes: 5,
    sortOrder: 80,
    items: [
      { itemKey: 'kontor_skrivbord', sourceText: 'Avtorkning av fria skrivbords- och konferensbordsytor', instructions: 'Rör ej tangentbord, skärmar eller arbetsmaterial', frequencyType: 'every_visit', estimatedMinutes: 20, sortOrder: 10 },
      { itemKey: 'kontor_glas_handtag', sourceText: 'Fläckborttagning på glasdörrar, handtag och strömbrytare', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 20 },
      { itemKey: 'kontor_golv', sourceText: 'Dammsugning och moppning av kontorsgolv samt tömning av papperskorgar', frequencyType: 'every_visit', estimatedMinutes: 25, sortOrder: 30 },
    ],
  },
  {
    code: 'kontor_pentry_wc',
    name: 'Kontor — Pentry & Hygienutrymmen',
    category: 'commercial',
    baseMinutes: 5,
    sortOrder: 90,
    items: [
      { itemKey: 'pentry_rengoring', sourceText: 'Rengöring av pentrybänkar, diskho, kaffemaskin/mikro utvändigt och källsortering', frequencyType: 'every_visit', estimatedMinutes: 15, sortOrder: 10 },
      { itemKey: 'kontor_wc_desinf', sourceText: 'Rengöring & desinfektion av WC, handfat, speglar och påfyllning av förbrukningsmaterial', frequencyType: 'every_visit', estimatedMinutes: 20, sortOrder: 20 },
    ],
  },
  {
    code: 'trapp_trapphus',
    name: 'Trapphus, Entré & Hiss',
    category: 'property',
    baseMinutes: 5,
    sortOrder: 100,
    items: [
      { itemKey: 'trapp_entre', sourceText: 'Sopning & våttorkning av entré, glaspartier och porttelefon', frequencyType: 'every_visit', estimatedMinutes: 15, sortOrder: 10 },
      { itemKey: 'trapp_steg_hiss', sourceText: 'Sopning & moppning av trappsteg, vilplan samt rengöring av hiss', frequencyType: 'every_visit', estimatedMinutes: 25, sortOrder: 20 },
    ],
  },
];
