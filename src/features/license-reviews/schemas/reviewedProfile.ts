import { z } from 'zod';

import { credentialKindSchema, dateTimeSchema, reviewScopeSchema } from './shared';

/** The institution of a credential: of the catalog (with id) or written by hand (`id` null). */
const institutionSchema = z
  .object({
    id: z.uuid().nullable(),
    name: z.string().min(1),
    short_name: z.string().nullable(),
  })
  .transform((dto) => ({ id: dto.id, name: dto.name, shortName: dto.short_name }));

/** The verification that counts in the clinic of the request (contract 015, research R6). */
const verificationSchema = z
  .object({ scope: reviewScopeSchema, verified_at: dateTimeSchema })
  .transform((dto) => ({ scope: dto.scope, verifiedAt: dto.verified_at }));

/**
 * A credential as the clinic reads it (`CredentialRead` of 014 plus `verification` of 015). The
 * field `verification` must be there, even if null: without it the service lacks the 015 and its
 * states would be wrong (research D8). Its dates of creation and change are not used.
 */
const credentialSchema = z
  .object({
    id: z.uuid(),
    kind: credentialKindSchema,
    name: z.string().nullable(),
    license: z.string().min(1).nullable(),
    institution: institutionSchema.nullable(),
    is_primary: z.boolean(),
    verification: verificationSchema.nullable(),
  })
  .transform((dto) => ({
    credentialId: dto.id,
    kind: dto.kind,
    name: dto.name,
    license: dto.license,
    institution: dto.institution,
    isPrimary: dto.is_primary,
    verification: dto.verification,
  }));

/**
 * The person as `GET /professional-profiles/{user_id}?clinic_id=` gives it (data-model §2): the
 * degrees first and then the specialties, each group in its order. The photo (a signed URL) and the
 * institutions of the prescription are never read.
 */
export const reviewedProfileSchema = z
  .object({
    user_id: z.uuid(),
    degrees: z.array(credentialSchema),
    specialties: z.array(credentialSchema),
  })
  .transform((dto) => ({
    userId: dto.user_id,
    credentials: [...dto.degrees, ...dto.specialties],
  }));

export type ReviewedProfile = z.output<typeof reviewedProfileSchema>;
export type ReviewCredential = ReviewedProfile['credentials'][number];
