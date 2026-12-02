// The public face of «Revisión de cédulas» (feature 029, research D1): Soporte de Maily reviews the
// professional licenses of the doctors of plan Individual against their certificate, in
// mailySoft-clinicas. Nothing here imports `features/auth`; the application hands the feature its
// capabilities. The exports arrive with the tasks that build them (specs/029-license-reviews/tasks.md).

import { lazy } from 'react';

export type { LicenseReviewCapabilities } from './policy/capabilities';

// The screen is a lazy component, in this file and not in the application (same pattern as `health`):
// `auth` imports this file to read `LicenseReviewCapabilities`, so a static export of the page would
// take its schemas, its queries and the Data Grid into the entry (research D15).
export const LicenseReviewsPage = lazy(() =>
  import('./pages/LicenseReviewsPage').then((module) => ({ default: module.LicenseReviewsPage })),
);
