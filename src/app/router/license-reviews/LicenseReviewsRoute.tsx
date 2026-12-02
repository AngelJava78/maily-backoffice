import { getLicenseReviewCapabilities, useGrantedAccess } from '@/features/auth';
import { LicenseReviewsPage } from '@/features/license-reviews';

/**
 * «Revisión de cédulas» (feature 029) with what the operator may do, which the feature cannot read by
 * itself (research D1); the client of mailySoft-clinicas the feature takes with `useHttpClients()`.
 */
export function LicenseReviewsRoute() {
  const access = useGrantedAccess();
  return <LicenseReviewsPage capabilities={getLicenseReviewCapabilities(access)} />;
}
