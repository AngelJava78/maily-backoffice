import { describe, expect, it } from 'vitest';

import { formatCertificateAge } from './formatCertificateAge';

const NOW = Date.parse('2026-12-01T18:00:00Z');

describe('formatCertificateAge (data-model §5)', () => {
  it.each([
    ['2026-11-12T16:30:00Z', 'hace 19 días'],
    ['2026-11-28T18:00:00Z', 'hace 3 días'],
    ['2026-11-29T18:00:00Z', 'anteayer'],
    ['2026-11-30T17:00:00Z', 'ayer'],
    ['2026-12-01T09:00:00Z', 'hoy'],
  ])('a certificate of %s is %s', (uploadedAt, expected) => {
    expect(formatCertificateAge(uploadedAt, NOW)).toBe(expected);
  });

  it('says «hoy» for a date ahead of the clock of the browser', () => {
    expect(formatCertificateAge('2026-12-02T09:00:00Z', NOW)).toBe('hoy');
  });
});
