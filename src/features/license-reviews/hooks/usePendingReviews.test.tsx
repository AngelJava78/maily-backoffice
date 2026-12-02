import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  createLicenseReviewsMock,
  makePendingPeople,
  personIdOf,
} from '@/test/handlers/licenseReviews';
import { ADMIN_AUTH0 } from '@/test/handlers/usersDirectory';
import { createWrapper } from '@/test/renderWithProviders';

import { usePendingReviews } from './usePendingReviews';

describe('usePendingReviews (research D6)', () => {
  it('asks mailySoft-clinicas for the page with page and limit', async () => {
    const clinics = createLicenseReviewsMock({ initial: { people: makePendingPeople(30) } });
    const { wrapper } = createWrapper({ auth0: ADMIN_AUTH0 });

    const { result } = renderHook(() => usePendingReviews({ page: 2, pageSize: 25 }), { wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(
      clinics.requestsTo('GET', '/api/v1/professional-reviews/pending').map((r) => r.search),
    ).toEqual(['?page=2&limit=25']);
    expect(result.current.data?.items.map((item) => item.userId)).toEqual(
      [26, 27, 28, 29, 30].map(personIdOf),
    );
  });

  it('keeps the previous page on screen while the next one loads', async () => {
    const clinics = createLicenseReviewsMock({ initial: { people: makePendingPeople(30) } });
    const { wrapper } = createWrapper({ auth0: ADMIN_AUTH0 });
    const { result, rerender } = renderHook(
      ({ page }) => usePendingReviews({ page, pageSize: 10 }),
      {
        wrapper,
        initialProps: { page: 1 },
      },
    );
    await waitFor(() => {
      expect(result.current.data?.page).toBe(1);
    });
    const release = clinics.defer();

    rerender({ page: 2 });

    expect(result.current.data?.page).toBe(1);
    expect(result.current.isPlaceholderData).toBe(true);
    act(() => {
      release();
    });
    await waitFor(() => {
      expect(result.current.data?.page).toBe(2);
    });
  });

  it('asks nothing when the environment has no API of clínicas (FR-017)', async () => {
    const clinics = createLicenseReviewsMock();
    const { wrapper } = createWrapper({ auth0: ADMIN_AUTH0, clinics: null });

    const { result } = renderHook(() => usePendingReviews({ page: 1, pageSize: 10 }), { wrapper });

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 20);
    });
    expect(result.current.fetchStatus).toBe('idle');
    expect(clinics.requests).toEqual([]);
  });
});
