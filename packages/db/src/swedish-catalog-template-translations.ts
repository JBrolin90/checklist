import type { SeedTranslationEntry } from './swedish-catalog-translations-items.js';

export const SWEDISH_CATALOG_TEMPLATE_TRANSLATIONS: SeedTranslationEntry[] = [
  // Premise type names (checklist_section)
  { contextType: 'checklist_section', sv: '1 ROK', en: 'Studio (1 ROK)', es: 'Estudio (1 ROK)' },
  { contextType: 'checklist_section', sv: '2 ROK', en: '1BR Apt (2 ROK)', es: 'Apartamento 1 hab. (2 ROK)' },
  { contextType: 'checklist_section', sv: '3 ROK', en: '2BR Apt (3 ROK)', es: 'Apartamento 2 hab. (3 ROK)' },
  { contextType: 'checklist_section', sv: '4 ROK', en: '3BR Apt (4 ROK)', es: 'Apartamento 3 hab. (4 ROK)' },
  { contextType: 'checklist_section', sv: '5+ ROK', en: '4BR+ Apt (5+ ROK)', es: 'Apartamento 4+ hab. (5+ ROK)' },
  { contextType: 'checklist_section', sv: 'Litet kontor', en: 'Small Office', es: 'Oficina pequeña' },
  { contextType: 'checklist_section', sv: 'Mellanstort kontor', en: 'Medium Office', es: 'Oficina mediana' },
  { contextType: 'checklist_section', sv: 'Stort kontor', en: 'Large Office / Floor', es: 'Oficina grande' },
  { contextType: 'checklist_section', sv: 'Butik / Praktik', en: 'Retail / Clinic', es: 'Local / Consultorio' },
  { contextType: 'checklist_section', sv: 'Trapphus (Litet BRF)', en: 'Stairwell (No Elevator)', es: 'Escalera (Sin ascensor)' },
  { contextType: 'checklist_section', sv: 'Trapphus med hiss', en: 'Stairwell with Elevator', es: 'Escalera con ascensor' },
  { contextType: 'checklist_section', sv: 'Fastighet (Fullservice)', en: 'Full-Service Property', es: 'Propiedad (Servicio completo)' },
  // Premise type descriptions (checklist_instruction)
  {
    contextType: 'checklist_instruction',
    sv: 'Bostad med 1 rum och kök (studio/etta)',
    en: 'Home with 1 room and kitchen (studio)',
    es: 'Vivienda de 1 ambiente y cocina (estudio)',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Bostad med 2 rum och kök (1 sovrum)',
    en: 'Home with 2 rooms and kitchen (1 bedroom)',
    es: 'Vivienda de 2 ambientes y cocina (1 dormitorio)',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Bostad med 3 rum och kök (2 sovrum och gäst-WC)',
    en: 'Home with 3 rooms and kitchen (2 bedrooms and half bath)',
    es: 'Vivienda de 3 ambientes y cocina (2 dormitorios y medio baño)',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Bostad med 4 rum och kök (3 sovrum, gäst-WC och klädkammare)',
    en: 'Home with 4 rooms and kitchen (3 bedrooms, half bath, walk-in closet)',
    es: 'Vivienda de 4 ambientes y cocina (3 dormitorios, medio baño y vestidor)',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Större bostad med 5 eller fler rum och kök',
    en: 'Larger home with 5 or more rooms and kitchen',
    es: 'Vivienda amplia de 5 o más ambientes y cocina',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Mindre kontorslokal med arbetsplatser, pentry, WC och kapprum',
    en: 'Small office with workstations, kitchenette, restroom, and coat area',
    es: 'Oficina pequeña con puestos, cocineta, baño y guardarropa',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Medelstort kontor med reception, mötesrum, pentry och flera WC',
    en: 'Medium office with reception, meeting rooms, kitchenette, and multiple restrooms',
    es: 'Oficina mediana con recepción, salas de reuniones, cocineta y varios baños',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Större kontorsplan med flera arbetszoner, mötesrum, pentryn och WC',
    en: 'Large office floor with multiple work zones, meeting rooms, kitchenettes, and restrooms',
    es: 'Piso de oficina grande con varias zonas, salas de reuniones, cocinetas y baños',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Butik, salong eller mottagning med reception, behandlings-/mötesrum, pentry och WC',
    en: 'Shop, salon, or clinic with reception, treatment/meeting room, kitchenette, and restroom',
    es: 'Local, salón o consultorio con recepción, sala, cocineta y baño',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Trapphus utan hiss med entré och vilplan',
    en: 'Stairwell without elevator including entrance and landings',
    es: 'Escalera sin ascensor con entrada y descansos',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Trapphus med entré, vilplan och hiss',
    en: 'Stairwell with entrance, landings, and elevator',
    es: 'Escalera con entrada, descansos y ascensor',
  },
  {
    contextType: 'checklist_instruction',
    sv: 'Komplett fastighetsskötsel inklusive gemensam tvättstuga och miljörum',
    en: 'Full property care including shared laundry room and recycling room',
    es: 'Mantenimiento integral de propiedad con lavandería común y cuarto de reciclaje',
  },
];
