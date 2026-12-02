import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  createLicenseReviewsMock,
  credentialIdOf,
  INDIVIDUAL_CLINIC_ID,
  personIdOf,
} from '@/test/handlers/licenseReviews';
import { ADMIN_AUTH0 } from '@/test/handlers/usersDirectory';
import { createWrapper } from '@/test/renderWithProviders';

import { licenseReviewKeys } from './licenseReviewKeys';
import { useReviewedProfile } from './useReviewedProfile';

describe('useReviewedProfile (research D8)', () => {
  it('reads the person with the clinic of the row of the inbox, under its key', async () => {
    const clinics = createLicenseReviewsMock();
    const { wrapper, queryClient } = createWrapper({ auth0: ADMIN_AUTH0 });
    const person = { userId: personIdOf(1), clinicId: INDIVIDUAL_CLINIC_ID };

    const { result } = renderHook(() => useReviewedProfile(person), { wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(clinics.requests.map((request) => `${request.path}${request.search}`)).toEqual([
      `/api/v1/professional-profiles/${personIdOf(1)}?clinic_id=${INDIVIDUAL_CLINIC_ID}`,
    ]);
    expect(result.current.data?.credentials[0]?.credentialId).toBe(credentialIdOf(1));
    expect(
      queryClient.getQueryData(licenseReviewKeys.profile(person.userId, person.clinicId)),
    ).toBeDefined();
  });

  it('asks nothing when the environment has no API of clínicas', async () => {
    const clinics = createLicenseReviewsMock();
    const { wrapper } = createWrapper({ auth0: ADMIN_AUTH0, clinics: null });

    renderHook(
      () => useReviewedProfile({ userId: personIdOf(1), clinicId: INDIVIDUAL_CLINIC_ID }),
      {
        wrapper,
      },
    );
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 20);
    });

    expect(clinics.requests).toEqual([]);
  });
});
