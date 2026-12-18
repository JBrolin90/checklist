import { describe, expect, it } from 'vitest';
import { classifyHemsCustomerType } from './mappers.js';

describe('classifyHemsCustomerType', () => {
  it('classifies Swedish company legal entity suffixes as company without false positives', () => {
    expect(classifyHemsCustomerType({ nameCandidates: ['Nordic Tech AB'] })).toBe('company');
    expect(classifyHemsCustomerType({ nameCandidates: ['BRF Solbacken'] })).toBe('company');
    expect(classifyHemsCustomerType({ nameCandidates: ['Norr HB'] })).toBe('company');
    expect(classifyHemsCustomerType({ nameCandidates: ['Syd KB'] })).toBe('company');
    expect(classifyHemsCustomerType({ nameCandidates: ['Exempel Ek. för.'] })).toBe('company');
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Firma AB'],
        customerRut: true,
        totalBookings: 4,
        hasRutOrRotBooking: true,
      }),
    ).toBe('company');
  });

  it('uses Customers.RUT and Schedules RUT/ROT history signals', () => {
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Jakob Svensson'],
        totalBookings: 10,
        hasRutOrRotBooking: true,
      }),
    ).toBe('private');
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Babar Ali'],
        totalBookings: 5,
        hasRutOrRotBooking: false,
      }),
    ).toBe('company');
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Anna Berg'],
        customerRut: true,
        totalBookings: 0,
        hasRutOrRotBooking: 0,
      }),
    ).toBe('private');
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Fastighetsgruppen'],
        customerRut: false,
        totalBookings: 0,
        hasRutOrRotBooking: 0,
      }),
    ).toBe('company');
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Anna Berg'],
        totalBookings: 0,
        hasRutOrRotBooking: null,
      }),
    ).toBeNull();
  });
});
