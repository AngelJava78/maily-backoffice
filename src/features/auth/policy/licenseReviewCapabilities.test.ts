import { describe, expect, it } from 'vitest';

import { getLicenseReviewCapabilities } from './licenseReviewCapabilities';

const OPERATOR_ID = '0b6f6a8e-4f1c-4d7e-9a43-2b7f0e5c9d11';

function accessWith(...permissions: string[]) {
  return { permissions: new Set(permissions), user: { id: OPERATOR_ID } };
}

describe('getLicenseReviewCapabilities (feature 029, research D1 and D10)', () => {
  it('gives no action with staff_reviews:read alone', () => {
    expect(getLicenseReviewCapabilities(accessWith('staff_reviews:read'))).toEqual({
      canReview: false,
      canWithdraw: false,
      operatorUserId: OPERATOR_ID,
    });
  });

  it('canReview (verify and reject) needs staff_reviews:write', () => {
    expect(
      getLicenseReviewCapabilities(accessWith('staff_reviews:read', 'staff_reviews:write')),
    ).toMatchObject({ canReview: true, canWithdraw: false });
  });

  it('canWithdraw needs staff_reviews:delete', () => {
    expect(
      getLicenseReviewCapabilities(accessWith('staff_reviews:read', 'staff_reviews:delete')),
    ).toMatchObject({ canReview: false, canWithdraw: true });
  });

  it('gives no action without staff_reviews:read, even with write and delete', () => {
    expect(
      getLicenseReviewCapabilities(accessWith('staff_reviews:write', 'staff_reviews:delete')),
    ).toMatchObject({ canReview: false, canWithdraw: false });
  });

  it('does not take the permissions of other resources as its own', () => {
    expect(
      getLicenseReviewCapabilities(
        accessWith('staff_reviews:read', 'staff:update', 'users:write', 'users:delete'),
      ),
    ).toMatchObject({ canReview: false, canWithdraw: false });
  });

  it('tells who operates, so nobody is offered to review their own licenses (FR-003)', () => {
    expect(getLicenseReviewCapabilities(accessWith()).operatorUserId).toBe(OPERATOR_ID);
  });
});
