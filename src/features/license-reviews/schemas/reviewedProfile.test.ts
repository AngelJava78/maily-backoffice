import { describe, expect, it } from 'vitest';

import { reviewedProfileSchema } from './reviewedProfile';

const USER_ID = '7d1c2a50-8e9b-4f6a-9c3d-1e2f3a4b5c6d';
const DEGREE_ID = '9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f';
const SPECIALTY_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const INSTITUTION_ID = '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f';
const ORGANIZATION_ID = '4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a';

function credential(overrides: Record<string, unknown> = {}) {
  return {
    id: DEGREE_ID,
    kind: 'degree',
    name: 'Médico Cirujano',
    license: '1234567',
    institution: {
      id: INSTITUTION_ID,
      name: 'Universidad Nacional Autónoma de México',
      short_name: 'UNAM',
    },
    is_primary: true,
    created_at: '2026-11-01T10:00:00Z',
    updated_at: null,
    verification: null,
    ...overrides,
  };
}

function profile(overrides: Record<string, unknown> = {}) {
  return {
    user_id: USER_ID,
    degrees: [credential()],
    specialties: [],
    prescription_institutions: [],
    photo_url: 'https://storage.example.test/people/photo?sig=abc',
    ...overrides,
  };
}

describe('reviewedProfileSchema (contratos 014 y 015, data-model §2)', () => {
  it('puts the degrees first and then the specialties, each group in its order', () => {
    const parsed = reviewedProfileSchema.parse(
      profile({
        degrees: [credential()],
        specialties: [
          credential({
            id: SPECIALTY_ID,
            kind: 'specialty',
            name: 'Pediatría',
            license: 'AB-123',
            institution: { id: null, name: 'Hospital Infantil', short_name: null },
            is_primary: false,
          }),
        ],
      }),
    );

    expect(parsed).toEqual({
      userId: USER_ID,
      credentials: [
        {
          credentialId: DEGREE_ID,
          kind: 'degree',
          name: 'Médico Cirujano',
          license: '1234567',
          institution: {
            id: INSTITUTION_ID,
            name: 'Universidad Nacional Autónoma de México',
            shortName: 'UNAM',
          },
          isPrimary: true,
          verification: null,
        },
        {
          credentialId: SPECIALTY_ID,
          kind: 'specialty',
          name: 'Pediatría',
          license: 'AB-123',
          institution: { id: null, name: 'Hospital Infantil', shortName: null },
          isPrimary: false,
          verification: null,
        },
      ],
    });
  });

  it('keeps a credential without license nor institution', () => {
    const parsed = reviewedProfileSchema.parse(
      profile({ degrees: [credential({ license: null, institution: null, name: null })] }),
    );

    expect(parsed.credentials[0]).toMatchObject({ license: null, institution: null, name: null });
  });

  it('reads a verification of Maily and one of an organization', () => {
    const parsed = reviewedProfileSchema.parse(
      profile({
        degrees: [
          credential({
            verification: {
              scope: { kind: 'maily', organization_id: null, organization_name: null },
              verified_at: '2026-12-01T09:00:00Z',
            },
          }),
          credential({
            id: SPECIALTY_ID,
            verification: {
              scope: {
                kind: 'organization',
                organization_id: ORGANIZATION_ID,
                organization_name: 'Grupo Neptuno',
              },
              verified_at: '2026-11-20T09:00:00Z',
            },
          }),
        ],
      }),
    );

    expect(parsed.credentials.map((item) => item.verification)).toEqual([
      { scope: { kind: 'maily', organizationName: null }, verifiedAt: '2026-12-01T09:00:00Z' },
      {
        scope: { kind: 'organization', organizationName: 'Grupo Neptuno' },
        verifiedAt: '2026-11-20T09:00:00Z',
      },
    ]);
  });

  it('never carries the photo nor the institutions of the prescription to the domain', () => {
    const parsed = reviewedProfileSchema.parse(profile());

    expect(parsed).not.toHaveProperty('photoUrl');
    expect(parsed).not.toHaveProperty('photo_url');
    expect(parsed).not.toHaveProperty('prescriptionInstitutions');
  });

  it('rejects a credential without the field verification: mailySoft-clinicas without the 015 (research D8)', () => {
    const withoutVerification: Record<string, unknown> = credential();
    delete withoutVerification.verification;

    expect(
      reviewedProfileSchema.safeParse(profile({ degrees: [withoutVerification] })).success,
    ).toBe(false);
  });

  it.each([
    [
      'an unknown scope',
      {
        scope: { kind: 'platform', organization_id: null, organization_name: null },
        verified_at: '2026-12-01T09:00:00Z',
      },
    ],
    [
      'a verification without a date',
      { scope: { kind: 'maily', organization_id: null, organization_name: null } },
    ],
  ])('rejects %s', (_case, verification) => {
    expect(
      reviewedProfileSchema.safeParse(profile({ degrees: [credential({ verification })] })).success,
    ).toBe(false);
  });

  it('rejects an unknown kind of credential', () => {
    expect(
      reviewedProfileSchema.safeParse(profile({ degrees: [credential({ kind: 'thesis' })] }))
        .success,
    ).toBe(false);
  });
});
