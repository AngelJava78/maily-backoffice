import type { LicenseReviewCapabilities } from './capabilities';
import type { CredentialStatus } from './describeCredential';

export type ReviewAction = 'verify' | 'reject' | 'withdraw';

/**
 * What Soporte is offered on a credential (research D9). This is only what the screen offers: the
 * service decides, and its refusals are shown. Nobody is offered anything on their own licenses.
 */
export function availableActions(
  status: CredentialStatus,
  capabilities: Pick<LicenseReviewCapabilities, 'canReview' | 'canWithdraw'>,
  isOwnProfile: boolean,
): readonly ReviewAction[] {
  if (isOwnProfile) {
    return [];
  }
  switch (status.kind) {
    case 'noLicense':
      return [];
    case 'unverified':
    case 'verifiedByOrganization':
      return capabilities.canReview ? ['verify', 'reject'] : [];
    case 'verifiedByMaily':
      return capabilities.canWithdraw ? ['withdraw'] : [];
  }
}
