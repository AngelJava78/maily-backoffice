import { describe, expect, it } from 'vitest';

import { callClinics } from '@/test/clinicsClient';

import { createUsersDirectoryMock } from '../usersDirectory';
import { ADMIN_ID } from '../usersDirectory/seed';
import {
  createLicenseReviewsMock,
  credentialIdOf,
  defaultPeople,
  INDIVIDUAL_CLINIC_ID,
  personIdOf,
  simCredential,
  simPerson,
  UNAM,
} from './index';

const ALL = ['staff_reviews:read', 'staff_reviews:write', 'staff_reviews:delete'];

function setup(grant: readonly string[] = ALL, initial = defaultPeople()) {
  const directory = createUsersDirectoryMock();
  for (const permission of grant) {
    directory.grant('Administrator', permission);
  }
  return createLicenseReviewsMock({ directory, initial });
}

const reviewPath = (userId = personIdOf(1), credentialId = credentialIdOf(1)) =>
  `/api/v1/professional-profiles/${userId}/credentials/${credentialId}/maily-review?clinic_id=${INDIVIDUAL_CLINIC_ID}`;

const verify = {
  status: 'verified',
  license: '1234567',
  reason: null,
  institution_id: UNAM.id,
  institution_name: null,
};

function put(body: unknown, path = reviewPath()) {
  return callClinics(path, { method: 'PUT', body });
}

describe('PUT …/maily-review (contrato 015)', () => {
  it('verifies the license that was seen and answers with the review of Maily', async () => {
    const clinics = setup();

    const answer = await put(verify);

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      scope: { kind: 'maily', organization_id: null, organization_name: null },
      status: 'verified',
      reason: null,
      license: '1234567',
      reviewed_at: clinics.state.reviews()[0]?.reviewedAt,
    });
    expect(clinics.state.reviews()).toEqual([
      expect.objectContaining({ credentialId: credentialIdOf(1), status: 'verified' }),
    ]);
  });

  it('rejects with a reason, and a later decision replaces the earlier one', async () => {
    const clinics = setup();
    await put(verify);

    const answer = await put({ ...verify, status: 'rejected', reason: '  No coincide  ' });

    expect(answer.body).toMatchObject({ status: 'rejected', reason: 'No coincide' });
    expect(clinics.state.reviews()).toHaveLength(1);
  });

  it('compares a written institution without case', async () => {
    setup();
    const path = reviewPath(personIdOf(1), credentialIdOf(2));

    const answer = await put(
      {
        status: 'verified',
        license: 'ab-1234',
        reason: null,
        institution_id: null,
        institution_name: 'HOSPITAL INFANTIL DE MÉXICO',
      },
      path,
    );

    expect(answer.status).toBe(200);
  });

  it.each([
    ['another license', { ...verify, license: '7654321' }],
    ['another institution', { ...verify, institution_id: null, institution_name: 'Otra' }],
    [
      'no institution, when the credential has one',
      { status: 'verified', license: '1234567', reason: null },
    ],
  ])('answers 409 with %s: the license or its institution changed', async (_case, body) => {
    setup();

    const answer = await put(body);

    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ code: 'request_in_progress' });
  });

  it.each([
    [
      'a rejection without a reason',
      { ...verify, status: 'rejected', reason: '   ' },
      'Escribe el motivo del rechazo.',
    ],
    [
      'a verification with a reason',
      { ...verify, reason: 'Sí' },
      'El motivo solo va con un rechazo.',
    ],
    [
      'a reason of 301 characters',
      { ...verify, status: 'rejected', reason: 'a'.repeat(301) },
      'El motivo puede tener hasta 300 caracteres.',
    ],
    [
      'both institutions',
      { ...verify, institution_name: 'UNAM' },
      'Elige la institución del catálogo o escríbela, no las dos.',
    ],
  ])(
    'refuses %s on the field body, as the validator of the model of Clínicas does',
    async (_case, body, message) => {
      setup();

      const answer = await put(body);

      expect(answer.status).toBe(422);
      expect(answer.body).toMatchObject({
        code: 'validation_error',
        errors: [{ field: 'body', message }],
      });
    },
  );

  it('refuses a field it does not know and a malformed license on their own fields', async () => {
    setup();

    expect((await put({ ...verify, clinic_id: INDIVIDUAL_CLINIC_ID })).body).toMatchObject({
      errors: [{ field: 'clinic_id' }],
    });
    expect((await put({ ...verify, license: '12' })).body).toMatchObject({
      errors: [{ field: 'license' }],
    });
  });

  it('answers 422 business_rule without a certificate, or for a credential without a license', async () => {
    const clinics = setup();
    clinics.setCertificate(personIdOf(1), null);

    expect((await put(verify)).body).toMatchObject({ code: 'business_rule' });

    clinics.setCertificate(personIdOf(1), {
      uploadedAt: '2026-11-12T16:30:00Z',
      bytes: new Uint8Array([37]),
      contentType: 'application/pdf',
    });
    const noLicense = await put(verify, reviewPath(personIdOf(1), credentialIdOf(3)));
    expect(noLicense).toMatchObject({ status: 422, body: { code: 'business_rule' } });
  });

  it('answers 404 for a credential of another person or a person not active in the clinic', async () => {
    const clinics = setup();

    expect((await put(verify, reviewPath(personIdOf(1), credentialIdOf(4)))).status).toBe(404);
    clinics.deactivate(personIdOf(1), INDIVIDUAL_CLINIC_ID);
    expect((await put(verify)).status).toBe(404);
  });

  it('refuses anybody reviewing their own licenses', async () => {
    setup(ALL, {
      people: [simPerson({ userId: ADMIN_ID, credentials: [simCredential()] })],
    });

    const answer = await put(verify, reviewPath(ADMIN_ID, credentialIdOf(1)));

    expect(answer.status).toBe(403);
  });

  it('needs staff_reviews:write', async () => {
    setup(['staff_reviews:read', 'staff_reviews:delete']);

    expect((await put(verify)).status).toBe(403);
  });
});

describe('DELETE …/maily-review (contrato 015)', () => {
  it('withdraws the review of Maily, and answers 204 also when there was none', async () => {
    const clinics = setup();
    await put(verify);

    expect((await callClinics(reviewPath(), { method: 'DELETE' })).status).toBe(204);
    expect(clinics.state.reviews()).toEqual([]);
    expect((await callClinics(reviewPath(), { method: 'DELETE' })).status).toBe(204);
  });

  it('needs staff_reviews:delete', async () => {
    setup(['staff_reviews:read', 'staff_reviews:write']);

    expect((await callClinics(reviewPath(), { method: 'DELETE' })).status).toBe(403);
  });
});

describe('what the person does meanwhile (contrato 015, FR-003 y FR-014)', () => {
  it('changing the license or the institution erases the reviews; changing only the name keeps them', async () => {
    const clinics = setup();
    await put(verify);

    clinics.changeCredential(personIdOf(1), credentialIdOf(1), { name: 'Medicina' });
    expect(clinics.state.reviews()).toHaveLength(1);

    clinics.changeCredential(personIdOf(1), credentialIdOf(1), { institution: null });
    expect(clinics.state.reviews()).toEqual([]);
  });

  it('a new certificate erases the rejections and keeps the verifications', async () => {
    const clinics = setup();
    await put(verify);
    await put(
      {
        status: 'rejected',
        license: '7654321',
        reason: 'No coincide',
        institution_id: UNAM.id,
        institution_name: null,
      },
      reviewPath(personIdOf(2), credentialIdOf(4)),
    );

    clinics.setCertificate(personIdOf(2), {
      uploadedAt: '2026-12-01T10:00:00Z',
      bytes: new Uint8Array([37]),
      contentType: 'application/pdf',
    });

    expect(clinics.state.reviews().map((review) => review.status)).toEqual(['verified']);
  });
});
