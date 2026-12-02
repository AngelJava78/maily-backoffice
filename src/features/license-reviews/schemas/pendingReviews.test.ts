import { describe, expect, it } from 'vitest';

import { pendingReviewsPageSchema } from './pendingReviews';

const USER_ID = '7d1c2a50-8e9b-4f6a-9c3d-1e2f3a4b5c6d';
const CLINIC_ID = '2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6e';
const CREDENTIAL_ID = '9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f';

function item(overrides: Record<string, unknown> = {}) {
  return {
    user_id: USER_ID,
    first_name: 'Ana',
    paternal_last_name: 'López',
    maternal_last_name: 'Ruiz',
    clinic_id: CLINIC_ID,
    license_certificate_uploaded_at: '2026-11-12T16:30:00Z',
    pending: [
      { credential_id: CREDENTIAL_ID, kind: 'degree', name: 'Médico Cirujano', license: '1234567' },
    ],
    ...overrides,
  };
}

function page(items: unknown[], overrides: Record<string, unknown> = {}) {
  return { items, total: items.length, page: 1, limit: 10, ...overrides };
}

describe('pendingReviewsPageSchema (contrato 015, data-model §1)', () => {
  it('turns the page of mailySoft-clinicas into the domain model', () => {
    expect(
      pendingReviewsPageSchema.parse(page([item()], { total: 31, page: 2, limit: 25 })),
    ).toEqual({
      items: [
        {
          userId: USER_ID,
          fullName: 'Ana López Ruiz',
          clinicId: CLINIC_ID,
          certificateUploadedAt: '2026-11-12T16:30:00Z',
          pending: [
            {
              credentialId: CREDENTIAL_ID,
              kind: 'degree',
              name: 'Médico Cirujano',
              license: '1234567',
            },
          ],
        },
      ],
      total: 31,
      page: 2,
      pageSize: 25,
    });
  });

  it('joins only the parts of the name that are there, without gaps', () => {
    const parsed = pendingReviewsPageSchema.parse(
      page([item({ first_name: ' Ana ', paternal_last_name: null, maternal_last_name: 'Ruiz' })]),
    );

    expect(parsed.items[0]?.fullName).toBe('Ana Ruiz');
  });

  it('gives no name when the person has none registered', () => {
    const parsed = pendingReviewsPageSchema.parse(
      page([item({ first_name: null, paternal_last_name: '  ', maternal_last_name: null })]),
    );

    expect(parsed.items[0]?.fullName).toBeNull();
  });

  it('keeps a credential without a name, for the screen to say so', () => {
    const parsed = pendingReviewsPageSchema.parse(
      page([
        item({
          pending: [
            { credential_id: CREDENTIAL_ID, kind: 'specialty', name: null, license: 'AB-123' },
          ],
        }),
      ]),
    );

    expect(parsed.items[0]?.pending).toEqual([
      { credentialId: CREDENTIAL_ID, kind: 'specialty', name: null, license: 'AB-123' },
    ]);
  });

  it('accepts an empty page', () => {
    expect(pendingReviewsPageSchema.parse(page([]))).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 10,
    });
  });

  it.each([
    [
      'an unknown kind of credential',
      item({
        pending: [{ credential_id: CREDENTIAL_ID, kind: 'thesis', name: null, license: '1234567' }],
      }),
    ],
    ['a person without pending licenses', item({ pending: [] })],
    ['a user id that is not a UUID', item({ user_id: '42' })],
    ['a clinic id that is not a UUID', item({ clinic_id: 'centro' })],
    [
      'a date without a time zone',
      item({ license_certificate_uploaded_at: '2026-11-12T16:30:00' }),
    ],
    [
      'a pending license without a number',
      item({
        pending: [{ credential_id: CREDENTIAL_ID, kind: 'degree', name: null, license: '' }],
      }),
    ],
    ['a missing clinic', item({ clinic_id: undefined })],
  ])('rejects %s (the inbox is for deciding: it is never shown half right)', (_case, broken) => {
    expect(pendingReviewsPageSchema.safeParse(page([broken])).success).toBe(false);
  });

  it('rejects a page out of the limits of mailySoft-clinicas', () => {
    expect(pendingReviewsPageSchema.safeParse(page([], { limit: 101 })).success).toBe(false);
    expect(pendingReviewsPageSchema.safeParse(page([], { page: 0 })).success).toBe(false);
    expect(pendingReviewsPageSchema.safeParse(page([], { total: -1 })).success).toBe(false);
  });
});
