import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  createLicenseReviewsMock,
  credentialIdOf,
  INDIVIDUAL_CLINIC_ID,
  personIdOf,
  UNAM,
} from '@/test/handlers/licenseReviews';
import { ADMIN_AUTH0 } from '@/test/handlers/usersDirectory';
import { createWrapper } from '@/test/renderWithProviders';

import { licenseReviewKeys } from './licenseReviewKeys';
import { useReviewActions } from './useReviewActions';

const person = { userId: personIdOf(1), clinicId: INDIVIDUAL_CLINIC_ID };
const credential = {
  credentialId: credentialIdOf(1),
  license: '1234567',
  institution: { id: UNAM.id, name: UNAM.name, shortName: UNAM.shortName },
};
const REVIEW = /\/maily-review$/;

function setup() {
  const clinics = createLicenseReviewsMock();
  const { wrapper, queryClient } = createWrapper({ auth0: ADMIN_AUTH0 });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const { result } = renderHook(() => useReviewActions(person), { wrapper });
  /** The keys that were invalidated, as text. */
  const invalidated = () =>
    invalidate.mock.calls.map(([filters]) => JSON.stringify(filters?.queryKey));
  return { clinics, result, invalidated };
}

describe('useReviewActions (research D9)', () => {
  it('verifies, and then asks again for the inbox and the person, never for the certificate', async () => {
    const { clinics, result, invalidated } = setup();

    await act(async () => {
      await result.current.mutateAsync({ action: 'verify', credential });
    });

    expect(clinics.requestsTo('PUT', REVIEW)).toHaveLength(1);
    expect(invalidated()).toEqual(
      expect.arrayContaining([
        JSON.stringify(licenseReviewKeys.pendingAll()),
        JSON.stringify(licenseReviewKeys.profile(person.userId, person.clinicId)),
      ]),
    );
    expect(invalidated()).not.toContain(
      JSON.stringify(licenseReviewKeys.certificate(person.userId, person.clinicId)),
    );
  });

  it('rejects with the reason that was written', async () => {
    const { clinics, result } = setup();

    await act(async () => {
      await result.current.mutateAsync({ action: 'reject', credential, reason: ' No coincide ' });
    });

    expect(clinics.requestsTo('PUT', REVIEW)[0]?.body).toMatchObject({
      status: 'rejected',
      reason: 'No coincide',
    });
  });

  it('is never repeated on its own, not even for a 5xx, and still asks again for what it shows', async () => {
    const { clinics, result, invalidated } = setup();
    clinics.failAll(503);

    await act(async () => {
      await result.current.mutateAsync({ action: 'verify', credential }).catch(() => undefined);
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(clinics.requestsTo('PUT', REVIEW)).toHaveLength(1);
    expect(invalidated()).toContain(
      JSON.stringify(licenseReviewKeys.profile(person.userId, person.clinicId)),
    );
  });

  it('is pending while the service has not answered', async () => {
    const { clinics, result } = setup();
    const release = clinics.defer();

    act(() => {
      result.current.mutate({ action: 'verify', credential });
    });

    await waitFor(() => {
      expect(result.current.isPending).toBe(true);
    });
    release();
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
  });

  it('withdraws the review of Maily with DELETE and the clinic, and asks again for what it shows (US4)', async () => {
    const { clinics, result, invalidated } = setup();
    clinics.state.putMailyReview(credential.credentialId, {
      status: 'verified',
      reason: null,
      license: credential.license,
    });

    await act(async () => {
      await result.current.mutateAsync({
        action: 'withdraw',
        credentialId: credential.credentialId,
      });
    });

    expect(clinics.requestsTo('DELETE', REVIEW).map((request) => request.search)).toEqual([
      `?clinic_id=${INDIVIDUAL_CLINIC_ID}`,
    ]);
    expect(clinics.state.reviews()).toEqual([]);
    expect(invalidated()).toContain(
      JSON.stringify(licenseReviewKeys.profile(person.userId, person.clinicId)),
    );
  });
});
