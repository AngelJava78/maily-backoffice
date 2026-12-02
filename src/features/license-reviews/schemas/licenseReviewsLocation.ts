import { z } from 'zod';

export const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;
export const DEFAULT_PAGE_SIZE = 10;

export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

/** What the address of the inbox asks for (constitution III: the state that can be navigated). */
export interface LicenseReviewsLocation {
  readonly page: number;
  readonly pageSize: PageSize;
}

/** A positive whole number written with digits only; nothing else is read as a number. */
const positiveIntegerText = z
  .string()
  .regex(/^[1-9]\d{0,14}$/)
  .transform(Number);

// An invalid value is replaced by the default one: an address that someone edited by hand still opens.
const pageSchema = positiveIntegerText.catch(1);
const pageSizeSchema = positiveIntegerText
  .pipe(z.literal(PAGE_SIZE_OPTIONS))
  .catch(DEFAULT_PAGE_SIZE);

/** The page and the page size written in `search` (`page` and `page_size`). Never throws. */
export function parseLicenseReviewsSearchParams(params: URLSearchParams): LicenseReviewsLocation {
  return {
    page: pageSchema.parse(params.get('page') ?? undefined),
    pageSize: pageSizeSchema.parse(params.get('page_size') ?? undefined),
  };
}

/** The inverse of `parseLicenseReviewsSearchParams`: what is the default is left out. */
export function toLicenseReviewsSearchParams(location: LicenseReviewsLocation): URLSearchParams {
  const params = new URLSearchParams();
  if (location.page !== 1) {
    params.set('page', String(location.page));
  }
  if (location.pageSize !== DEFAULT_PAGE_SIZE) {
    params.set('page_size', String(location.pageSize));
  }
  return params;
}
