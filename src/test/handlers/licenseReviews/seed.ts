import { uuidOf } from '../../ids';
import type {
  LicenseReviewsInitial,
  SimCertificate,
  SimCredential,
  SimMembership,
  SimPerson,
} from './model';

/** A tiny file that starts as a PDF does (`%PDF-`): what the certificate of the tests is. */
export const PDF_BYTES = new TextEncoder().encode('%PDF-1.7\n% Constancia simulada para pruebas\n');

/** A file that claims to be a PDF and is not: the Backoffice must never show it (FR-010). */
export const NOT_PDF_BYTES = new TextEncoder().encode('<html><body>no es un PDF</body></html>');

/** The clinic of plan Individual of the tests, of its own organization, and one of plan Empresarial. */
export const INDIVIDUAL_CLINIC_ID = uuidOf(501);
export const INDIVIDUAL_ORGANIZATION_ID = uuidOf(701);
export const BUSINESS_CLINIC_ID = uuidOf(502);
export const BUSINESS_ORGANIZATION_ID = uuidOf(702);

/** An institution of the catalog. */
export const UNAM = {
  id: uuidOf(901),
  name: 'Universidad Nacional Autónoma de México',
  shortName: 'UNAM',
} as const;

/** The id of the person number `number` of the tests. */
export const personIdOf = (number: number): string => uuidOf(100 + number);

/** The id of the credential number `number` of the tests. */
export const credentialIdOf = (number: number): string => uuidOf(1000 + number);

export function pdfCertificate(uploadedAt = '2026-11-12T16:30:00Z'): SimCertificate {
  return { uploadedAt, bytes: PDF_BYTES, contentType: 'application/pdf' };
}

export function simCredential(overrides: Partial<SimCredential> = {}): SimCredential {
  return {
    id: credentialIdOf(1),
    kind: 'degree',
    name: 'Médico Cirujano',
    license: '1234567',
    institution: UNAM,
    isPrimary: true,
    ...overrides,
  };
}

export function individualMembership(overrides: Partial<SimMembership> = {}): SimMembership {
  return {
    clinicId: INDIVIDUAL_CLINIC_ID,
    organizationId: INDIVIDUAL_ORGANIZATION_ID,
    organizationName: 'Consultorio de prueba',
    plan: 'individual',
    active: true,
    since: '2026-11-01T10:00:00Z',
    ...overrides,
  };
}

export function businessMembership(overrides: Partial<SimMembership> = {}): SimMembership {
  return {
    clinicId: BUSINESS_CLINIC_ID,
    organizationId: BUSINESS_ORGANIZATION_ID,
    organizationName: 'Grupo Neptuno',
    plan: 'business',
    active: true,
    since: '2026-10-01T10:00:00Z',
    ...overrides,
  };
}

/** A doctor of plan Individual with a certificate and one pending license, unless said otherwise. */
export function simPerson(overrides: Partial<SimPerson> = {}): SimPerson {
  return {
    userId: personIdOf(1),
    firstName: 'Ana',
    paternalLastName: 'López',
    maternalLastName: 'Ruiz',
    memberships: [individualMembership()],
    certificate: pdfCertificate(),
    credentials: [simCredential()],
    ...overrides,
  };
}

/**
 * `count` doctors waiting for a review, `Doctora Prueba 01` and so on, the first one with the oldest
 * certificate: the inbox lists them in this order.
 */
export function makePendingPeople(count: number, first = 1): SimPerson[] {
  return Array.from({ length: count }, (_, index) => {
    const number = first + index;
    const label = String(number).padStart(2, '0');
    const day = new Date(Date.parse('2026-10-01T09:00:00Z') + index * 86_400_000).toISOString();
    return simPerson({
      userId: personIdOf(number),
      firstName: 'Doctora',
      paternalLastName: `Prueba ${label}`,
      maternalLastName: null,
      certificate: pdfCertificate(day),
      credentials: [simCredential({ id: credentialIdOf(number * 10), license: `90000${label}` })],
    });
  });
}

/**
 * The inbox of the guide: Ana López Ruiz with a degree and two specialties (one without a license),
 * Berta Díaz with one pending license, and Carla Soto, who has no certificate and is not listed.
 */
export function defaultPeople(): LicenseReviewsInitial {
  return {
    people: [
      simPerson({
        credentials: [
          simCredential(),
          simCredential({
            id: credentialIdOf(2),
            kind: 'specialty',
            name: 'Pediatría',
            license: 'AB-1234',
            institution: { id: null, name: 'Hospital Infantil de México', shortName: null },
            isPrimary: false,
          }),
          simCredential({
            id: credentialIdOf(3),
            kind: 'specialty',
            name: 'Neonatología',
            license: null,
            institution: null,
            isPrimary: false,
          }),
        ],
      }),
      simPerson({
        userId: personIdOf(2),
        firstName: 'Berta',
        paternalLastName: 'Díaz',
        maternalLastName: null,
        certificate: pdfCertificate('2026-11-20T10:00:00Z'),
        credentials: [simCredential({ id: credentialIdOf(4), license: '7654321' })],
      }),
      simPerson({
        userId: personIdOf(3),
        firstName: 'Carla',
        paternalLastName: 'Soto',
        maternalLastName: null,
        certificate: null,
        credentials: [simCredential({ id: credentialIdOf(5), license: '5555555' })],
      }),
    ],
  };
}
