/**
 * What the operator may do in «Revisión de cédulas» (feature 029, FR-002 and FR-003).
 * `features/auth` decides it with `can()` (the single place that knows the permissions,
 * constitution V) and the application hands the result to the screens; this feature never reads
 * permissions. mailySoft-clinicas is the real authority: it answers 403 whatever is offered here.
 */
export interface LicenseReviewCapabilities {
  /** Verify or reject a license on behalf of Maily (`staff_reviews:write`). */
  readonly canReview: boolean;
  /** Withdraw a verification of Maily (`staff_reviews:delete`). */
  readonly canWithdraw: boolean;
  /**
   * The id of the platform user who operates: the same `user_id` mailySoft-clinicas uses, so their
   * own licenses are never offered for review (research D10).
   */
  readonly operatorUserId: string;
}
