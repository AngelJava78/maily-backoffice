import { describe, expect, it } from 'vitest';

import { formatPersonName } from './formatPersonName';

describe('formatPersonName (data-model §1)', () => {
  it('joins the parts in order', () => {
    expect(formatPersonName(['Ana', 'López', 'Ruiz'])).toBe('Ana López Ruiz');
  });

  it('leaves out the parts that are missing or blank, without gaps', () => {
    expect(formatPersonName(['Ana', null, '  Ruiz '])).toBe('Ana Ruiz');
  });

  it('gives null when no part is there', () => {
    expect(formatPersonName([null, ' ', ''])).toBeNull();
  });
});
