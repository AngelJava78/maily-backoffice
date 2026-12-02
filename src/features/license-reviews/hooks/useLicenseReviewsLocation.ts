import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';

import {
  parseLicenseReviewsSearchParams,
  toLicenseReviewsSearchParams,
  type LicenseReviewsLocation,
} from '../schemas/licenseReviewsLocation';

export interface LicenseReviewsLocationApi {
  /** The page and the page size the address asks for. */
  readonly location: LicenseReviewsLocation;
  /** Goes to a page keeping the page size. `replace` does not add a history entry. */
  readonly setPage: (page: number, options?: { readonly replace?: boolean }) => void;
  /** Changes the page size, which takes the inbox back to the first page (US1-3). */
  readonly setPageSize: (pageSize: number) => void;
}

/**
 * The page of the inbox lives in the address (constitution III), so it can be shared, reloaded and
 * gone back to. An address with values that are not valid is replaced by its normal form without a
 * new history entry: that is the only effect, and its subject is the address, an external system.
 */
export function useLicenseReviewsLocation(): LicenseReviewsLocationApi {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = parseLicenseReviewsSearchParams(searchParams);
  const current = searchParams.toString();
  const canonical = toLicenseReviewsSearchParams(location).toString();
  // What the last action asked for, until the address shows it: the router only gives the new
  // address on the next render, so two actions in a row would otherwise start from the old one.
  const requested = useRef<LicenseReviewsLocation | null>(null);

  useEffect(() => {
    if (current !== canonical) {
      setSearchParams(new URLSearchParams(canonical), { replace: true });
    }
  }, [current, canonical, setSearchParams]);

  useEffect(() => {
    requested.current = null;
  }, [current]);

  function go(next: LicenseReviewsLocation, options?: { readonly replace?: boolean }): void {
    requested.current = next;
    setSearchParams(toLicenseReviewsSearchParams(next), { replace: options?.replace === true });
  }

  return {
    location,
    setPage: (page, options) => {
      go({ ...(requested.current ?? location), page }, options);
    },
    setPageSize: (pageSize) => {
      // Only the sizes the inbox offers are accepted: anything else becomes the default.
      const accepted = parseLicenseReviewsSearchParams(
        new URLSearchParams({ page_size: String(pageSize) }),
      );
      go({ page: 1, pageSize: accepted.pageSize });
    },
  };
}
