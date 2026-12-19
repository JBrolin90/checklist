import { createHash } from 'node:crypto';
import type { ChecklistDb } from './client.js';
import { createTranslationRepo } from './repos/translation-repo.js';
import {
  SWEDISH_CATALOG_ITEM_TRANSLATIONS,
  type SeedTranslationEntry,
} from './swedish-catalog-translations-items.js';
import { SWEDISH_CATALOG_JOB_TYPE_TRANSLATIONS } from './swedish-catalog-job-type-translations.js';
import { SWEDISH_CATALOG_TEMPLATE_TRANSLATIONS } from './swedish-catalog-template-translations.js';

export type { SeedTranslationEntry } from './swedish-catalog-translations-items.js';

export const SEED_TRANSLATION_MODEL_NAME = 'seed-swedish-catalog-v1';

const SWEDISH_CATALOG_META_TRANSLATIONS: SeedTranslationEntry[] = [
  // Job types
  { contextType: 'job_type', sv: 'Hemstädning', en: 'Home Cleaning', es: 'Limpieza del hogar' },
  { contextType: 'job_type', sv: 'Storstädning', en: 'Deep Cleaning', es: 'Limpieza profunda' },
  { contextType: 'job_type', sv: 'Flyttstädning', en: 'Move-Out Cleaning', es: 'Limpieza de mudanza' },
  { contextType: 'job_type', sv: 'Visningsstädning', en: 'Pre-Showing Cleaning', es: 'Limpieza para exhibición' },
  { contextType: 'job_type', sv: 'Kontorsstädning', en: 'Office Cleaning', es: 'Limpieza de oficinas' },
  { contextType: 'job_type', sv: 'Trappstädning', en: 'Stairwell Cleaning', es: 'Limpieza de escaleras' },
  // Job type descriptions
  {
    contextType: 'checklist_instruction',
    sv: 'Löpande underhållsstädning i möblerat hem (RUT-berättigad)',
    en: 'Recurring maintenance cleaning in a furnished home (RUT-eligible)',
    es: 'Limpieza de mantenimiento recurrente en hogar amueblado (elegible RUT)',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Djuprengöring av bostad inklusive lister, karmar och badrumsfogar',
    en: 'Deep cleaning including baseboards, frames, and bathroom grout',
    es: 'Limpieza profunda incluyendo zócalos, marcos y juntas de baño',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Nollställd besiktningsstädning enligt Mäklarsamfundets riktlinjer',
    en: 'Inspection-grade move-out cleaning per Swedish real estate guidelines',
    es: 'Limpieza de entrega según las pautas inmobiliarias suecas',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Detaljstädning inför bostadsfotografering och visning',
    en: 'Detail cleaning prior to property photography and showing',
    es: 'Limpieza detallada previa a fotografía y exhibición',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Löpande lokalvård för kontor och arbetsplatser (exkl. moms, ej RUT)',
    en: 'Recurring janitorial service for offices and workplaces (excl. VAT, non-RUT)',
    es: 'Limpieza recurrente para oficinas y espacios de trabajo (sin IVA, sin RUT)',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Trapphus, entré och hiss för BRF och fastighetsägare (ej RUT)',
    en: 'Stairwells, lobby, and elevator for HOAs and property owners (non-RUT)',
    es: 'Escaleras, vestíbulo y elevador para condominios y edificios (sin RUT)',
  },
  // Room block names (checklist_section)
  { contextType: 'checklist_section', sv: 'Alla rum (Generellt)', en: 'All Rooms (General)', es: 'Todas las habitaciones (General)' },
  { contextType: 'checklist_section', sv: 'Kök', en: 'Kitchen', es: 'Cocina' },
  { contextType: 'checklist_section', sv: 'Matplats', en: 'Dining Area', es: 'Comedor' },
  { contextType: 'checklist_section', sv: 'Badrum', en: 'Bathroom', es: 'Baño' },
  { contextType: 'checklist_section', sv: 'WC / Gästtoalett', en: 'Half Bath / WC', es: 'Medio baño / WC' },
  { contextType: 'checklist_section', sv: 'Tvättstuga', en: 'Laundry Room', es: 'Lavadero / Cuarto de lavado' },
  { contextType: 'checklist_section', sv: 'Hall', en: 'Entryway / Hallway', es: 'Entrada / Pasillo' },
  { contextType: 'checklist_section', sv: 'Sovrum', en: 'Bedroom', es: 'Dormitorio' },
  { contextType: 'checklist_section', sv: 'Vardagsrum', en: 'Living Room', es: 'Sala de estar' },
  { contextType: 'checklist_section', sv: 'Gästrum', en: 'Guest Room', es: 'Habitación de huéspedes' },
  { contextType: 'checklist_section', sv: 'Hobbyrum', en: 'Hobby Room', es: 'Cuarto de pasatiempos' },
  { contextType: 'checklist_section', sv: 'Hemmakontor', en: 'Home Office', es: 'Oficina en casa' },
  { contextType: 'checklist_section', sv: 'Klädkammare', en: 'Walk-in Closet', es: 'Vestidor' },
  { contextType: 'checklist_section', sv: 'Förråd', en: 'Storage Room', es: 'Bodega / Trastero' },
  { contextType: 'checklist_section', sv: 'Balkong', en: 'Balcony', es: 'Balcón' },
  { contextType: 'checklist_section', sv: 'Inglasad balkong', en: 'Glazed Balcony / Sunroom', es: 'Balcón acristalado / Terraza cubierta' },
  { contextType: 'checklist_section', sv: 'Arbetsplatser', en: 'Workstations / Desks', es: 'Puestos de trabajo' },
  { contextType: 'checklist_section', sv: 'Mötesrum', en: 'Meeting Room', es: 'Sala de reuniones' },
  { contextType: 'checklist_section', sv: 'Reception', en: 'Reception', es: 'Recepción' },
  { contextType: 'checklist_section', sv: 'Pentry / Fikarum', en: 'Kitchenette / Break Room', es: 'Cocineta / Sala de descanso' },
  { contextType: 'checklist_section', sv: 'WC (Kontor)', en: 'Restroom (Office)', es: 'Baño (Oficina)' },
  { contextType: 'checklist_section', sv: 'Korridor & Kapprum', en: 'Corridor & Coat Room', es: 'Pasillo y guardarropa' },
  { contextType: 'checklist_section', sv: 'Entré', en: 'Building Entrance', es: 'Entrada del edificio' },
  { contextType: 'checklist_section', sv: 'Trapphus & Vilplan', en: 'Stairwell & Landings', es: 'Escalera y descansos' },
  { contextType: 'checklist_section', sv: 'Hiss', en: 'Elevator', es: 'Ascensor' },
  { contextType: 'checklist_section', sv: 'Gemensam tvättstuga', en: 'Shared Laundry Room', es: 'Lavandería común' },
  { contextType: 'checklist_section', sv: 'Miljörum', en: 'Recycling / Trash Room', es: 'Cuarto de basura / reciclaje' },
  // Add-on names
  { contextType: 'addon_name', sv: 'Ugn invändigt (inkl. plåtar)', en: 'Oven Interior (incl. trays)', es: 'Interior de horno (incl. charolas)' },
  { contextType: 'addon_name', sv: 'Kylskåp invändigt', en: 'Refrigerator Interior', es: 'Interior de refrigerador' },
  { contextType: 'addon_name', sv: 'Frys invändigt', en: 'Freezer Interior', es: 'Interior de congelador' },
  { contextType: 'addon_name', sv: 'Byte av sängkläder', en: 'Bed Linen Change', es: 'Cambio de sábanas' },
  { contextType: 'addon_name', sv: 'Strykning (30 min)', en: 'Ironing (30 min)', es: 'Planchado (30 min)' },
  { contextType: 'addon_name', sv: 'Fönsterputs (4-sidig standard)', en: 'Window Cleaning (4-sided standard)', es: 'Limpieza de ventanas (4 caras)' },
  // Instructions
  {
    contextType: 'checklist_instruction',
    sv: 'Arbeta uppifrån och ned; stäng av dammsugare vid ömtåliga trösklar.',
    en: 'Work top-to-bottom; turn off vacuum over delicate thresholds.',
    es: 'Trabajar de arriba hacia abajo; apagar la aspiradora en umbrales delicados.',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Anpassa fuktmängd efter trä/sten/laminat',
    en: 'Adjust moisture level for hardwood/stone/laminate',
    es: 'Ajustar la humedad según madera/piedra/laminado',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Endast fria ytor; lyft ej ömtåliga prydnadsföremål',
    en: 'Clear surfaces only; do not lift fragile ornaments',
    es: 'Solo superficies despejadas; no levantar adornos frágiles',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Använd separata sanitetsdukar (röd) för toalettstol.',
    en: 'Use separate sanitary cloths (red) for the toilet.',
    es: 'Usar paños sanitarios separados (rojo) para el inodoro.',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Rör ej tangentbord, skärmar eller arbetsmaterial',
    en: 'Do not touch keyboards, monitors, or work materials',
    es: 'No tocar teclados, monitores ni material de trabajo',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Använd skonsamt ugnsmedel på emaljerade ytor',
    en: 'Use gentle oven cleaner on enameled surfaces',
    es: 'Usar limpiador suave para hornos en superficies esmaltadas',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Grundlig invändig rengöring av ugn, ugnslucka och plåtar/galler',
    en: 'Thorough interior cleaning of oven, door glass, and trays/racks',
    es: 'Limpieza profunda del interior del horno, puerta y rejillas',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Urplockning, rengöring av hyllplan, lådor och gummilister',
    en: 'Empty, wipe shelves, drawers, and rubber door seals',
    es: 'Vaciar y limpiar repisas, cajones y empaques de puerta',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Invändig rengöring av frys och lister',
    en: 'Interior cleaning of freezer and door seals',
    es: 'Limpieza interior del congelador y empaques',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Avtagning av gamla och påbäddning av rena sängkläder per säng',
    en: 'Strip old linens and put on clean sheets per bed',
    es: 'Retirar ropa sucia y colocar sábanas limpias por cama',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Strykning av kläder och textilier',
    en: 'Ironing of clothing and household textiles',
    es: 'Planchado de ropa y textiles del hogar',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Putsning av kopplade fönster på alla fyra sidor (per fönsterenhet)',
    en: 'Cleaning of double-casement windows on all four sides (per window unit)',
    es: 'Limpieza de ventanas dobles en sus cuatro caras (por ventana)',
  },
  // Prerequisites
  {
    contextType: 'checklist_prerequisite',
    sv: 'Lägg fram rena lakan vid önskat byte',
    en: 'Leave clean sheets out if a bed linen change is requested',
    es: 'Dejar sábanas limpias a la vista si se solicita cambio',
  },
  {
    contextType: 'checklist_prerequisite',
    sv: 'Plocka ur lösa ugnsformar före städning',
    en: 'Remove loose baking pans before cleaning',
    es: 'Retirar moldes sueltos antes de la limpieza',
  },
  {
    contextType: 'checklist_prerequisite',
    sv: 'Ställ ömtåliga matvaror samlat på en hylla',
    en: 'Group delicate food items together on one shelf',
    es: 'Agrupar alimentos delicados en una sola repisa',
  },
  {
    contextType: 'checklist_prerequisite',
    sv: 'Frysen måste vara avstängd och helt avfrostad före ankomst',
    en: 'Freezer must be turned off and fully defrosted before arrival',
    es: 'El congelador debe estar apagado y descongelado antes de llegar',
  },
  {
    contextType: 'checklist_prerequisite',
    sv: 'Rena sängkläder ska ligga framme på respektive säng',
    en: 'Clean linens should be placed on each bed',
    es: 'Las sábanas limpias deben estar colocadas en cada cama',
  },
  {
    contextType: 'checklist_prerequisite',
    sv: 'Strykjärn och strykbräda tillhandahålls av kunden',
    en: 'Iron and ironing board provided by the customer',
    es: 'Plancha y tabla de planchar proporcionadas por el cliente',
  },
  {
    contextType: 'checklist_prerequisite',
    sv: 'Plocka undan från fönsterbrädor och lägg fram fönsternycklar',
    en: 'Clear windowsills and leave window keys accessible',
    es: 'Despejar repisas y dejar llaves de ventanas disponibles',
  },
  // Unit labels
  { contextType: 'addon_name', sv: 'säng', en: 'bed', es: 'cama' },
  { contextType: 'addon_name', sv: 'fönster', en: 'window', es: 'ventana' },
];

export const ALL_SWEDISH_CATALOG_TRANSLATIONS: SeedTranslationEntry[] = [
  ...SWEDISH_CATALOG_META_TRANSLATIONS,
  ...SWEDISH_CATALOG_JOB_TYPE_TRANSLATIONS,
  ...SWEDISH_CATALOG_TEMPLATE_TRANSLATIONS,
  ...SWEDISH_CATALOG_ITEM_TRANSLATIONS,
];

function sha256Hex(text: string): string {
  return createHash('sha256').update(text.trim().replace(/\s+/g, ' '), 'utf8').digest('hex');
}

/**
 * Seeds curated EN/ES translations for the Swedish standard catalog into `translation_cache`.
 * Runs idempotently and populates cache entries with `source = 'manual'`.
 */
export async function seedSwedishCatalogTranslations(
  db: ChecklistDb,
  tenantId: string,
): Promise<number> {
  const repo = createTranslationRepo(db);
  const rows = ALL_SWEDISH_CATALOG_TRANSLATIONS.flatMap((entry) => {
    const hash = sha256Hex(entry.sv);
    return [
      {
        contextType: entry.contextType,
        sourceLanguage: 'sv',
        targetLanguage: 'en',
        sourceTextSha256: hash,
        sourceText: entry.sv,
        translatedText: entry.en,
        modelName: SEED_TRANSLATION_MODEL_NAME,
        source: 'manual' as const,
      },
      {
        contextType: entry.contextType,
        sourceLanguage: 'sv',
        targetLanguage: 'es',
        sourceTextSha256: hash,
        sourceText: entry.sv,
        translatedText: entry.es,
        modelName: SEED_TRANSLATION_MODEL_NAME,
        source: 'manual' as const,
      },
    ];
  });
  await repo.upsertBatch(tenantId, rows);
  return rows.length;
}
