import { z } from 'zod';

import { formatPersonName } from '../policy/formatPersonName';

import { credentialKindSchema, dateTimeSchema } from './shared';

/** A license of the person that Maily has neither verified nor rejected (contract 015). */
const pendingCredentialSchema = z
  .object({
    credential_id: z.uuid(),
    kind: credentialKindSchema,
    name: z.string().nullable(),
    license: z.string().min(1),
  })
  .transform((dto) => ({
    credentialId: dto.credential_id,
    kind: dto.kind,
    name: dto.name,
    license: dto.license,
  }));

/**
 * A person of the inbox (`PendingReviewItem`): who, the clinic where they are active (every
 * operation on them names it, principle III of mailySoft-clinicas), since when they have their
 * certificate and which licenses wait for a review. A person without pending licenses or a field
 * out of contract makes the whole page fail: the inbox is for deciding, never shown half right.
 */
const pendingPersonSchema = z
  .object({
    user_id: z.uuid(),
    first_name: z.string().nullable(),
    paternal_last_name: z.string().nullable(),
    maternal_last_name: z.string().nullable(),
    clinic_id: z.uuid(),
    license_certificate_uploaded_at: dateTimeSchema,
    pending: z.array(pendingCredentialSchema).min(1),
  })
  .transform((dto) => ({
    userId: dto.user_id,
    fullName: formatPersonName([dto.first_name, dto.paternal_last_name, dto.maternal_last_name]),
    clinicId: dto.clinic_id,
    certificateUploadedAt: dto.license_certificate_uploaded_at,
    pending: dto.pending,
  }));

/**
 * A page of `GET /professional-reviews/pending` (contract 015), in the order of the service. The
 * service calls the page size `limit` (1 to 100); the Backoffice, `pageSize` (data-model §1).
 */
export const pendingReviewsPageSchema = z
  .object({
    items: z.array(pendingPersonSchema),
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    limit: z.number().int().min(1).max(100),
  })
  .transform((dto) => ({
    items: dto.items,
    total: dto.total,
    page: dto.page,
    pageSize: dto.limit,
  }));

export type PendingReviewsPage = z.output<typeof pendingReviewsPageSchema>;
export type PendingPerson = PendingReviewsPage['items'][number];
export type PendingCredential = PendingPerson['pending'][number];
