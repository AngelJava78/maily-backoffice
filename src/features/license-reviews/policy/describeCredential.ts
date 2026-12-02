import type { ReviewCredential } from '../schemas/reviewedProfile';

/** What Soporte did to a credential while the review is open (research D7: state of the screen). */
export type ReviewOutcome =
  | { readonly kind: 'verified' }
  | { readonly kind: 'rejected'; readonly reason: string }
  | { readonly kind: 'withdrawn' };

/** The state of a credential as the review shows it (data-model §5). */
export type CredentialStatus =
  | { readonly kind: 'noLicense' }
  | { readonly kind: 'unverified' }
  | { readonly kind: 'verifiedByMaily'; readonly verifiedAt: string }
  | {
      readonly kind: 'verifiedByOrganization';
      readonly organizationName: string | null;
      readonly verifiedAt: string;
    };

export interface CredentialView {
  readonly status: CredentialStatus;
  /** The inbox brought it as pending and it was not reviewed in this review. */
  readonly pending: boolean;
  /** What Soporte did to it in this review, if anything. */
  readonly reviewedHere?: ReviewOutcome;
}

interface ReviewContext {
  /** The credentials the row of the inbox brought as pending. */
  readonly pendingIds: ReadonlySet<string>;
  readonly reviewedHere: ReadonlyMap<string, ReviewOutcome>;
}

function statusOf(credential: ReviewCredential): CredentialStatus {
  if (credential.license === null) {
    return { kind: 'noLicense' };
  }
  const { verification } = credential;
  if (verification === null) {
    return { kind: 'unverified' };
  }
  return verification.scope.kind === 'maily'
    ? { kind: 'verifiedByMaily', verifiedAt: verification.verifiedAt }
    : {
        kind: 'verifiedByOrganization',
        organizationName: verification.scope.organizationName,
        verifiedAt: verification.verifiedAt,
      };
}

/**
 * The state of a credential and whether it still waits for Soporte. The service does not tell a
 * rejection of Maily apart from no review (research D8): both read as «Sin verificar».
 */
export function describeCredential(
  credential: ReviewCredential,
  context: ReviewContext,
): CredentialView {
  const status = statusOf(credential);
  const reviewedHere = context.reviewedHere.get(credential.credentialId);
  const pending =
    (status.kind === 'unverified' || status.kind === 'verifiedByOrganization') &&
    context.pendingIds.has(credential.credentialId) &&
    reviewedHere === undefined;
  return reviewedHere === undefined ? { status, pending } : { status, pending, reviewedHere };
}
