import type { TranslationContextType } from './schema/system.js';

export interface SeedTranslationEntry {
  contextType: TranslationContextType;
  sv: string;
  en: string;
  es: string;
}

/**
 * Curated US English (`en`) and Latin American Spanish (`es`) translations
 * for Swedish standard catalog room block items, instructions, and prerequisites.
 * Seeded idempotently into `translation_cache` with `source = 'manual'`.
 */
export const SWEDISH_CATALOG_ITEM_TRANSLATIONS: SeedTranslationEntry[] = [
  // Room block items: Alla rum
  {
    contextType: 'checklist_item',
    sv: 'Dammsugning av golv och mattor',
    en: 'Vacuum floors and rugs',
    es: 'Aspirar pisos y alfombras',
  },
  {
    contextType: 'checklist_item',
    sv: 'Fuktmoppning av alla golv',
    en: 'Damp mop all floors',
    es: 'Trapear húmedo todos los pisos',
  },
  {
    contextType: 'checklist_item',
    sv: 'Dammtorkning av fria ytor och fönsterbrädor',
    en: 'Dust clear surfaces and windowsills',
    es: 'Limpiar el polvo de superficies despejadas y repisas de ventana',
  },
  {
    contextType: 'checklist_item',
    sv: 'Putsning av speglar',
    en: 'Clean and polish mirrors',
    es: 'Limpiar y pulir espejos',
  },
  {
    contextType: 'checklist_item',
    sv: 'Tömning av papperskorgar',
    en: 'Empty wastebaskets',
    es: 'Vaciar papeleras',
  },
  {
    contextType: 'checklist_item',
    sv: 'Avtorkning av golvlister, dörrar och dörrkarmar',
    en: 'Wipe baseboards, doors, and door frames',
    es: 'Limpiar zócalos, puertas y marcos de puertas',
  },
  {
    contextType: 'checklist_item',
    sv: 'Avdamning av element och fläckborttagning på väggar',
    en: 'Dust radiators and spot-clean walls',
    es: 'Quitar el polvo de radiadores y limpiar manchas en paredes',
  },
  // Room block items: Kök
  {
    contextType: 'checklist_item',
    sv: 'Rengöring av köksbänk, diskho och blandare',
    en: 'Clean kitchen countertops, sink, and faucet',
    es: 'Limpiar encimeras, fregadero y grifo de la cocina',
  },
  {
    contextType: 'checklist_item',
    sv: 'Rengöring av spishäll och stänkskydd/kakel',
    en: 'Clean stovetop and backsplash/tile',
    es: 'Limpiar estufa y salpicadero/azulejos',
  },
  {
    contextType: 'checklist_item',
    sv: 'Rengöring av mikrovågsugn in- och utvändigt',
    en: 'Clean microwave inside and out',
    es: 'Limpiar microondas por dentro y por fuera',
  },
  {
    contextType: 'checklist_item',
    sv: 'Avtorkning av köksluckor, fläkt och vitvaror utvändigt',
    en: 'Wipe cabinet fronts, range hood, and appliance exteriors',
    es: 'Limpiar frentes de alacenas, campana y exterior de electrodomésticos',
  },
  {
    contextType: 'checklist_item',
    sv: 'Rengöring av sopskåp in- och utvändigt samt tömning av hushållssopor',
    en: 'Clean trash cabinet inside and out and empty household trash',
    es: 'Limpiar gabinete de basura por dentro y fuera y sacar la basura',
  },
  {
    contextType: 'checklist_item',
    sv: 'Avfettning och diskning av köksfläktens fettfilter',
    en: 'Degrease and wash range hood grease filter',
    es: 'Desengrasar y lavar el filtro de grasa de la campana',
  },
  // Room block items: Badrum & WC
  {
    contextType: 'checklist_item',
    sv: 'Rengöring av toalettstol in- och utvändigt',
    en: 'Clean toilet inside and out',
    es: 'Limpiar inodoro por dentro y por fuera',
  },
  {
    contextType: 'checklist_item',
    sv: 'Rengöring av handfat, blandare och spegel',
    en: 'Clean bathroom sink, faucet, and mirror',
    es: 'Limpiar lavamanos, grifo y espejo',
  },
  {
    contextType: 'checklist_item',
    sv: 'Rengöring av duschväggar, duschkabin eller badkar',
    en: 'Clean shower glass, enclosure, or bathtub',
    es: 'Limpiar mamparas, regadera o bañera',
  },
  {
    contextType: 'checklist_item',
    sv: 'Avtorkning av badrumsskåp och tvättmaskin/torktumlare utvändigt',
    en: 'Wipe bathroom cabinets and washer/dryer exteriors',
    es: 'Limpiar gabinetes de baño y exterior de lavadora/secadora',
  },
  {
    contextType: 'checklist_item',
    sv: 'Rensning av golvbrunn (lyft ur sil)',
    en: 'Clear floor drain (remove and rinse strainer)',
    es: 'Limpiar coladera de piso (retirar y enjuagar rejilla)',
  },
  // Hall, Sovrum, Vardagsrum, Tvättstuga
  {
    contextType: 'checklist_item',
    sv: 'Dammsugning och noggrann våttorkning av hallgolv (grus/smuts)',
    en: 'Vacuum and thoroughly damp-mop entryway floor (grit/dirt)',
    es: 'Aspirar y trapear bien el piso de la entrada (tierra/grava)',
  },
  {
    contextType: 'checklist_item',
    sv: 'Avtorkning av hatthylla, skohylla och dörrhandtag',
    en: 'Wipe coat rack, shoe shelf, and door handles',
    es: 'Limpiar perchero, zapatera y manijas de puertas',
  },
  {
    contextType: 'checklist_item',
    sv: 'Bäddning av säng (om överenskommet)',
    en: 'Make bed (if agreed)',
    es: 'Tender la cama (si está acordado)',
  },
  {
    contextType: 'checklist_item',
    sv: 'Dammtorkning av nattduksbord/byråer samt dammsugning under säng (fri höjd)',
    en: 'Dust nightstands/dressers and vacuum under bed (accessible clearance)',
    es: 'Limpiar mesas de noche/cómodas y aspirar debajo de la cama (espacio libre)',
  },
  {
    contextType: 'checklist_item',
    sv: 'Dammsugning av stoppade möbler (soffor och fåtöljer)',
    en: 'Vacuum upholstered furniture (sofas and armchairs)',
    es: 'Aspirar muebles tapizados (sofás y sillones)',
  },
  {
    contextType: 'checklist_item',
    sv: 'Dammtorkning av soffbord, hyllor och TV-bänk',
    en: 'Dust coffee table, shelves, and TV stand',
    es: 'Limpiar mesa de centro, repisas y mueble de TV',
  },
  {
    contextType: 'checklist_item',
    sv: 'Avtorkning av tvättmaskin och torktumlare utvändigt samt arbetsbänk/ho',
    en: 'Wipe washer and dryer exteriors plus utility counter/sink',
    es: 'Limpiar exterior de lavadora/secadora y mostrador/fregadero de lavado',
  },
  {
    contextType: 'checklist_item',
    sv: 'Rengöring av tvättmedelsfack, luddfilter och golvbrunn',
    en: 'Clean detergent drawer, lint trap, and floor drain',
    es: 'Limpiar cajón de detergente, filtro de pelusa y coladera',
  },
  // Commercial / Property
  {
    contextType: 'checklist_item',
    sv: 'Avtorkning av fria skrivbords- och konferensbordsytor',
    en: 'Wipe clear desk and conference table surfaces',
    es: 'Limpiar superficies despejadas de escritorios y mesas de juntas',
  },
  {
    contextType: 'checklist_item',
    sv: 'Fläckborttagning på glasdörrar, handtag och strömbrytare',
    en: 'Spot-clean glass doors, handles, and light switches',
    es: 'Limpiar manchas en puertas de vidrio, manijas e interruptores',
  },
  {
    contextType: 'checklist_item',
    sv: 'Dammsugning och moppning av kontorsgolv samt tömning av papperskorgar',
    en: 'Vacuum and mop office floors and empty wastebaskets',
    es: 'Aspirar y trapear pisos de oficina y vaciar papeleras',
  },
  {
    contextType: 'checklist_item',
    sv: 'Rengöring av pentrybänkar, diskho, kaffemaskin/mikro utvändigt och källsortering',
    en: 'Clean kitchenette counters, sink, coffee machine/microwave exteriors, and recycling',
    es: 'Limpiar encimeras de cocineta, fregadero, exterior de cafetera/microondas y reciclaje',
  },
  {
    contextType: 'checklist_item',
    sv: 'Rengöring & desinfektion av WC, handfat, speglar och påfyllning av förbrukningsmaterial',
    en: 'Clean & disinfect restrooms, sinks, mirrors, and restock supplies',
    es: 'Limpiar y desinfectar baños, lavamanos, espejos y reponer insumos',
  },
  {
    contextType: 'checklist_item',
    sv: 'Sopning & våttorkning av entré, glaspartier och porttelefon',
    en: 'Sweep & damp-mop entrance, glass panels, and intercom',
    es: 'Barrer y trapear entrada, vidrios e intercomunicador',
  },
  {
    contextType: 'checklist_item',
    sv: 'Sopning & moppning av trappsteg, vilplan samt rengöring av hiss',
    en: 'Sweep & mop stairs, landings, and clean elevator',
    es: 'Barrer y trapear escaleras, descansos y limpiar elevador',
  },
];
