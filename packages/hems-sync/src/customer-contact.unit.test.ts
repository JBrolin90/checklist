import { describe, expect, it } from 'vitest';
import { mapHemsCustomerRow } from './mappers.js';

describe('mapHemsCustomerRow contact fields', () => {
  it('maps lowercased email and trimmed phone from HEMS_Econ customer row', () => {
    const mapped = mapHemsCustomerRow(
      {
        ID: 42,
        FirstName: 'Anna',
        LastName: 'Lind',
        PopularName: null,
        Street: 'Storgatan',
        StreetNumber: '12',
        AptNr: null,
        Zip: '111 22',
        City: 'Stockholm',
        email: '  Anna.Lind@Example.SE  ',
        phone: '  070-123 45 67  ',
        PlanLabel: null,
        LatestWorkDate: new Date('2026-12-01T00:00:00Z'),
        CustomerRut: true,
        TotalBookings: 5,
        HasRutOrRotBooking: true,
      },
      new Date('2026-06-01T00:00:00Z').getTime(),
    );

    expect(mapped.customer.email).toBe('anna.lind@example.se');
    expect(mapped.customer.phone).toBe('070-123 45 67');
  });

  it('normalizes blank email/phone strings to null', () => {
    const mapped = mapHemsCustomerRow(
      {
        ID: 43,
        FirstName: 'Erik',
        LastName: 'Holm',
        PopularName: null,
        Street: null,
        StreetNumber: null,
        AptNr: null,
        Zip: null,
        City: null,
        email: '   ',
        phone: '',
        PlanLabel: null,
        LatestWorkDate: null,
      },
      new Date('2026-06-01T00:00:00Z').getTime(),
    );

    expect(mapped.customer.email).toBeNull();
    expect(mapped.customer.phone).toBeNull();
  });
});
