import { Outlet, type RouteObject } from 'react-router';

import { RequirePermission } from '@/features/auth';

import { RouteErrorBoundary } from '../RouteErrorBoundary';
import { LicenseReviewsRoute } from './LicenseReviewsRoute';

/**
 * «Revisión de cédulas» (feature 029, contracts/app-routes.md): seeing it needs `staff_reviews:read`;
 * verifying, rejecting and withdrawing ask for more inside the page. In a module of its own because
 * `routes.tsx` is close to the limit of 250 lines (constitution I), as `healthRoutes.tsx`.
 */
export const licenseReviewsRoute: RouteObject = {
  path: '/license-reviews',
  element: (
    <RequirePermission resource="staff_reviews">
      <Outlet />
    </RequirePermission>
  ),
  ErrorBoundary: RouteErrorBoundary,
  children: [
    {
      index: true,
      Component: LicenseReviewsRoute,
      handle: { titleKey: 'licenseReviews' },
      ErrorBoundary: RouteErrorBoundary,
    },
  ],
};
