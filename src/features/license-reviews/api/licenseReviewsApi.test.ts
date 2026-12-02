import { describe, expect, it } from 'vitest';

import { createClinicsClient } from '@/test/clinicsClient';
import {
  createLicenseReviewsMock,
  credentialIdOf,
  defaultPeople,
  INDIVIDUAL_CLINIC_ID,
  makePendingPeople,
  NOT_PDF_BYTES,
  personIdOf,
  UNAM,
} from '@/test/handlers/licenseReviews';
import { createUsersDirectoryMock } from '@/test/handlers/usersDirectory';

import {
  CertificateNotPdfError,
  getLicenseCertificate,
  getPendingReviews,
  getReviewedProfile,
  rejectCredential,
  verifyCredential,
  withdrawMailyReview,
  type ReviewableCredential,
} from './licenseReviewsApi';

const ALL = ['staff_reviews:read', 'staff_reviews:write', 'staff_reviews:delete'];

function setup(initial = defaultPeople()) {
  const directory = createUsersDirectoryMock();
  for (const permission of ALL) {
    directory.grant('Administrator', permission);
  }
  const clinics = createLicenseReviewsMock({ directory, initial });
  return { clinics, client: createClinicsClient().client };
}

const person = { userId: personIdOf(1), clinicId: INDIVIDUAL_CLINIC_ID };

function credential(overrides: Partial<ReviewableCredential> = {}): ReviewableCredential {
  return {
    credentialId: credentialIdOf(1),
    license: '1234567',
    institution: { id: UNAM.id, name: UNAM.name, shortName: UNAM.shortName },
    ...overrides,
  };
}

describe('getPendingReviews (consumo §1)', () => {
  it('asks for the page with page and limit and gives the domain model', async () => {
    const { clinics, client } = setup({ people: makePendingPeople(30) });

    const page = await getPendingReviews(client, { page: 2, pageSize: 25 });

    expect(clinics.requestsTo('GET', '/api/v1/professional-reviews/pending')[0]?.search).toBe(
      '?page=2&limit=25',
    );
    expect(page).toMatchObject({ total: 30, page: 2, pageSize: 25 });
    expect(page.items.map((item) => item.userId)).toEqual([26, 27, 28, 29, 30].map(personIdOf));
  });
});

describe('getReviewedProfile (consumo §2)', () => {
  it('reads the person with the clinic of the inbox', async () => {
    const { clinics, client } = setup();

    const profile = await getReviewedProfile(client, person);

    expect(clinics.requests[0]?.search).toBe(`?clinic_id=${INDIVIDUAL_CLINIC_ID}`);
    expect(profile.credentials.map((item) => item.credentialId)).toEqual([
      credentialIdOf(1),
      credentialIdOf(2),
      credentialIdOf(3),
    ]);
  });
});

describe('getLicenseCertificate (consumo §3, research D3)', () => {
  it('gives the file as a PDF typed by the Backoffice', async () => {
    const { clinics, client } = setup();

    const certificate = await getLicenseCertificate(client, person);

    expect(clinics.requests[0]?.path).toBe(
      `/api/v1/professional-profiles/${personIdOf(1)}/license-certificate`,
    );
    expect(certificate.file.type).toBe('application/pdf');
    expect(await certificate.file.slice(0, 5).text()).toBe('%PDF-');
  });

  it('refuses a file whose content is not a PDF, even if it says so (FR-010)', async () => {
    const { clinics, client } = setup();
    clinics.setCertificate(personIdOf(1), {
      uploadedAt: '2026-11-12T16:30:00Z',
      bytes: NOT_PDF_BYTES,
      contentType: 'application/pdf',
    });

    await expect(getLicenseCertificate(client, person)).rejects.toBeInstanceOf(
      CertificateNotPdfError,
    );
  });

  it('refuses a file of another media type as a contract failure', async () => {
    const { clinics, client } = setup();
    clinics.setCertificate(personIdOf(1), {
      uploadedAt: '2026-11-12T16:30:00Z',
      bytes: new TextEncoder().encode('%PDF-1.7'),
      contentType: 'text/html',
    });

    await expect(getLicenseCertificate(client, person)).rejects.toMatchObject({ kind: 'contract' });
  });
});

describe('verifyCredential and rejectCredential (consumo §4)', () => {
  it('sends the license and the institution of the catalog that were seen', async () => {
    const { clinics, client } = setup();

    const review = await verifyCredential(client, { ...person, credential: credential() });

    expect(clinics.requestsTo('PUT', /maily-review$/)[0]?.body).toEqual({
      status: 'verified',
      license: '1234567',
      reason: null,
      institution_id: UNAM.id,
      institution_name: null,
    });
    expect(review).toMatchObject({ status: 'verified', license: '1234567' });
  });

  it('sends an institution written by hand as its name', async () => {
    const { clinics, client } = setup();
    const written = credential({
      credentialId: credentialIdOf(2),
      license: 'AB-1234',
      institution: { id: null, name: 'Hospital Infantil de México', shortName: null },
    });

    await verifyCredential(client, { ...person, credential: written });

    expect(clinics.requestsTo('PUT', /maily-review$/)[0]?.body).toMatchObject({
      institution_id: null,
      institution_name: 'Hospital Infantil de México',
    });
  });

  it('sends both institutions as null when the credential has none', async () => {
    const { clinics, client } = setup();

    await verifyCredential(client, {
      ...person,
      credential: credential({ institution: null }),
    }).catch(() => undefined);

    expect(clinics.requestsTo('PUT', /maily-review$/)[0]?.body).toMatchObject({
      institution_id: null,
      institution_name: null,
    });
  });

  it('rejects with the reason trimmed', async () => {
    const { clinics, client } = setup();

    const review = await rejectCredential(
      client,
      { ...person, credential: credential() },
      '  La constancia no muestra esta cédula  ',
    );

    expect(clinics.requestsTo('PUT', /maily-review$/)[0]?.body).toMatchObject({
      status: 'rejected',
      reason: 'La constancia no muestra esta cédula',
    });
    expect(review).toMatchObject({
      status: 'rejected',
      reason: 'La constancia no muestra esta cédula',
    });
  });

  it('lets the 409 of a license that changed reach the caller', async () => {
    const { client } = setup();

    await expect(
      verifyCredential(client, { ...person, credential: credential({ license: '9999999' }) }),
    ).rejects.toMatchObject({ status: 409, code: 'request_in_progress' });
  });
});

describe('withdrawMailyReview (consumo §5)', () => {
  it('withdraws with DELETE and accepts the 204', async () => {
    const { clinics, client } = setup();
    await verifyCredential(client, { ...person, credential: credential() });

    await withdrawMailyReview(client, { ...person, credentialId: credentialIdOf(1) });

    expect(clinics.requestsTo('DELETE', /maily-review$/)[0]?.search).toBe(
      `?clinic_id=${INDIVIDUAL_CLINIC_ID}`,
    );
    expect(clinics.state.reviews()).toEqual([]);
  });
});
