import { skipToken, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useHttpClients } from '@/shared/api/httpClientsContext';

import {
  getLicenseCertificate,
  type LicenseCertificate,
  type PersonInClinic,
} from '../api/licenseReviewsApi';
import { licenseReviewKeys } from './licenseReviewKeys';

/**
 * The certificate of the person under review, only while the review is open (research D5). Every
 * read is written down by mailySoft-clinicas, so it is read once per opening: it never goes stale
 * and is not asked again when the window gets the focus back. Nobody keeps it: once the review
 * closes it leaves the cache (`gcTime: 0`), and closing cancels a download in progress.
 */
export function useLicenseCertificate(
  person: PersonInClinic | null,
): UseQueryResult<LicenseCertificate> {
  const { clinics } = useHttpClients();
  return useQuery({
    queryKey: licenseReviewKeys.certificate(person?.userId ?? '', person?.clinicId ?? ''),
    queryFn:
      clinics === null || person === null
        ? skipToken
        : ({ signal }) => getLicenseCertificate(clinics, person, { signal }),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}
