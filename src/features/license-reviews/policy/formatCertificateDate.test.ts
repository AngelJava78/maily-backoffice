import { describe, expect, it } from 'vitest';

import { formatCertificateDate } from './formatCertificateDate';

describe('formatCertificateDate', () => {
  it('writes the day of the certificate in the zone of the browser', () => {
    expect(formatCertificateDate('2026-11-12T16:30:00Z', 'UTC')).toBe('12 nov 2026');
    expect(formatCertificateDate('2026-11-13T03:00:00Z', 'America/Mexico_City')).toBe(
      '12 nov 2026',
    );
  });

  it('returns a text that is not a date as it came', () => {
    expect(formatCertificateDate('mañana')).toBe('mañana');
  });
});
