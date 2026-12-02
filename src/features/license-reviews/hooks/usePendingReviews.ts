import { keepPreviousData, skipToken, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useHttpClients } from '@/shared/api/httpClientsContext';

import { getPendingReviews } from '../api/licenseReviewsApi';
import type { PendingReviewsPage } from '../schemas/pendingReviews';
import { licenseReviewKeys } from './licenseReviewKeys';

/**
 * A page of the inbox (research D6). While the next page loads, the previous one stays on screen.
 * It does not refresh by itself (FR-005), not even when the window gets the focus back: every read
 * of the inbox makes mailySoft-clinicas ask maily-system-api for the plans; «Actualizar» asks again.
 * Without the API of clínicas it asks nothing (FR-017).
 */
export function usePendingReviews(params: {
  readonly page: number;
  readonly pageSize: number;
}): UseQueryResult<PendingReviewsPage> {
  const { clinics } = useHttpClients();
  return useQuery({
    queryKey: licenseReviewKeys.pending(params),
    queryFn:
      clinics === null ? skipToken : ({ signal }) => getPendingReviews(clinics, params, { signal }),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}
