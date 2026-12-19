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
  parentRoomBlockCode?: string;
  instructions?: string;
  prerequisites?: string;
  baseMinutes: number;
  sortOrder: number;
  items: SeedRoomBlockItemDef[];
}

export const SWEDISH_ROOM_BLOCKS: SeedRoomBlockDef[] = [
  // --- Residential (16) ---
  {
    code: 'alla_rum',
    name: 'Alla rum (Generellt)',
    category: 'residential',
    instructions: 'Arbeta uppifrån och ned; stäng av dammsugare vid ömtåliga trösklar.',
    baseMinutes: 5,
    sortOrder: 10,
    items: [
      { itemKey: 'dammtorka_fria_ytor', sourceText: 'Dammtorkning av fria ytor, hyllor och fönsterbrädor', instructions: 'Endast fria ytor; lyft ej ömtåliga prydnadsföremål', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'dammsug_golv', sourceText: 'Dammsugning av golv och mattor', frequencyType: 'every_visit', estimatedMinutes: 15, sortOrder: 20 },
      { itemKey: 'fuktmoppa_golv', sourceText: 'Fuktmoppning av hårda golv', instructions: 'Anpassa fuktmängd efter trä/sten/laminat', frequencyType: 'every_visit', estimatedMinutes: 15, sortOrder: 30 },
      { itemKey: 'speglar_puts', sourceText: 'Putsning av speglar', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 40 },
      { itemKey: 'papperskorgar_tom', sourceText: 'Tömning av papperskorgar', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 50 },
      { itemKey: 'dorrar_handtag_brytare', sourceText: 'Avtorkning av dörrar, dörrkarmar, handtag och strömbrytare', frequencyType: 'every_n_visits', cadenceInterval: 2, cadenceOffset: 0, estimatedMinutes: 10, sortOrder: 60 },
      { itemKey: 'golvlister_element', sourceText: 'Avtorkning av golvlister och dammsugning av element', frequencyType: 'every_n_visits', cadenceInterval: 2, cadenceOffset: 1, estimatedMinutes: 12, sortOrder: 70 },
    ],
  },
  {
    code: 'kok',
    name: 'Kök',
    category: 'residential',
    baseMinutes: 5,
    sortOrder: 20,
    items: [
      { itemKey: 'kok_bank_diskho', sourceText: 'Rengöring av arbetsbänk, diskho och blandare', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'kok_spishall_kakel', sourceText: 'Rengöring av spishäll, stänkskydd och kakel', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 20 },
      { itemKey: 'kok_mikro_utv_inv', sourceText: 'Rengöring av mikrovågsugn invändigt och utvändigt', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 30 },
      { itemKey: 'kok_luckor_vitvaror', sourceText: 'Avtorkning av köksluckor, fläkt och vitvaror utvändigt', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 40 },
      { itemKey: 'kok_sopskap', sourceText: 'Rengöring av sopskåp invändigt/utvändigt och tömning av hushållssopor', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 50 },
      { itemKey: 'kok_flakt_fettfilter', sourceText: 'Rengöring av köksfläktens fettfilter (avfettning/disk)', frequencyType: 'calendar', calendarUnit: 'quarterly', estimatedMinutes: 15, sortOrder: 60 },
    ],
  },
  {
    code: 'matplats',
    name: 'Matplats',
    category: 'residential',
    parentRoomBlockCode: 'vardagsrum',
    baseMinutes: 0,
    sortOrder: 25,
    items: [],
  },
  {
    code: 'badrum',
    name: 'Badrum',
    category: 'residential',
    baseMinutes: 5,
    sortOrder: 30,
    items: [
      { itemKey: 'bad_toalett', sourceText: 'Rengöring av toalettstol invändigt och utvändigt', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'bad_handfat_blandare', sourceText: 'Rengöring av handfat, blandare och badrumsskåp utvändigt', frequencyType: 'every_visit', estimatedMinutes: 8, sortOrder: 20 },
      { itemKey: 'bad_dusch_badkar', sourceText: 'Rengöring av duschväggar, duschkabin eller badkar', frequencyType: 'every_visit', estimatedMinutes: 12, sortOrder: 30 },
      { itemKey: 'bad_spegel', sourceText: 'Putsning av badrumsspegel', frequencyType: 'every_visit', estimatedMinutes: 3, sortOrder: 40 },
      { itemKey: 'bad_golvbrunn', sourceText: 'Rengöring av golvbrunn (lyft ur sil)', frequencyType: 'as_needed', estimatedMinutes: 10, sortOrder: 50 },
    ],
  },
  {
    code: 'wc',
    name: 'WC / Gästtoalett',
    category: 'residential',
    baseMinutes: 3,
    sortOrder: 35,
    items: [
      { itemKey: 'wc_toalett', sourceText: 'Rengöring av toalettstol invändigt och utvändigt', frequencyType: 'every_visit', estimatedMinutes: 6, sortOrder: 10 },
      { itemKey: 'wc_handfat_spegel', sourceText: 'Rengöring av handfat, blandare och spegel', frequencyType: 'every_visit', estimatedMinutes: 5, sortOrder: 20 },
    ],
  },
  {
    code: 'tvattstuga',
    name: 'Tvättstuga',
    category: 'residential',
    baseMinutes: 3,
    sortOrder: 40,
    items: [
      { itemKey: 'tvatt_maskiner', sourceText: 'Avtorkning av tvättmaskin och torktumlare utvändigt samt arbetsbänk/ho', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'tvatt_ludd_fack', sourceText: 'Rengöring av tvättmedelsfack, luddfilter och golvbrunn', frequencyType: 'as_needed', estimatedMinutes: 10, sortOrder: 20 },
    ],
  },
  {
    code: 'hall',
    name: 'Hall',
    category: 'residential',
    baseMinutes: 0,
    sortOrder: 50,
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
    sortOrder: 60,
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
    sortOrder: 70,
    items: [
      { itemKey: 'soffor_dammsug', sourceText: 'Dammsugning av stoppade möbler (soffor och fåtöljer)', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 10 },
      { itemKey: 'tvbank_bord', sourceText: 'Dammtorkning av soffbord, hyllor och TV-bänk', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 20 },
    ],
  },
  { code: 'gastrum', name: 'Gästrum', category: 'residential', parentRoomBlockCode: 'sovrum', baseMinutes: 0, sortOrder: 72, items: [] },
  { code: 'hobbyrum', name: 'Hobbyrum', category: 'residential', parentRoomBlockCode: 'sovrum', baseMinutes: 0, sortOrder: 74, items: [] },
  { code: 'hemmakontor', name: 'Hemmakontor', category: 'residential', parentRoomBlockCode: 'sovrum', baseMinutes: 0, sortOrder: 76, items: [] },
  { code: 'kladkammare', name: 'Klädkammare', category: 'residential', parentRoomBlockCode: 'sovrum', baseMinutes: 0, sortOrder: 78, items: [] },
  { code: 'forrad', name: 'Förråd', category: 'residential', baseMinutes: 0, sortOrder: 80, items: [] },
  { code: 'balkong', name: 'Balkong', category: 'residential', baseMinutes: 0, sortOrder: 85, items: [] },
  { code: 'inglasad_balkong', name: 'Inglasad balkong', category: 'residential', parentRoomBlockCode: 'balkong', baseMinutes: 0, sortOrder: 86, items: [] },

  // --- Commercial — Offices (6) ---
  {
    code: 'kontor_arbetsplatser',
    name: 'Arbetsplatser',
    category: 'commercial',
    baseMinutes: 5,
    sortOrder: 90,
    items: [
      { itemKey: 'kontor_skrivbord', sourceText: 'Avtorkning av fria skrivbords- och konferensbordsytor', instructions: 'Rör ej tangentbord, skärmar eller arbetsmaterial', frequencyType: 'every_visit', estimatedMinutes: 20, sortOrder: 10 },
      { itemKey: 'kontor_glas_handtag', sourceText: 'Fläckborttagning på glasdörrar, handtag och strömbrytare', frequencyType: 'every_visit', estimatedMinutes: 10, sortOrder: 20 },
      { itemKey: 'kontor_golv', sourceText: 'Dammsugning och moppning av kontorsgolv samt tömning av papperskorgar', frequencyType: 'every_visit', estimatedMinutes: 25, sortOrder: 30 },
    ],
  },
  { code: 'motesrum', name: 'Mötesrum', category: 'commercial', baseMinutes: 3, sortOrder: 92, items: [] },
  { code: 'reception', name: 'Reception', category: 'commercial', baseMinutes: 3, sortOrder: 94, items: [] },
  { code: 'pentry', name: 'Pentry / Fikarum', category: 'commercial', parentRoomBlockCode: 'kok', baseMinutes: 3, sortOrder: 96, items: [] },
  { code: 'kontor_wc', name: 'WC (Kontor)', category: 'commercial', parentRoomBlockCode: 'wc', baseMinutes: 3, sortOrder: 98, items: [] },
  { code: 'korridor_kapprum', name: 'Korridor & Kapprum', category: 'commercial', parentRoomBlockCode: 'hall', baseMinutes: 0, sortOrder: 99, items: [] },

  // --- Commercial — Properties / BRF (5) ---
  {
    code: 'entre',
    name: 'Entré',
    category: 'property',
    baseMinutes: 3,
    sortOrder: 100,
    items: [
      { itemKey: 'trapp_entre', sourceText: 'Sopning & våttorkning av entré, glaspartier och porttelefon', frequencyType: 'every_visit', estimatedMinutes: 15, sortOrder: 10 },
    ],
  },
  {
    code: 'trapphus',
    name: 'Trapphus & Vilplan',
    category: 'property',
    baseMinutes: 5,
    sortOrder: 102,
    items: [
      { itemKey: 'trapp_steg_hiss', sourceText: 'Sopning & moppning av trappsteg, vilplan samt rengöring av hiss', frequencyType: 'every_visit', estimatedMinutes: 25, sortOrder: 10 },
    ],
  },
  { code: 'hiss', name: 'Hiss', category: 'property', baseMinutes: 2, sortOrder: 104, items: [] },
  { code: 'fastighet_tvattstuga', name: 'Gemensam tvättstuga', category: 'property', parentRoomBlockCode: 'tvattstuga', baseMinutes: 5, sortOrder: 106, items: [] },
  { code: 'miljorum', name: 'Miljörum', category: 'property', baseMinutes: 5, sortOrder: 108, items: [] },
];
