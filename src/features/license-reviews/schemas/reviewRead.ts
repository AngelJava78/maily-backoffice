import { z } from 'zod';

import { dateTimeSchema } from './shared';

/**
 * The answer of `PUT …/maily-review` (`ReviewRead` of contract 015). The Backoffice only reviews on
 * behalf of Maily, so a review of another scope breaks the contract. It is used only to tell what
 * happened (data-model §4).
 */
export const reviewReadSchema = z
  .object({
    scope: z.object({
      kind: z.literal('maily'),
      organization_id: z.null(),
      organization_name: z.null(),
    }),
    status: z.enum(['verified', 'rejected']),
    reason: z.string().nullable(),
    license: z.string().min(1),
    reviewed_at: dateTimeSchema,
  })
  .transform((dto) => ({
    status: dto.status,
    reason: dto.reason,
    license: dto.license,
    reviewedAt: dto.reviewed_at,
  }));

export type ReviewRead = z.output<typeof reviewReadSchema>;
