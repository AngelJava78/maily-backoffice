import { ApiError, SessionExpiredError } from '@/shared/api/ApiError';
import { messages } from '@/shared/messages/es';

import { CertificateNotPdfError } from './licenseReviewsApi';

const text = messages.licenseReviews;

/** What was being done when it failed. */
export type ReviewAction = 'verify' | 'reject' | 'withdraw';

/**
 * How a failed review is told to the person (research D11). Every text is ours, chosen by the
 * status and the code of the refusal: the text of the service never reaches the screen.
 */
export type ReviewErrorOutcome =
  /** The session ended: the session itself tells it, nothing is added here. */
  | { readonly kind: 'session' }
  | {
      /**
       * `changed` reloads the person; `cannotReview` reloads the person and the inbox; `gone`
       * offers to refresh the inbox; `reason` goes under the field of the reason.
       */
      readonly kind: 'changed' | 'cannotReview' | 'gone' | 'forbidden' | 'reason' | 'failed';
      readonly message: string;
    };

const failed: ReviewErrorOutcome = { kind: 'failed', message: text.errors.failed };

export function describeLicenseReviewError(
  error: unknown,
  action: ReviewAction,
): ReviewErrorOutcome {
  if (error instanceof SessionExpiredError) {
    return { kind: 'session' };
  }
  if (!(error instanceof ApiError) || error.kind !== 'http') {
    return failed;
  }
  switch (error.status) {
    case 409:
      return { kind: 'changed', message: text.errors.changed };
    case 422:
      if (error.code === 'business_rule') {
        return { kind: 'cannotReview', message: text.errors.cannotReview };
      }
      // Clínicas tells the rules of the reason on `body`, not on `reason` (research D11): any
      // refusal of the data while rejecting is about the reason, the only thing Soporte wrote.
      return action === 'reject' ? { kind: 'reason', message: text.reject.reasonRefused } : failed;
    case 404:
      return { kind: 'gone', message: text.errors.gone };
    case 403:
      return { kind: 'forbidden', message: text.errors.forbidden };
    default:
      return failed;
  }
}

/** Why the inbox could not be read: the service refused the permission, or anything else to retry. */
export function describeInboxError(error: unknown): 'forbidden' | 'failed' {
  return error instanceof ApiError && error.kind === 'http' && error.status === 403
    ? 'forbidden'
    : 'failed';
}

function statusOf(error: unknown): number | null {
  return error instanceof ApiError && error.kind === 'http' ? error.status : null;
}

/** Why the person could not be read: no longer active there (404), refused, or anything else to retry. */
export function describeProfileError(error: unknown): 'gone' | 'forbidden' | 'failed' {
  switch (statusOf(error)) {
    case 404:
      return 'gone';
    case 403:
      return 'forbidden';
    default:
      return 'failed';
  }
}

/**
 * Why the certificate is not shown: it is not a PDF, by its content or by its media type (FR-010);
 * it is gone (404); it was refused; or anything else to retry.
 */
export function describeCertificateError(
  error: unknown,
): 'notPdf' | 'gone' | 'forbidden' | 'failed' {
  if (
    error instanceof CertificateNotPdfError ||
    (error instanceof ApiError && error.kind === 'contract')
  ) {
    return 'notPdf';
  }
  return describeProfileError(error);
}
