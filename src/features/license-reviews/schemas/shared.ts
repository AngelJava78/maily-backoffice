import { z } from 'zod';

/** Dates travel in ISO 8601 with their offset (constitution IV); they are formatted only on screen. */
export const dateTimeSchema = z.iso.datetime({ offset: true });

/** A credential of the person: a degree (carrera) or a specialty (contract 014). */
export const credentialKindSchema = z.enum(['degree', 'specialty']);

export type CredentialKind = z.output<typeof credentialKindSchema>;

/**
 * Who a review counts for (contract 015): Maily, in every clinic, or one organization, in its own.
 * The id of the organization is validated but not kept: the screens only show its name.
 */
export const reviewScopeSchema = z
  .object({
    kind: z.enum(['maily', 'organization']),
    organization_id: z.uuid().nullable(),
    organization_name: z.string().nullable(),
  })
  .transform((dto) => ({ kind: dto.kind, organizationName: dto.organization_name }));

export type ReviewScope = z.output<typeof reviewScopeSchema>;
