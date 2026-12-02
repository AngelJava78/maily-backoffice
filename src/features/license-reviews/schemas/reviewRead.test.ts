import { describe, expect, it } from 'vitest';

import { reviewReadSchema } from './reviewRead';

const maily = { kind: 'maily', organization_id: null, organization_name: null };

describe('reviewReadSchema (contrato 015, data-model §4)', () => {
  it('reads a verification of Maily', () => {
    expect(
      reviewReadSchema.parse({
        scope: maily,
        status: 'verified',
        reason: null,
        license: '1234567',
        reviewed_at: '2026-12-01T09:00:00Z',
      }),
    ).toEqual({
      status: 'verified',
      reason: null,
      license: '1234567',
      reviewedAt: '2026-12-01T09:00:00Z',
    });
  });

  it('reads a rejection with its reason', () => {
    expect(
      reviewReadSchema.parse({
        scope: maily,
        status: 'rejected',
        reason: 'La constancia no muestra esta cédula',
        license: '1234567',
        reviewed_at: '2026-12-01T09:00:00Z',
      }),
    ).toMatchObject({ status: 'rejected', reason: 'La constancia no muestra esta cédula' });
  });

  it('rejects a review of another scope: the Backoffice only reviews on behalf of Maily', () => {
    expect(
      reviewReadSchema.safeParse({
        scope: {
          kind: 'organization',
          organization_id: '4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a',
          organization_name: 'Grupo Neptuno',
        },
        status: 'verified',
        reason: null,
        license: '1234567',
        reviewed_at: '2026-12-01T09:00:00Z',
      }).success,
    ).toBe(false);
  });

  it('rejects an unknown status', () => {
    expect(
      reviewReadSchema.safeParse({
        scope: maily,
        status: 'pending',
        reason: null,
        license: '1234567',
        reviewed_at: '2026-12-01T09:00:00Z',
      }).success,
    ).toBe(false);
  });
});
