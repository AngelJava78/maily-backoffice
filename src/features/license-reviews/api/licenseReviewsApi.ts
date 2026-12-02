import { z } from 'zod';

import type { HttpClient } from '@/shared/api/httpClient';

import { pendingReviewsPageSchema, type PendingReviewsPage } from '../schemas/pendingReviews';
import { reviewReadSchema, type ReviewRead } from '../schemas/reviewRead';
import {
  reviewedProfileSchema,
  type ReviewCredential,
  type ReviewedProfile,
} from '../schemas/reviewedProfile';

/**
 * The operations of mailySoft-clinicas that «Revisión de cédulas» uses
 * (contracts/license-reviews-consumption.md). The paths of the API stay in this layer, so a change
 * of contract does not reach the components.
 */
export const PENDING_REVIEWS_PATH = '/api/v1/professional-reviews/pending';

const profilePath = (userId: string): string => `/api/v1/professional-profiles/${userId}`;
const certificatePath = (userId: string): string => `${profilePath(userId)}/license-certificate`;
const mailyReviewPath = (userId: string, credentialId: string): string =>
  `${profilePath(userId)}/credentials/${credentialId}/maily-review`;

interface Cancellable {
  readonly signal?: AbortSignal;
}

/** A person of the inbox and the clinic where they are active, which every operation names. */
export interface PersonInClinic {
  readonly userId: string;
  readonly clinicId: string;
}

/** What a review sends of a credential: the license and the institution as they are on screen. */
export interface ReviewableCredential {
  readonly credentialId: string;
  readonly license: string;
  readonly institution: ReviewCredential['institution'];
}

/** The certificate, typed `application/pdf` by the Backoffice itself (research D3, D4). */
export interface LicenseCertificate {
  readonly file: Blob;
}

/** What the service handed as the certificate does not start as a PDF (FR-010). */
export class CertificateNotPdfError extends Error {
  constructor() {
    super('The certificate is not a PDF');
    this.name = 'CertificateNotPdfError';
  }
}

const PDF_SIGNATURE = '%PDF-';

/** §1: a page of the inbox, in the order of the service. The service calls the page size `limit`. */
export function getPendingReviews(
  client: HttpClient,
  { page, pageSize }: { readonly page: number; readonly pageSize: number },
  { signal }: Cancellable = {},
): Promise<PendingReviewsPage> {
  return client.get(PENDING_REVIEWS_PATH, {
    schema: pendingReviewsPageSchema,
    query: { page, limit: pageSize },
    signal,
  });
}

/** §2: the person as the clinic of the inbox reads them, with the verification that counts there. */
export function getReviewedProfile(
  client: HttpClient,
  { userId, clinicId }: PersonInClinic,
  { signal }: Cancellable = {},
): Promise<ReviewedProfile> {
  return client.get(profilePath(userId), {
    schema: reviewedProfileSchema,
    query: { clinic_id: clinicId },
    signal,
  });
}

/**
 * §3: the certificate. Its media type is checked by the client, and its first bytes here: a file
 * that does not start as a PDF is never shown, because an address `blob:` has the origin of the
 * Backoffice (research D4). The file is typed again by the Backoffice, never by the service.
 */
export async function getLicenseCertificate(
  client: HttpClient,
  { userId, clinicId }: PersonInClinic,
  { signal }: Cancellable = {},
): Promise<LicenseCertificate> {
  const { blob } = await client.getBinary(certificatePath(userId), {
    accept: 'application/pdf',
    query: { clinic_id: clinicId },
    signal,
  });
  const head = await blob.slice(0, PDF_SIGNATURE.length).text();
  if (head !== PDF_SIGNATURE) {
    throw new CertificateNotPdfError();
  }
  return { file: new Blob([blob], { type: 'application/pdf' }) };
}

/**
 * The body of a review (§4): the license and the institution that Soporte saw, so the service
 * refuses with a 409 if either changed meanwhile. Both institutions are always sent, `null` when
 * they do not apply.
 */
function reviewBody(
  credential: ReviewableCredential,
  decision:
    { readonly status: 'verified' } | { readonly status: 'rejected'; readonly reason: string },
) {
  const { institution } = credential;
  return {
    status: decision.status,
    license: credential.license,
    reason: decision.status === 'rejected' ? decision.reason.trim() : null,
    institution_id: institution?.id ?? null,
    institution_name: institution !== null && institution.id === null ? institution.name : null,
  };
}

function putMailyReview(
  client: HttpClient,
  { userId, clinicId, credential }: PersonInClinic & { readonly credential: ReviewableCredential },
  decision: Parameters<typeof reviewBody>[1],
): Promise<ReviewRead> {
  return client.request({
    method: 'PUT',
    path: mailyReviewPath(userId, credential.credentialId),
    query: { clinic_id: clinicId },
    body: reviewBody(credential, decision),
    schema: reviewReadSchema,
  });
}

/** §4: verifies the license on behalf of Maily: it counts in every clinic. */
export function verifyCredential(
  client: HttpClient,
  target: PersonInClinic & { readonly credential: ReviewableCredential },
): Promise<ReviewRead> {
  return putMailyReview(client, target, { status: 'verified' });
}

/** §4: rejects the license on behalf of Maily, with a reason the person reads in «Mi perfil». */
export function rejectCredential(
  client: HttpClient,
  target: PersonInClinic & { readonly credential: ReviewableCredential },
  reason: string,
): Promise<ReviewRead> {
  return putMailyReview(client, target, { status: 'rejected', reason });
}

/** §5: withdraws the review of Maily of a credential; 204 also when there was none. */
export async function withdrawMailyReview(
  client: HttpClient,
  { userId, clinicId, credentialId }: PersonInClinic & { readonly credentialId: string },
): Promise<void> {
  await client.request({
    method: 'DELETE',
    path: mailyReviewPath(userId, credentialId),
    query: { clinic_id: clinicId },
    schema: z.undefined(),
  });
}
