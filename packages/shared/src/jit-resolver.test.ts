import { describe, expect, it } from 'vitest';
import {
  isCadenceRuleDue,
  resolveJitChecklist,
  type BaseTemplateItemInput,
  type SiteOverrideInput,
} from './jit-resolver.js';

const baseItems: BaseTemplateItemInput[] = [
  { id: 'b1', itemKey: 'vacuum_floors', sourceLanguage: 'sv', sourceText: 'Dammsug alla golv', sortOrder: 10 },
  { id: 'b2', itemKey: 'wipe_desks', sourceLanguage: 'sv', sourceText: 'Torka skrivbord', sortOrder: 20 },
  { id: 'b3', itemKey: 'clean_kitchen', sourceLanguage: 'es', sourceText: 'Limpiar la cocina', sortOrder: 30 },
  { id: 'b4', itemKey: 'inactive_item', sourceLanguage: 'en', sourceText: 'Old task', sortOrder: 40, isActive: false },
];

describe('resolveJitChecklist', () => {
  it('filters inactive base items and preserves sourceLanguage/sourceText deterministically', () => {
    const resolved = resolveJitChecklist(baseItems, []);
    expect(resolved).toHaveLength(3);
    expect(resolved.map((i) => i.itemKey)).toEqual([
      'vacuum_floors',
      'wipe_desks',
      'clean_kitchen',
    ]);
    expect(resolved[0]?.sourceLanguage).toBe('sv');
    expect(resolved[2]?.sourceLanguage).toBe('es');
    expect(resolved[2]?.sourceText).toBe('Limpiar la cocina');
    expect(resolved.map((i) => i.sortOrder)).toEqual([0, 1, 2]);
  });

  it('applies subtract and add overrides and sorts deterministically', () => {
    const overrides: SiteOverrideInput[] = [
      { id: 'o1', overrideType: 'subtract', targetTemplateItemId: 'b2' },
      {
        id: 'o2',
        overrideType: 'add',
        itemKey: 'water_plants',
        sourceLanguage: 'en',
        sourceText: 'Water reception plants',
        sortOrder: 15,
      },
      {
        id: 'o3',
        overrideType: 'add',
        sourceLanguage: 'es',
        sourceText: 'Desinfectar manijas',
        sortOrder: 10,
      },
      {
        id: 'o4',
        overrideType: 'add',
        sourceLanguage: 'sv',
        sourceText: 'Inactive override',
        sortOrder: 5,
        isActive: false,
      },
    ];

    const resolved = resolveJitChecklist(baseItems, overrides);
    expect(resolved.map((i) => i.itemKey)).toEqual([
      'vacuum_floors',
      'override_o3',
      'water_plants',
      'clean_kitchen',
    ]);
    expect(resolved[1]).toMatchObject({
      origin: 'site_add',
      sourceLanguage: 'es',
      sourceText: 'Desinfectar manijas',
      sourceTemplateItemId: null,
      sourceOverrideId: 'o3',
    });
    expect(resolved[0]).toMatchObject({
      origin: 'base',
      sourceTemplateItemId: 'b1',
      sourceOverrideId: null,
    });
  });

  it('produces identical output regardless of input ordering', () => {
    const reversedBase = [...baseItems].reverse();
    const overrides: SiteOverrideInput[] = [
      { id: 'o1', overrideType: 'add', itemKey: 'zeta', sourceLanguage: 'sv', sourceText: 'Z', sortOrder: 20 },
      { id: 'o2', overrideType: 'add', itemKey: 'alpha', sourceLanguage: 'en', sourceText: 'A', sortOrder: 20 },
    ];
    const runA = resolveJitChecklist(baseItems, overrides);
    const runB = resolveJitChecklist(reversedBase, [...overrides].reverse());
    expect(runA).toEqual(runB);
  });

  it('supports optional V1.1 cadenceInterval and cadenceOffset rules', () => {
    const overrides: SiteOverrideInput[] = [
      {
        id: 'cad-add',
        overrideType: 'add',
        itemKey: 'deep_clean_fridge',
        sourceLanguage: 'sv',
        sourceText: 'Rengör kylskåp',
        sortOrder: 50,
        cadenceInterval: 2,
        cadenceOffset: 1, // visits 2, 4, 6...
      },
      {
        id: 'cad-sub',
        overrideType: 'subtract',
        targetTemplateItemId: 'b1',
        cadenceInterval: 3,
        cadenceOffset: 0, // visits 1, 4, 7...
      },
    ];

    const visit1 = resolveJitChecklist(baseItems, overrides, { visitNumber: 1 });
    expect(visit1.map((i) => i.itemKey)).toEqual(['wipe_desks', 'clean_kitchen']);

    const visit2 = resolveJitChecklist(baseItems, overrides, { visitNumber: 2 });
    expect(visit2.map((i) => i.itemKey)).toEqual([
      'vacuum_floors',
      'wipe_desks',
      'clean_kitchen',
      'deep_clean_fridge',
    ]);

    const visit4 = resolveJitChecklist(baseItems, overrides, { visitNumber: 4 });
    expect(visit4.map((i) => i.itemKey)).toEqual([
      'wipe_desks',
      'clean_kitchen',
      'deep_clean_fridge',
    ]);
  });
});

describe('isCadenceRuleDue', () => {
  it('treats null, undefined, or interval <= 1 as always due', () => {
    expect(isCadenceRuleDue(null, null, 5)).toBe(true);
    expect(isCadenceRuleDue(undefined, 0, 5)).toBe(true);
    expect(isCadenceRuleDue(1, 0, 5)).toBe(true);
  });

  it('handles offset > visitNumber without negative modulo bugs', () => {
    expect(isCadenceRuleDue(3, 2, 1)).toBe(false);
    expect(isCadenceRuleDue(3, 2, 3)).toBe(true);
    expect(isCadenceRuleDue(3, 2, 6)).toBe(true);
  });
});
