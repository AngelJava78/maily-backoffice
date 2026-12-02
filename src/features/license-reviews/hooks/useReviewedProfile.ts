import { skipToken, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useHttpClients } from '@/shared/api/httpClientsContext';

import { getReviewedProfile, type PersonInClinic } from '../api/licenseReviewsApi';
import type { ReviewedProfile } from '../schemas/reviewedProfile';
import { licenseReviewKeys } from './licenseReviewKeys';

/**
 * The person under review, read with the clinic of their row of the inbox (research D8): every
 * credential with its institution and the verification that counts there.
 */
export function useReviewedProfile(person: PersonInClinic): UseQueryResult<ReviewedProfile> {
  const { clinics } = useHttpClients();
  return useQuery({
    queryKey: licenseReviewKeys.profile(person.userId, person.clinicId),
    queryFn:
      clinics === null
        ? skipToken
        : ({ signal }) => getReviewedProfile(clinics, person, { signal }),
  });
}
