import type { SeedTranslationEntry } from './swedish-catalog-translations-items.js';

export const SWEDISH_CATALOG_JOB_TYPE_TRANSLATIONS: SeedTranslationEntry[] = [
  // Extra job type names (base 6 live in swedish-catalog-translations.ts)
  { contextType: 'job_type', sv: 'Vårstädning', en: 'Spring Cleaning', es: 'Limpieza de primavera' },
  { contextType: 'job_type', sv: 'Engångsstädning', en: 'One-Time Cleaning', es: 'Limpieza única' },
  { contextType: 'job_type', sv: 'Provstädning', en: 'Trial Cleaning', es: 'Limpieza de prueba' },
  { contextType: 'job_type', sv: 'Fönsterputs', en: 'Window Cleaning', es: 'Limpieza de ventanas' },
  { contextType: 'job_type', sv: 'Flytthjälp', en: 'Moving Assistance', es: 'Ayuda de mudanza' },
  { contextType: 'job_type', sv: 'Trädgårdsstädning', en: 'Garden Cleaning', es: 'Limpieza de jardín' },
  // Extra job type descriptions
  {
    contextType: 'checklist_instruction',
    sv: 'Marknadsföringsnamn/variant av storstädning inför vårsäsongen',
    en: 'Marketing name / variant of deep cleaning for the spring season',
    es: 'Nombre comercial / variante de limpieza profunda para primavera',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Enstaka städtillfälle utan löpande abonnemang (RUT-berättigad)',
    en: 'Single cleaning visit without recurring subscription (RUT-eligible)',
    es: 'Visita única de limpieza sin suscripción recurrente (elegible RUT)',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Första provtillfälle inför löpande hemstädning',
    en: 'Initial trial visit before recurring home cleaning',
    es: 'Primera visita de prueba antes de limpieza recurrente del hogar',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Fristående fönsterputsning för privatbostäder (RUT-berättigad)',
    en: 'Standalone window cleaning service for homes (RUT-eligible)',
    es: 'Servicio independiente de limpieza de ventanas para hogares (elegible RUT)',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Bär- och packhjälp vid flytt (RUT-berättigad)',
    en: 'Carrying and packing help during a move (RUT-eligible)',
    es: 'Ayuda de carga y empaque durante mudanza (elegible RUT)',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Enklare trädgårds- och utomhusstädning (RUT-berättigad)',
    en: 'Basic garden and outdoor cleanup (RUT-eligible)',
    es: 'Limpieza básica de jardín y exteriores (elegible RUT)',
  },
];
