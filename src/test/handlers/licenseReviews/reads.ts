import { http, HttpResponse, type HttpHandler } from 'msw';

import { CLINICS_API_BASE_URL } from './baseUrl';
import type { Handle } from './handle';
import { clinicIdOf, integerOf, personIn } from './http';
import {
  ClinicsError,
  notFound,
  type LicenseReviewsModel,
  type SimCredential,
  type SimMembership,
  type SimScope,
} from './model';

const API = `${CLINICS_API_BASE_URL}/api/v1`;

function scopeDto(scope: SimScope) {
  return scope.kind === 'maily'
    ? { kind: 'maily', organization_id: null, organization_name: null }
    : {
        kind: 'organization',
        organization_id: scope.organizationId,
        organization_name: scope.organizationName,
      };
}

/** `CredentialRead` of 014 plus `verification` of 015: the one that counts in the clinic. */
function credentialDto(
  model: LicenseReviewsModel,
  credential: SimCredential,
  membership: SimMembership,
) {
  const verification = model.verificationIn(credential, membership);
  return {
    id: credential.id,
    kind: credential.kind,
    name: credential.name,
    license: credential.license,
    institution:
      credential.institution === null
        ? null
        : {
            id: credential.institution.id,
            name: credential.institution.name,
            short_name: credential.institution.shortName,
          },
    is_primary: credential.isPrimary,
    created_at: '2026-11-01T10:00:00Z',
    updated_at: null,
    verification:
      verification === undefined
        ? null
        : { scope: scopeDto(verification.scope), verified_at: verification.reviewedAt },
  };
}

/** The three readings of «Revisión de cédulas»: the inbox, the person and their certificate. */
export function readHandlers(model: LicenseReviewsModel, handle: Handle): HttpHandler[] {
  return [
    // The inbox (015): `secured("staff_reviews:read")`, without a clinic; it asks maily-system-api
    // for the type of each plan, and without it answers 503 (it fails closed).
    http.get(
      `${API}/professional-reviews/pending`,
      handle(['staff_reviews:read'], ({ request }) => {
        const page = integerOf(request, 'page', { min: 1, max: 100_000, fallback: 1 });
        const limit = integerOf(request, 'limit', { min: 1, max: 100, fallback: 20 });
        if (!model.plansAvailable) {
          throw new ClinicsError(
            503,
            'dependency_unavailable',
            'No se pudo consultar los planes por ahora. Inténtelo de nuevo más tarde.',
          );
        }
        const all = model.pending();
        const items = all
          .slice((page - 1) * limit, page * limit)
          .map(({ person, clinic, pending }) => ({
            user_id: person.userId,
            first_name: person.firstName,
            paternal_last_name: person.paternalLastName,
            maternal_last_name: person.maternalLastName,
            clinic_id: clinic.clinicId,
            license_certificate_uploaded_at: person.certificate?.uploadedAt,
            pending: pending.map((credential) => ({
              credential_id: credential.id,
              kind: credential.kind,
              name: credential.name,
              license: credential.license,
            })),
          }));
        return HttpResponse.json({ items, total: all.length, page, limit });
      }),
    ),

    // The person as the clinic reads them (014): `clinic_scoped(AnyOf(clinics:read, staff_reviews:read))`.
    http.get(
      `${API}/professional-profiles/:userId`,
      handle(['clinics:read', 'staff_reviews:read'], ({ request, params }) => {
        const clinicId = clinicIdOf(request);
        const { person, membership } = personIn(model, params.userId, clinicId);
        const dtos = (kind: SimCredential['kind']) =>
          person.credentials
            .filter((credential) => credential.kind === kind)
            .map((credential) => credentialDto(model, credential, membership));
        return HttpResponse.json({
          user_id: person.userId,
          degrees: dtos('degree'),
          specialties: dtos('specialty'),
          prescription_institutions: [],
          photo_url: null,
        });
      }),
    ),

    // The certificate of another person (015): `clinic_scoped(AnyOf(staff:update, staff_reviews:read))`,
    // the file itself, never a link, without cache.
    http.get(
      `${API}/professional-profiles/:userId/license-certificate`,
      handle(['staff:update', 'staff_reviews:read'], ({ request, params }) => {
        const clinicId = clinicIdOf(request);
        const { person } = personIn(model, params.userId, clinicId);
        if (person.certificate === null) {
          throw notFound();
        }
        return new HttpResponse(person.certificate.bytes, {
          headers: {
            'Content-Type': person.certificate.contentType,
            'Content-Disposition': 'attachment; filename="constancia.pdf"',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }),
    ),
  ];
}
