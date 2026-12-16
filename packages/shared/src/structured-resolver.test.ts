import { describe, expect, it } from 'vitest';
import { groupChecklistItemsBySection } from './checklist-sections.js';
import {
  isCalendarCadenceDue,
  isHybridFrequencyDue,
  resolveLayeredTemplates,
  resolveStructuredChecklist,
} from './structured-resolver.js';
import type { ChecklistAddonDto, RoomBlockDto, RoomBlockItemDto, SiteRoomDto } from './types-structured.js';

describe('hybrid frequency & calendar cadence', () => {
  it('evaluates calendar cadence by exact UTC calendar months', () => {
    expect(isCalendarCadenceDue('monthly', '2026-04-01', null)).toBe(true);
    expect(isCalendarCadenceDue('monthly', '2026-04-15', '2026-03-16T10:00:00Z')).toBe(false);
    expect(isCalendarCadenceDue('monthly', '2026-04-16', '2026-03-16T10:00:00Z')).toBe(true);
    expect(isCalendarCadenceDue('quarterly', '2026-06-01', '2026-03-15T10:00:00Z')).toBe(false);
    expect(isCalendarCadenceDue('quarterly', '2026-06-15', '2026-03-15T10:00:00Z')).toBe(true);
    expect(isCalendarCadenceDue('biannual', '2026-09-01', '2026-03-01T10:00:00Z')).toBe(true);
    expect(isCalendarCadenceDue('annual', '2026-12-31', '2026-01-01T10:00:00Z')).toBe(false);
    expect(isCalendarCadenceDue('annual', '2027-01-01', '2026-01-01T10:00:00Z')).toBe(true);
  });

  it('evaluates every_visit, as_needed, addon, every_n_visits, and calendar uniformly', () => {
    expect(isHybridFrequencyDue({ frequencyType: 'every_visit', visitNumber: 1, scheduledDate: '2026-05-01' })).toBe(true);
    expect(isHybridFrequencyDue({ frequencyType: 'as_needed', visitNumber: 1, scheduledDate: '2026-05-01' })).toBe(true);
    expect(isHybridFrequencyDue({ frequencyType: 'addon', visitNumber: 1, scheduledDate: '2026-05-01' })).toBe(false);
    expect(
      isHybridFrequencyDue({
        frequencyType: 'every_n_visits',
        cadenceInterval: 2,
        cadenceOffset: 1,
        visitNumber: 1,
        scheduledDate: '2026-05-01',
      }),
    ).toBe(false);
    expect(
      isHybridFrequencyDue({
        frequencyType: 'every_n_visits',
        cadenceInterval: 2,
        cadenceOffset: 1,
        visitNumber: 2,
        scheduledDate: '2026-05-01',
      }),
    ).toBe(true);
  });
});

describe('resolveLayeredTemplates', () => {
  it('merges parent to child layers up to depth 3 with cycle protection', () => {
    const merged = resolveLayeredTemplates([
      {
        templateId: 'parent',
        items: [
          { id: '1', templateId: 'parent', itemKey: 'floor', sectionName: 'Alla rum', sourceLanguage: 'sv', sourceText: 'Dammsug golv', sortOrder: 10, isActive: true },
          { id: '2', templateId: 'parent', itemKey: 'dust', sectionName: 'Alla rum', sourceLanguage: 'sv', sourceText: 'Dammtorka fria ytor', sortOrder: 20, isActive: true },
        ],
        blocks: [{ id: 'tb1', templateId: 'parent', roomBlockId: 'rb-kitchen', defaultQuantity: 1, sortOrder: 1, isActive: true }],
      },
      {
        templateId: 'child',
        items: [
          { id: '3', templateId: 'child', itemKey: 'dust', sectionName: 'Alla rum', sourceLanguage: 'sv', sourceText: 'Dammtorka även högt upp', sortOrder: 20, isActive: true },
        ],
        blocks: [{ id: 'tb2', templateId: 'child', roomBlockId: 'rb-bath', defaultQuantity: 1, sortOrder: 2, isActive: true }],
      },
    ]);

    expect(merged.items.map((i) => i.sourceText)).toEqual([
      'Dammsug golv',
      'Dammtorka även högt upp',
    ]);
    expect(merged.blocks.map((b) => b.roomBlockId)).toEqual(['rb-kitchen', 'rb-bath']);
  });
});

describe('resolveStructuredChecklist', () => {
  const bathBlock: RoomBlockDto & { items: RoomBlockItemDto[] } = {
    id: 'rb-bath',
    tenantId: 't1',
    code: 'badrum_wc',
    name: 'Badrum & WC',
    sourceLanguage: 'sv',
    category: 'residential',
    description: null,
    instructions: 'Använd separat badrumsduk',
    prerequisites: null,
    baseMinutes: 5,
    sortOrder: 10,
    isActive: true,
    items: [
      {
        id: 'rbi-wc',
        roomBlockId: 'rb-bath',
        itemKey: 'wc_clean',
        sourceLanguage: 'sv',
        sourceText: 'Rengör toalettstol',
        instructions: null,
        prerequisites: null,
        frequencyType: 'every_visit',
        cadenceInterval: null,
        cadenceOffset: null,
        calendarUnit: null,
        estimatedMinutes: 15,
        sortOrder: 10,
        isActive: true,
      },
      {
        id: 'rbi-drain',
        roomBlockId: 'rb-bath',
        itemKey: 'floor_drain',
        sourceLanguage: 'sv',
        sourceText: 'Rensa golvbrunn',
        instructions: 'Lyft ur silen',
        prerequisites: null,
        frequencyType: 'every_n_visits',
        cadenceInterval: 2,
        cadenceOffset: 1, // visits 2, 4, 6...
        calendarUnit: null,
        estimatedMinutes: 10,
        sortOrder: 20,
        isActive: true,
      },
    ],
  };

  const siteRooms: SiteRoomDto[] = [
    {
      id: 'sr-1',
      tenantId: 't1',
      siteId: 's1',
      roomBlockId: 'rb-bath',
      label: 'Badrum Övervåning',
      sourceLanguage: 'sv',
      quantityIndex: 1,
      areaSqm: 8,
      extraMinutes: 5,
      instructions: null,
      sortOrder: 10,
      isActive: true,
    },
    {
      id: 'sr-2',
      tenantId: 't1',
      siteId: 's1',
      roomBlockId: 'rb-bath',
      label: 'Gäst-WC',
      sourceLanguage: 'sv',
      quantityIndex: 2,
      areaSqm: 3,
      extraMinutes: 0,
      instructions: null,
      sortOrder: 20,
      isActive: true,
    },
  ];

  const ovenAddon: ChecklistAddonDto = {
    id: 'ad-oven',
    tenantId: 't1',
    code: 'ugn_invandigt',
    name: 'Ugn invändigt',
    sourceLanguage: 'sv',
    description: null,
    instructions: 'Rengör ugnslucka och plåtar',
    prerequisites: 'Plocka ut ugnsformar i förväg',
    estimatedMinutes: 45,
    pricingMode: 'fixed',
    defaultPriceOre: 50_000,
    unitLabel: null,
    isRutEligible: true,
    customerBookable: true,
    isActive: true,
    items: [],
  };

  it('expands site room multiplicity, applies modify/subtract overrides, add-ons, and sums minutes', () => {
    const blocksMap = new Map([[bathBlock.id, bathBlock]]);

    const visit1 = resolveStructuredChecklist({
      templateLayers: [
        {
          templateId: 'tpl-1',
          items: [],
          blocks: [{ id: 'tb1', templateId: 'tpl-1', roomBlockId: 'rb-bath', defaultQuantity: 1, sortOrder: 1, isActive: true }],
        },
      ],
      roomBlocksById: blocksMap,
      siteRooms,
      siteOverrides: [
        // Subtract floor_drain only from Gäst-WC (sr-2)
        {
          id: 'ov-sub',
          overrideType: 'subtract',
          targetRoomBlockItemId: 'rbi-drain',
          siteRoomId: 'sr-2',
        },
        // Modify wc_clean in Badrum Övervåning to 20 min
        {
          id: 'ov-mod',
          overrideType: 'modify',
          targetRoomBlockItemId: 'rbi-wc',
          siteRoomId: 'sr-1',
          estimatedMinutes: 20,
        },
      ],
      jobAddons: [{ addon: ovenAddon, quantity: 1 }],
      visitNumber: 1,
      scheduledDate: '2026-05-01',
      firstVisitExtraMinutes: 30,
    });

    // Visit 1: floor_drain (every 2nd visit, offset 1) is NOT due, so 2 WC items + 1 addon = 3 items
    expect(visit1.items).toHaveLength(3);
    expect(visit1.roomBaseMinutes).toBe(15); // (5+5) + (5+0)
    expect(visit1.itemMinutes).toBe(35); // 20 + 15
    expect(visit1.addonMinutes).toBe(45);
    expect(visit1.firstVisitExtraMinutes).toBe(30);
    expect(visit1.totalEstimatedMinutes).toBe(125);
    expect(visit1.items[2]).toMatchObject({
      origin: 'addon',
      prerequisites: 'Plocka ut ugnsformar i förväg',
    });

    // Visit 2: floor_drain IS due, but subtracted from sr-2 (Gäst-WC), so only sr-1 gets floor_drain
    const visit2 = resolveStructuredChecklist({
      templateLayers: [
        {
          templateId: 'tpl-1',
          items: [],
          blocks: [{ id: 'tb1', templateId: 'tpl-1', roomBlockId: 'rb-bath', defaultQuantity: 1, sortOrder: 1, isActive: true }],
        },
      ],
      roomBlocksById: blocksMap,
      siteRooms,
      siteOverrides: [
        { id: 'ov-sub', overrideType: 'subtract', targetRoomBlockItemId: 'rbi-drain', siteRoomId: 'sr-2' },
      ],
      visitNumber: 2,
      scheduledDate: '2026-05-15',
      firstVisitExtraMinutes: 30,
    });

    expect(visit2.items.map((i) => `${i.roomLabel}:${i.sourceText}`)).toEqual([
      'Badrum Övervåning:Rengör toalettstol',
      'Badrum Övervåning:Rensa golvbrunn',
      'Gäst-WC:Rengör toalettstol',
    ]);
    expect(visit2.firstVisitExtraMinutes).toBe(0);

    const grouped = groupChecklistItemsBySection(
      visit2.items.map((item, idx) => ({ ...item, isCompleted: idx === 0 })),
    );
    expect(grouped).toEqual([
      expect.objectContaining({ title: 'Badrum Övervåning', completedCount: 1, totalCount: 2, estimatedMinutes: 25 }),
      expect.objectContaining({ title: 'Gäst-WC', completedCount: 0, totalCount: 1, estimatedMinutes: 15 }),
    ]);
  });
});
