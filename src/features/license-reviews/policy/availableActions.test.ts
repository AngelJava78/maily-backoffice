import { describe, expect, it } from 'vitest';

import { availableActions } from './availableActions';
import type { CredentialStatus } from './describeCredential';

const all = { canReview: true, canWithdraw: true };
const none = { canReview: false, canWithdraw: false };

const unverified: CredentialStatus = { kind: 'unverified' };
const byOrganization: CredentialStatus = {
  kind: 'verifiedByOrganization',
  organizationName: 'Grupo Neptuno',
  verifiedAt: '2026-11-20T09:00:00Z',
};
const byMaily: CredentialStatus = { kind: 'verifiedByMaily', verifiedAt: '2026-12-01T09:00:00Z' };

describe('availableActions (data-model §5, research D9)', () => {
  it('offers nothing on a credential without a license', () => {
    expect(availableActions({ kind: 'noLicense' }, all, false)).toEqual([]);
  });

  it('offers verifying and rejecting an unverified license, with staff_reviews:write', () => {
    expect(availableActions(unverified, all, false)).toEqual(['verify', 'reject']);
    expect(availableActions(unverified, { canReview: true, canWithdraw: false }, false)).toEqual([
      'verify',
      'reject',
    ]);
  });

  it('offers the same on a license verified by an organization: Maily may verify it too', () => {
    expect(availableActions(byOrganization, all, false)).toEqual(['verify', 'reject']);
  });

  it('offers only withdrawing a verification of Maily, with staff_reviews:delete', () => {
    expect(availableActions(byMaily, all, false)).toEqual(['withdraw']);
    expect(availableActions(byMaily, { canReview: true, canWithdraw: false }, false)).toEqual([]);
  });

  it('offers nothing without the permissions', () => {
    expect(availableActions(unverified, none, false)).toEqual([]);
    expect(availableActions(byMaily, none, false)).toEqual([]);
  });

  it('offers nothing on the own licenses of whoever operates (FR-003)', () => {
    expect(availableActions(unverified, all, true)).toEqual([]);
    expect(availableActions(byMaily, all, true)).toEqual([]);
  });
});
