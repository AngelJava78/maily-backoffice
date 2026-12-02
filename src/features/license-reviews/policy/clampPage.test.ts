import { describe, expect, it } from 'vitest';

import { clampPage } from './clampPage';

describe('clampPage (contracts/license-reviews-consumption.md §1)', () => {
  it('keeps a page that exists', () => {
    expect(clampPage(2, 30, 10)).toBe(2);
    expect(clampPage(3, 30, 10)).toBe(3);
  });

  it('goes back to the last page that exists', () => {
    expect(clampPage(4, 30, 10)).toBe(3);
    expect(clampPage(3, 21, 10)).toBe(3);
    expect(clampPage(3, 20, 10)).toBe(2);
  });

  it('goes to page 1 when there is nobody', () => {
    expect(clampPage(5, 0, 10)).toBe(1);
  });
});
