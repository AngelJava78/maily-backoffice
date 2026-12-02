import { describe, expect, it } from 'vitest';

import type { ReviewCredential } from '../schemas/reviewedProfile';

import { describeCredential, type ReviewOutcome } from './describeCredential';

const ID = '9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f';

function credential(overrides: Partial<ReviewCredential> = {}): ReviewCredential {
  return {
    credentialId: ID,
    kind: 'degree',
    name: 'Médico Cirujano',
    license: '1234567',
    institution: null,
    isPrimary: true,
    verification: null,
    ...overrides,
  };
}

const maily = {
  scope: { kind: 'maily' as const, organizationName: null },
  verifiedAt: '2026-12-01T09:00:00Z',
};
const organization = {
  scope: { kind: 'organization' as const, organizationName: 'Grupo Neptuno' },
  verifiedAt: '2026-11-20T09:00:00Z',
};

function describeWith(
  item: ReviewCredential,
  pending: readonly string[] = [],
  reviewed: readonly (readonly [string, ReviewOutcome])[] = [],
) {
  return describeCredential(item, {
    pendingIds: new Set(pending),
    reviewedHere: new Map(reviewed),
  });
}

describe('describeCredential (data-model §5)', () => {
  it('a credential without a license has nothing to review, whatever else it has', () => {
    expect(describeWith(credential({ license: null, verification: maily }), [ID])).toEqual({
      status: { kind: 'noLicense' },
      pending: false,
    });
  });

  it('a verification of Maily wins and is never pending', () => {
    expect(describeWith(credential({ verification: maily }), [ID])).toEqual({
      status: { kind: 'verifiedByMaily', verifiedAt: '2026-12-01T09:00:00Z' },
      pending: false,
    });
  });

  it('a verification of an organization keeps its name and may still be pending for Maily', () => {
    expect(describeWith(credential({ verification: organization }), [ID])).toEqual({
      status: {
        kind: 'verifiedByOrganization',
        organizationName: 'Grupo Neptuno',
        verifiedAt: '2026-11-20T09:00:00Z',
      },
      pending: true,
    });
  });

  it('without a verification it is unverified, pending only if the inbox brought it', () => {
    expect(describeWith(credential(), [ID])).toEqual({
      status: { kind: 'unverified' },
      pending: true,
    });
    expect(describeWith(credential(), [])).toEqual({
      status: { kind: 'unverified' },
      pending: false,
    });
  });

  it('stops being pending once reviewed in this review, and says how', () => {
    const rejected: ReviewOutcome = {
      kind: 'rejected',
      reason: 'La constancia no muestra esta cédula',
    };

    expect(describeWith(credential(), [ID], [[ID, rejected]])).toEqual({
      status: { kind: 'unverified' },
      pending: false,
      reviewedHere: rejected,
    });
  });
});
