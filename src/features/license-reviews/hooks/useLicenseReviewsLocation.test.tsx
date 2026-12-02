import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createWrapper } from '@/test/renderWithProviders';

import { useLicenseReviewsLocation } from './useLicenseReviewsLocation';

function setup(route: string) {
  const { wrapper, router } = createWrapper({ route });
  const { result } = renderHook(() => useLicenseReviewsLocation(), { wrapper });
  return { result, router };
}

describe('useLicenseReviewsLocation (data-model §8)', () => {
  it('reads the page and the page size from the address', () => {
    const { result } = setup('/license-reviews?page=3&page_size=25');

    expect(result.current.location).toEqual({ page: 3, pageSize: 25 });
  });

  it('normalizes an address with invalid values without a new entry in the history', async () => {
    const { result, router } = setup('/license-reviews?page=abc&page_size=7');

    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
    expect(router.state.historyAction).toBe('REPLACE');
    expect(result.current.location).toEqual({ page: 1, pageSize: 10 });
  });

  it('goes to a page keeping the page size, adding an entry so Atrás comes back', async () => {
    const { result, router } = setup('/license-reviews?page_size=25');

    act(() => {
      result.current.setPage(2);
    });

    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2&page_size=25');
    });
    expect(router.state.historyAction).toBe('PUSH');
  });

  it('can go to a page replacing the address, to correct a page that no longer exists', async () => {
    const { result, router } = setup('/license-reviews?page=4');

    act(() => {
      result.current.setPage(2, { replace: true });
    });

    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2');
    });
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('changing the page size goes back to the first page (US1-3)', async () => {
    const { result, router } = setup('/license-reviews?page=3');

    act(() => {
      result.current.setPageSize(50);
    });

    await waitFor(() => {
      expect(router.state.location.search).toBe('?page_size=50');
    });
  });
});
