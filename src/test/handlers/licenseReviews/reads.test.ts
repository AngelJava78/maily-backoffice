import { describe, expect, it } from 'vitest';

import { callClinics, clinicsUrl } from '@/test/clinicsClient';

import { createUsersDirectoryMock } from '../usersDirectory';
import { ADMIN_SUB } from '../usersDirectory/seed';
import {
  BUSINESS_CLINIC_ID,
  BUSINESS_ORGANIZATION_ID,
  businessMembership,
  createLicenseReviewsMock,
  credentialIdOf,
  defaultPeople,
  individualMembership,
  INDIVIDUAL_CLINIC_ID,
  makePendingPeople,
  NOT_PDF_BYTES,
  personIdOf,
  simCredential,
  simPerson,
} from './index';

const PENDING = '/api/v1/professional-reviews/pending';

function setup(initial = defaultPeople(), grant: readonly string[] = ['staff_reviews:read']) {
  const directory = createUsersDirectoryMock();
  for (const permission of grant) {
    directory.grant('Administrator', permission);
  }
  return { directory, clinics: createLicenseReviewsMock({ directory, initial }) };
}

function idsOf(body: unknown): unknown {
  if (
    typeof body !== 'object' ||
    body === null ||
    !('items' in body) ||
    !Array.isArray(body.items)
  ) {
    return undefined;
  }
  return body.items.map((item: unknown) =>
    typeof item === 'object' && item !== null && 'user_id' in item ? item.user_id : undefined,
  );
}

describe('GET /api/v1/professional-reviews/pending (contrato 015)', () => {
  it('lists who has a certificate and pending licenses, the oldest certificate first', async () => {
    setup();

    const answer = await callClinics(PENDING);

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      items: [
        {
          user_id: personIdOf(1),
          first_name: 'Ana',
          paternal_last_name: 'López',
          maternal_last_name: 'Ruiz',
          clinic_id: INDIVIDUAL_CLINIC_ID,
          license_certificate_uploaded_at: '2026-11-12T16:30:00Z',
          pending: [
            {
              credential_id: credentialIdOf(1),
              kind: 'degree',
              name: 'Médico Cirujano',
              license: '1234567',
            },
            {
              credential_id: credentialIdOf(2),
              kind: 'specialty',
              name: 'Pediatría',
              license: 'AB-1234',
            },
          ],
        },
        expect.objectContaining({ user_id: personIdOf(2) }),
      ],
      total: 2,
      page: 1,
      limit: 20,
    });
  });

  it('leaves out who is only in plan Empresarial and names the Individual clinic of who is in both', async () => {
    setup({
      people: [
        simPerson({ userId: personIdOf(1), memberships: [businessMembership()] }),
        simPerson({
          userId: personIdOf(2),
          credentials: [simCredential({ id: credentialIdOf(20) })],
          memberships: [businessMembership(), individualMembership()],
        }),
      ],
    });

    const answer = await callClinics(PENDING);

    expect(idsOf(answer.body)).toEqual([personIdOf(2)]);
    expect(answer.body).toMatchObject({ items: [{ clinic_id: INDIVIDUAL_CLINIC_ID }] });
  });

  it('takes a license out once Maily reviewed it, and the person once nothing is left', async () => {
    const { clinics } = setup();
    clinics.state.putMailyReview(credentialIdOf(4), {
      status: 'rejected',
      reason: 'No coincide',
      license: '7654321',
    });
    clinics.state.putMailyReview(credentialIdOf(1), {
      status: 'verified',
      reason: null,
      license: '1234567',
    });

    const answer = await callClinics(PENDING);

    expect(idsOf(answer.body)).toEqual([personIdOf(1)]);
    expect(answer.body).toMatchObject({
      items: [{ pending: [{ credential_id: credentialIdOf(2) }] }],
      total: 1,
    });
  });

  it('pages with page and limit, from 1 to 100', async () => {
    setup({ people: makePendingPeople(30) });

    const second = await callClinics(`${PENDING}?page=2&limit=25`);

    expect(second.body).toMatchObject({ total: 30, page: 2, limit: 25 });
    expect(idsOf(second.body)).toEqual([26, 27, 28, 29, 30].map(personIdOf));
    expect((await callClinics(`${PENDING}?limit=101`)).status).toBe(422);
    expect((await callClinics(`${PENDING}?page=0`)).status).toBe(422);
  });

  it('answers 503 when maily-system-api does not tell the plans', async () => {
    const { clinics } = setup();
    clinics.plansUnavailable();

    const answer = await callClinics(PENDING);

    expect(answer.status).toBe(503);
    expect(answer.body).toMatchObject({ code: 'dependency_unavailable' });
  });

  it('refuses whoever lacks staff_reviews:read', async () => {
    setup(defaultPeople(), []);

    expect((await callClinics(PENDING)).status).toBe(403);
    expect((await callClinics(PENDING, { sub: null })).status).toBe(401);
  });
});

describe('GET /api/v1/professional-profiles/{user_id} (contrato 014, con verification de la 015)', () => {
  const path = (userId: string, clinicId = INDIVIDUAL_CLINIC_ID) =>
    `/api/v1/professional-profiles/${userId}?clinic_id=${clinicId}`;

  it('gives the degrees and the specialties with their institution and the verification that counts', async () => {
    const { clinics } = setup();
    clinics.state.putMailyReview(credentialIdOf(1), {
      status: 'verified',
      reason: null,
      license: '1234567',
    });

    const answer = await callClinics(path(personIdOf(1)));

    expect(answer.status).toBe(200);
    expect(answer.body).toMatchObject({
      user_id: personIdOf(1),
      degrees: [
        {
          id: credentialIdOf(1),
          institution: { name: 'Universidad Nacional Autónoma de México', short_name: 'UNAM' },
          verification: {
            scope: { kind: 'maily', organization_id: null },
            verified_at: clinics.state.reviews()[0]?.reviewedAt,
          },
        },
      ],
      specialties: [
        { id: credentialIdOf(2), institution: { id: null }, verification: null },
        { id: credentialIdOf(3), license: null, institution: null, verification: null },
      ],
      photo_url: null,
    });
  });

  it('does not count a rejection, nor a verification of an organization of another clinic', async () => {
    const { clinics } = setup();
    clinics.state.putMailyReview(credentialIdOf(1), {
      status: 'rejected',
      reason: 'No coincide',
      license: '1234567',
    });
    clinics.addReview({
      credentialId: credentialIdOf(2),
      scope: {
        kind: 'organization',
        organizationId: BUSINESS_ORGANIZATION_ID,
        organizationName: 'Grupo Neptuno',
      },
      status: 'verified',
      reason: null,
      license: 'AB-1234',
      reviewedAt: '2026-11-20T09:00:00.000Z',
    });

    const answer = await callClinics(path(personIdOf(1)));

    expect(answer.body).toMatchObject({
      degrees: [{ verification: null }],
      specialties: [{ verification: null }, { verification: null }],
    });
  });

  it('answers 404 for a person not active in the clinic, and 422 without a clinic', async () => {
    setup();

    expect((await callClinics(path(personIdOf(1), BUSINESS_CLINIC_ID))).status).toBe(404);
    expect((await callClinics(path(personIdOf(9)))).status).toBe(404);
    expect((await callClinics(`/api/v1/professional-profiles/${personIdOf(1)}`)).status).toBe(422);
  });
});

describe('GET /api/v1/professional-profiles/{user_id}/license-certificate (contrato 015)', () => {
  const path = (userId: string) =>
    `/api/v1/professional-profiles/${userId}/license-certificate?clinic_id=${INDIVIDUAL_CLINIC_ID}`;

  it('hands the file itself as a PDF, without cache', async () => {
    setup();

    const response = await fetch(clinicsUrl(path(personIdOf(1))), {
      headers: { Authorization: `Bearer test-token:${ADMIN_SUB}` },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await response.text()).startsWith('%PDF-')).toBe(true);
  });

  it('can hand a file that is not a PDF, for the tests of FR-010', async () => {
    const { clinics } = setup();
    clinics.setCertificate(personIdOf(1), {
      uploadedAt: '2026-11-12T16:30:00Z',
      bytes: NOT_PDF_BYTES,
      contentType: 'application/pdf',
    });

    const answer = await callClinics(path(personIdOf(1)));

    expect(answer.status).toBe(200);
    expect(String(answer.body).startsWith('%PDF-')).toBe(false);
  });

  it('answers 404 without a certificate', async () => {
    setup();

    expect((await callClinics(path(personIdOf(3)))).status).toBe(404);
  });
});
