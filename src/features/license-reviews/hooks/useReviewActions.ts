import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { useHttpClients } from '@/shared/api/httpClientsContext';

import {
  rejectCredential,
  verifyCredential,
  withdrawMailyReview,
  type PersonInClinic,
  type ReviewableCredential,
} from '../api/licenseReviewsApi';
import type { ReviewRead } from '../schemas/reviewRead';
import { licenseReviewKeys } from './licenseReviewKeys';

/** What Soporte decides on a license of the person under review. */
export type ReviewDecision =
  | { readonly action: 'verify'; readonly credential: ReviewableCredential }
  | {
      readonly action: 'reject';
      readonly credential: ReviewableCredential;
      readonly reason: string;
    }
  /** Withdraws the review of Maily of a credential (User Story 4). */
  | { readonly action: 'withdraw'; readonly credentialId: string };

/**
 * Verifies, rejects or withdraws a review of a license on behalf of Maily (research D9). One mutation for every action,
 * so only one decision runs at a time. It is never repeated on its own (constitution IV) and the
 * screen shows what the service confirms: whatever the answer, the inbox and the person are asked
 * for again (a 409 brings the new license, a 404 the person who is gone); never the certificate.
 */
export function useReviewActions(
  person: PersonInClinic,
): UseMutationResult<ReviewRead | undefined, Error, ReviewDecision> {
  const { clinics } = useHttpClients();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (decision: ReviewDecision): Promise<ReviewRead | undefined> => {
      if (clinics === null) {
        // The review is only offered with the API of clínicas configured (FR-017).
        throw new Error('The API of clínicas is not configured');
      }
      switch (decision.action) {
        case 'verify':
          return verifyCredential(clinics, { ...person, credential: decision.credential });
        case 'reject':
          return rejectCredential(
            clinics,
            { ...person, credential: decision.credential },
            decision.reason,
          );
        case 'withdraw':
          await withdrawMailyReview(clinics, { ...person, credentialId: decision.credentialId });
          return undefined;
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: licenseReviewKeys.pendingAll() });
      void queryClient.invalidateQueries({
        queryKey: licenseReviewKeys.profile(person.userId, person.clinicId),
        exact: true,
      });
    },
  });
}
