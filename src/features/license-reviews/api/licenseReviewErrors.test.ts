import { describe, expect, it } from 'vitest';

import { ApiError, SessionExpiredError } from '@/shared/api/ApiError';
import { messages } from '@/shared/messages/es';

import { CertificateNotPdfError } from './licenseReviewsApi';
import {
  describeCertificateError,
  describeInboxError,
  describeLicenseReviewError,
  describeProfileError,
} from './licenseReviewErrors';

const text = messages.licenseReviews;

function http(status: number, code: string, errors?: unknown) {
  return ApiError.fromResponse(status, {
    code,
    message: 'Texto del servidor que no se muestra',
    errors,
  });
}

describe('describeLicenseReviewError (research D11)', () => {
  it.each([
    [http(409, 'request_in_progress'), 'verify', 'changed', text.errors.changed],
    [http(422, 'business_rule'), 'verify', 'cannotReview', text.errors.cannotReview],
    [http(404, 'not_found'), 'withdraw', 'gone', text.errors.gone],
    [http(403, 'permission_denied'), 'reject', 'forbidden', text.errors.forbidden],
    [http(503, 'dependency_unavailable'), 'verify', 'failed', text.errors.failed],
    [http(500, 'internal_error'), 'withdraw', 'failed', text.errors.failed],
    [ApiError.network(), 'verify', 'failed', text.errors.failed],
    [ApiError.timeout(), 'reject', 'failed', text.errors.failed],
    [ApiError.contract(200, 'bad'), 'verify', 'failed', text.errors.failed],
    [new Error('anything'), 'verify', 'failed', text.errors.failed],
  ] as const)('%#: %s while doing %s is %s', (error, action, kind, message) => {
    expect(describeLicenseReviewError(error, action)).toEqual({ kind, message });
  });

  it('puts a 422 of validation while rejecting on the field of the reason, whatever field it names', () => {
    const onBody = http(422, 'validation_error', [
      { field: 'body', message: 'Escribe el motivo del rechazo.' },
    ]);
    const onReason = http(422, 'validation_error', [{ field: 'reason', message: 'x' }]);

    expect(describeLicenseReviewError(onBody, 'reject')).toEqual({
      kind: 'reason',
      message: text.reject.reasonRefused,
    });
    expect(describeLicenseReviewError(onReason, 'reject')).toEqual({
      kind: 'reason',
      message: text.reject.reasonRefused,
    });
  });

  it('tells a 422 of validation while verifying or withdrawing as a general failure', () => {
    const invalid = http(422, 'validation_error', [{ field: 'license', message: 'x' }]);

    expect(describeLicenseReviewError(invalid, 'verify')).toEqual({
      kind: 'failed',
      message: text.errors.failed,
    });
    expect(describeLicenseReviewError(invalid, 'withdraw')).toEqual({
      kind: 'failed',
      message: text.errors.failed,
    });
  });

  it('never shows the text of the service', () => {
    const outcome = describeLicenseReviewError(http(409, 'request_in_progress'), 'verify');

    expect(JSON.stringify(outcome)).not.toContain('servidor');
  });

  it('says nothing of its own for an expired session, which the session handles', () => {
    expect(describeLicenseReviewError(new SessionExpiredError(), 'verify')).toEqual({
      kind: 'session',
    });
  });
});

describe('describeInboxError (consumo §1)', () => {
  it('tells a refusal of the permission apart, without closing the session', () => {
    expect(describeInboxError(http(403, 'permission_denied'))).toBe('forbidden');
  });

  it.each([
    http(503, 'dependency_unavailable'),
    http(500, 'internal_error'),
    ApiError.network(),
    ApiError.timeout(),
    ApiError.contract(200, 'bad'),
    new Error('anything'),
  ])('takes anything else as a failure to retry: %s', (error) => {
    expect(describeInboxError(error)).toBe('failed');
  });
});

describe('describeProfileError (consumo §2)', () => {
  it.each([
    [http(404, 'not_found'), 'gone'],
    [http(403, 'permission_denied'), 'forbidden'],
    [http(503, 'dependency_unavailable'), 'failed'],
    [ApiError.contract(200, 'sin verification'), 'failed'],
    [ApiError.network(), 'failed'],
  ] as const)('%#: tells %s as %s', (error, expected) => {
    expect(describeProfileError(error)).toBe(expected);
  });
});

describe('describeCertificateError (consumo §3)', () => {
  it.each([
    [new CertificateNotPdfError(), 'notPdf'],
    [ApiError.contract(200, 'otro tipo'), 'notPdf'],
    [http(404, 'not_found'), 'gone'],
    [http(403, 'permission_denied'), 'forbidden'],
    [http(503, 'dependency_unavailable'), 'failed'],
    [ApiError.timeout(), 'failed'],
  ] as const)('%#: tells %s as %s', (error, expected) => {
    expect(describeCertificateError(error)).toBe(expected);
  });
});
