import { describe, expect, it } from 'vitest';

import { messages } from '@/shared/messages/es';

import { rejectReasonSchema } from './rejectReason';

describe('rejectReasonSchema (FR-012, data-model §4)', () => {
  it('trims the reason', () => {
    expect(rejectReasonSchema.parse('  La constancia no muestra esta cédula  ')).toBe(
      'La constancia no muestra esta cédula',
    );
  });

  it('accepts 300 characters', () => {
    expect(rejectReasonSchema.safeParse('a'.repeat(300)).success).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
  ])('requires a reason: %s is refused with its own text', (_case, value) => {
    const parsed = rejectReasonSchema.safeParse(value);

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(messages.licenseReviews.reject.reasonRequired);
  });

  it('refuses 301 characters with its own text', () => {
    const parsed = rejectReasonSchema.safeParse('a'.repeat(301));

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(messages.licenseReviews.reject.reasonTooLong);
  });

  it('counts the length after trimming', () => {
    expect(rejectReasonSchema.safeParse(` ${'a'.repeat(300)} `).success).toBe(true);
  });
});
