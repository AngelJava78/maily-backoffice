import type { LicenseReviewCapabilities } from '@/features/license-reviews';

import { can } from './permissions';

interface ReviewerAccess {
  readonly permissions: ReadonlySet<string>;
  readonly user: { readonly id: string };
}

/**
 * What the operator may do in «Revisión de cédulas» (spec 029, FR-002 and FR-003). Every decision
 * goes through `can()`, which already requires `staff_reviews:read` before any other action:
 * verifying and rejecting need `staff_reviews:write` and withdrawing `staff_reviews:delete`.
 */
export function getLicenseReviewCapabilities(access: ReviewerAccess): LicenseReviewCapabilities {
  return {
    canReview: can(access, { resource: 'staff_reviews', action: 'write' }),
    canWithdraw: can(access, { resource: 'staff_reviews', action: 'delete' }),
    operatorUserId: access.user.id,
  };
}
