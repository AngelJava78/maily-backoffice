import { http, HttpResponse, type HttpHandler } from 'msw';

import type { Authorization } from './authorize';
import { CLINICS_API_BASE_URL } from './baseUrl';
import type { Handle } from './handle';
import { clinicIdOf, isUuid, personIn } from './http';
import {
  ClinicsError,
  institutionKey,
  notFound,
  validationError,
  type LicenseReviewsModel,
  type SimPerson,
} from './model';

const REVIEW_PATH = `${CLINICS_API_BASE_URL}/api/v1/professional-profiles/:userId/credentials/:credentialId/maily-review`;

const ALLOWED = new Set(['status', 'license', 'reason', 'institution_id', 'institution_name']);
const LICENSE = /^[A-Z0-9-]{4,20}$/;
const MAX_REASON = 300;

interface ReviewWrite {
  readonly status: 'verified' | 'rejected';
  readonly license: string;
  readonly reason: string | null;
  readonly institutionKey: string;
}

/**
 * `ReviewWrite` of 015 as mailySoft-clinicas validates it: each field on its own name, and the rules
 * that cross fields (the reason, the two institutions) on `body`, because they are checked by a
 * validator of the whole model (src/dtos/professional_credential.py), with their Spanish text.
 */
function parseReviewWrite(body: unknown): ReviewWrite {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw validationError([{ field: 'body', message: 'El cuerpo de la solicitud no es válido.' }]);
  }
  const entries: [string, unknown][] = Object.entries(body);
  const fields = new Map<string, unknown>(entries);
  const errors: { field: string; message: string }[] = [];
  for (const name of fields.keys()) {
    if (!ALLOWED.has(name)) {
      errors.push({ field: name, message: 'No se permite este campo.' });
    }
  }
  const status = fields.get('status');
  if (status !== 'verified' && status !== 'rejected') {
    errors.push({ field: 'status', message: 'El campo status no es válido.' });
  }
  const license = fields.get('license');
  const normalized = typeof license === 'string' ? license.trim().toUpperCase() : '';
  if (!LICENSE.test(normalized)) {
    errors.push({ field: 'license', message: 'El campo license no es válido.' });
  }
  const institutionId = fields.get('institution_id') ?? null;
  if (institutionId !== null && !isUuid(institutionId)) {
    errors.push({ field: 'institution_id', message: 'El campo institution_id no es válido.' });
  }
  const institutionName = fields.get('institution_name') ?? null;
  if (institutionName !== null && typeof institutionName !== 'string') {
    errors.push({ field: 'institution_name', message: 'El campo institution_name no es válido.' });
  }
  const rawReason = fields.get('reason') ?? null;
  if (rawReason !== null && typeof rawReason !== 'string') {
    errors.push({ field: 'reason', message: 'El campo reason no es válido.' });
  }
  if (errors.length > 0) {
    throw validationError(errors);
  }
  const reason = typeof rawReason === 'string' ? rawReason.trim() || null : null;
  const crossField = (message: string) => validationError([{ field: 'body', message }]);
  if (institutionId !== null && institutionName !== null) {
    throw crossField('Elige la institución del catálogo o escríbela, no las dos.');
  }
  if (status === 'rejected' && reason === null) {
    throw crossField('Escribe el motivo del rechazo.');
  }
  if (status === 'verified' && reason !== null) {
    throw crossField('El motivo solo va con un rechazo.');
  }
  if (reason !== null && Array.from(reason).length > MAX_REASON) {
    throw crossField('El motivo puede tener hasta 300 caracteres.');
  }
  return {
    status: status === 'rejected' ? 'rejected' : 'verified',
    license: normalized,
    reason,
    institutionKey: institutionKey(
      typeof institutionId === 'string'
        ? { id: institutionId, name: null }
        : typeof institutionName === 'string'
          ? { id: null, name: institutionName }
          : null,
    ),
  };
}

/** The person active in the clinic, the credential of that person, and nobody reviewing themself. */
function reviewTarget(
  model: LicenseReviewsModel,
  authorization: Authorization,
  context: {
    readonly request: Request;
    readonly params: Record<string, unknown>;
    readonly sub: string;
  },
): { readonly person: SimPerson; readonly credentialId: string } {
  const clinicId = clinicIdOf(context.request);
  const { person } = personIn(model, context.params.userId, clinicId);
  const credentialId = context.params.credentialId;
  if (!isUuid(credentialId) || model.credentialOf(person, credentialId) === undefined) {
    throw notFound();
  }
  if (authorization.userIdOf(context.sub) === person.userId) {
    throw new ClinicsError(
      403,
      'permission_denied',
      'No puedes verificar ni rechazar tu propia cédula.',
    );
  }
  return { person, credentialId };
}

/** Verify, reject (PUT) and withdraw (DELETE) a review on behalf of Maily (contract 015). */
export function reviewHandlers(
  model: LicenseReviewsModel,
  handle: Handle,
  authorization: Authorization,
): HttpHandler[] {
  return [
    http.put(
      REVIEW_PATH,
      handle(['staff_reviews:write'], (context) => {
        const write = parseReviewWrite(context.body);
        const { person, credentialId } = reviewTarget(model, authorization, context);
        const credential = model.credentialOf(person, credentialId);
        if (person.certificate === null) {
          throw new ClinicsError(
            422,
            'business_rule',
            'La persona aún no sube su constancia de situación profesional; sin ella no se puede revisar su cédula.',
          );
        }
        if (credential?.license === null || credential === undefined) {
          throw new ClinicsError(422, 'business_rule', 'La credencial no tiene cédula.');
        }
        if (
          write.license !== credential.license ||
          write.institutionKey !== institutionKey(credential.institution)
        ) {
          throw new ClinicsError(
            409,
            'request_in_progress',
            'La cédula o su institución cambiaron mientras la revisabas; vuelve a cargarla.',
          );
        }
        const saved = model.putMailyReview(credentialId, {
          status: write.status,
          reason: write.reason,
          license: write.license,
        });
        return HttpResponse.json({
          scope: { kind: 'maily', organization_id: null, organization_name: null },
          status: saved.status,
          reason: saved.reason,
          license: saved.license,
          reviewed_at: saved.reviewedAt,
        });
      }),
    ),
    http.delete(
      REVIEW_PATH,
      handle(['staff_reviews:delete'], (context) => {
        const { credentialId } = reviewTarget(model, authorization, context);
        model.deleteMailyReview(credentialId);
        return new HttpResponse(null, { status: 204 });
      }),
    ),
  ];
}
