import { focusManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createLicenseReviewsMock,
  INDIVIDUAL_CLINIC_ID,
  personIdOf,
} from '@/test/handlers/licenseReviews';
import { ADMIN_AUTH0 } from '@/test/handlers/usersDirectory';
import { createWrapper } from '@/test/renderWithProviders';

import { licenseReviewKeys } from './licenseReviewKeys';
import { useLicenseCertificate } from './useLicenseCertificate';

const person = { userId: personIdOf(1), clinicId: INDIVIDUAL_CLINIC_ID };
const CERTIFICATE = `/api/v1/professional-profiles/${personIdOf(1)}/license-certificate`;

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

describe('useLicenseCertificate (research D5)', () => {
  it('asks for the certificate only for a person, never without one', async () => {
    const clinics = createLicenseReviewsMock();
    const { wrapper } = createWrapper({ auth0: ADMIN_AUTH0 });

    const initialProps: { target: typeof person | null } = { target: null };
    const { result, rerender } = renderHook(({ target }) => useLicenseCertificate(target), {
      wrapper,
      initialProps,
    });
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 20);
    });
    expect(clinics.requests).toEqual([]);

    rerender({ target: person });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.data?.file.type).toBe('application/pdf');
    expect(clinics.requestsTo('GET', CERTIFICATE).map((request) => request.search)).toEqual([
      `?clinic_id=${INDIVIDUAL_CLINIC_ID}`,
    ]);
  });

  it('reads it once per opening: neither the focus of the window nor the time ask again (quickstart V8)', async () => {
    const clinics = createLicenseReviewsMock();
    const { wrapper } = createWrapper({ auth0: ADMIN_AUTH0 });
    const { result } = renderHook(() => useLicenseCertificate(person), { wrapper });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    vi.useFakeTimers();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    vi.useRealTimers();
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 20);
    });

    expect(clinics.requestsTo('GET', CERTIFICATE)).toHaveLength(1);
  });

  it('is gone from the cache once nobody shows it (FR-009, SC-003)', async () => {
    createLicenseReviewsMock();
    const { wrapper, queryClient } = createWrapper({ auth0: ADMIN_AUTH0 });
    const { result, unmount } = renderHook(() => useLicenseCertificate(person), { wrapper });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    const key = licenseReviewKeys.certificate(person.userId, person.clinicId);
    expect(queryClient.getQueryData(key)).toBeDefined();

    unmount();

    await waitFor(() => {
      expect(queryClient.getQueryCache().find({ queryKey: key })).toBeUndefined();
    });
  });

  it('cancels the download when nobody waits for it any more', async () => {
    const clinics = createLicenseReviewsMock();
    const release = clinics.defer();
    const { wrapper } = createWrapper({ auth0: ADMIN_AUTH0 });
    const { unmount } = renderHook(() => useLicenseCertificate(person), { wrapper });
    await waitFor(() => {
      expect(clinics.requestsTo('GET', CERTIFICATE)).toHaveLength(1);
    });

    unmount();

    await waitFor(() => {
      expect(clinics.requestsTo('GET', CERTIFICATE)[0]?.aborted).toBe(true);
    });
    release();
  });
});
