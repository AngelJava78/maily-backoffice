import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PAGE_SIZE,
  parseLicenseReviewsSearchParams,
  toLicenseReviewsSearchParams,
} from './licenseReviewsLocation';

function parse(search: string) {
  return parseLicenseReviewsSearchParams(new URLSearchParams(search));
}

describe('the address of the inbox (data-model §8)', () => {
  it('starts on page 1 with 10 per page', () => {
    expect(parse('')).toEqual({ page: 1, pageSize: 10 });
    expect(DEFAULT_PAGE_SIZE).toBe(10);
  });

  it.each([
    ['?page=3&page_size=25', { page: 3, pageSize: 25 }],
    ['?page=1&page_size=50', { page: 1, pageSize: 50 }],
  ])('reads %s', (search, expected) => {
    expect(parse(search)).toEqual(expected);
  });

  it.each([
    ['?page=0', { page: 1, pageSize: 10 }],
    ['?page=-2', { page: 1, pageSize: 10 }],
    ['?page=2.5', { page: 1, pageSize: 10 }],
    ['?page=dos', { page: 1, pageSize: 10 }],
    ['?page_size=20', { page: 1, pageSize: 10 }],
    ['?page_size=100', { page: 1, pageSize: 10 }],
  ])('replaces an invalid value in %s with the default one', (search, expected) => {
    expect(parse(search)).toEqual(expected);
  });

  it('leaves the defaults out of the address', () => {
    expect(toLicenseReviewsSearchParams({ page: 1, pageSize: 10 }).toString()).toBe('');
    expect(toLicenseReviewsSearchParams({ page: 2, pageSize: 25 }).toString()).toBe(
      'page=2&page_size=25',
    );
  });
});
