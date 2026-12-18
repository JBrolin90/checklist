import { describe, expect, it } from 'vitest';
import {
  calculateOccupancyExtraMinutes,
  formatFloorLabel,
  formatRoomWithFloor,
  hasMultipleFloors,
} from './floors.js';

describe('formatFloorLabel', () => {
  it('uses European/Swedish numbering for sv', () => {
    expect(formatFloorLabel(-1, 'sv')).toBe('Källare');
    expect(formatFloorLabel(-2, 'sv')).toBe('Källarplan 2');
    expect(formatFloorLabel(0, 'sv')).toBe('Bottenvåning');
    expect(formatFloorLabel(1, 'sv')).toBe('1 tr');
    expect(formatFloorLabel(2, 'sv')).toBe('2 tr');
  });

  it('uses US 1-indexed numbering for en', () => {
    expect(formatFloorLabel(-1, 'en')).toBe('Basement');
    expect(formatFloorLabel(0, 'en')).toBe('1st Floor');
    expect(formatFloorLabel(1, 'en')).toBe('2nd Floor');
    expect(formatFloorLabel(2, 'en')).toBe('3rd Floor');
    expect(formatFloorLabel(3, 'en')).toBe('4th Floor');
    expect(formatFloorLabel(10, 'en')).toBe('11th Floor');
    expect(formatFloorLabel(11, 'en')).toBe('12th Floor');
    expect(formatFloorLabel(12, 'en')).toBe('13th Floor');
    expect(formatFloorLabel(20, 'en')).toBe('21st Floor');
  });

  it('uses Latin American 1-indexed numbering for es', () => {
    expect(formatFloorLabel(-1, 'es')).toBe('Sótano');
    expect(formatFloorLabel(-2, 'es')).toBe('Sótano 2');
    expect(formatFloorLabel(0, 'es')).toBe('Piso 1');
    expect(formatFloorLabel(1, 'es')).toBe('Piso 2');
    expect(formatFloorLabel(2, 'es')).toBe('Piso 3');
  });

  it('formats room label with floor and detects multi-floor layouts', () => {
    expect(formatRoomWithFloor('Badrum', 1, 'sv')).toBe('Badrum — 1 tr');
    expect(formatRoomWithFloor('Bathroom', 1, 'en')).toBe('Bathroom — 2nd Floor');
    expect(formatRoomWithFloor('Baño', 0, 'es')).toBe('Baño — Piso 1');
    expect(formatRoomWithFloor('Kitchen', null, 'en')).toBe('Kitchen');

    expect(hasMultipleFloors([{ floor: 0 }, { floor: 0 }])).toBe(false);
    expect(hasMultipleFloors([{ floor: 0 }, { floor: 1 }])).toBe(true);
    expect(hasMultipleFloors([{ floor: null }, { floor: 0 }])).toBe(false);
  });
});

describe('calculateOccupancyExtraMinutes', () => {
  it('uses default baseline of 2 people, +5 min/extra person, +10 min/pet', () => {
    expect(calculateOccupancyExtraMinutes({ occupantCount: 0, petCount: 0 })).toBe(0);
    expect(calculateOccupancyExtraMinutes({ occupantCount: 2, petCount: 0 })).toBe(0);
    expect(calculateOccupancyExtraMinutes({ occupantCount: 4, petCount: 0 })).toBe(10);
    expect(calculateOccupancyExtraMinutes({ occupantCount: 4, petCount: 2 })).toBe(30);
  });

  it('honors configurable tenant settings from sys_admin', () => {
    expect(
      calculateOccupancyExtraMinutes({
        occupantCount: 5,
        petCount: 1,
        settings: { baselineOccupants: 1, extraMinutesPerOccupant: 8, extraMinutesPerPet: 15 },
      }),
    ).toBe(47); // (5-1)*8 + 1*15 = 32 + 15
  });
});
