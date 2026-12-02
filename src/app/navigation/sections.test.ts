import { describe, expect, it } from 'vitest';

import { sampleSections } from '@/test/sampleSections';

import { getVisibleSections, sections } from './sections';

function accessWith(...permissions: string[]) {
  return { permissions: new Set(permissions) };
}

describe('getVisibleSections', () => {
  it('returns only the sections whose resource the person can read', () => {
    const visible = getVisibleSections(accessWith('tenants:read', 'users:write'), sampleSections);

    expect(visible.map((section) => section.id)).toEqual(['clinics']);
  });

  it('returns every section to someone who can read all the resources', () => {
    const visible = getVisibleSections(
      accessWith('users:read', 'subscriptions:read', 'tenants:read'),
      sampleSections,
    );

    expect(visible.map((section) => section.id)).toEqual(['users', 'subscriptions', 'clinics']);
  });

  it('keeps the order of the registry', () => {
    const reversed = [...sampleSections].reverse();

    const visible = getVisibleSections(
      accessWith('users:read', 'subscriptions:read', 'tenants:read'),
      reversed,
    );

    expect(visible.map((section) => section.id)).toEqual(['clinics', 'subscriptions', 'users']);
  });

  it('returns nothing to someone without permissions', () => {
    expect(getVisibleSections(accessWith(), sampleSections)).toEqual([]);
  });

  it('returns nothing from an empty registry (FR-009)', () => {
    expect(getVisibleSections(accessWith('users:read', 'tenants:read'), [])).toEqual([]);
  });

  // The registry lists only the sections that exist (FR-009): each feature adds its own. The order
  // (FR-002 of feature 014) is Panel, Módulos, Roles y Permisos, Usuarios, Suscripciones, Token,
  // until Clínicas becomes a section of its own (inserted after Suscripciones to reach the final
  // order the feature documents); «Salud de servicios» (FR-003 of 016) goes right before Token, and
  // «Revisión de cédulas» (029, contracts/app-routes.md) after Suscripciones and before Salud.
  it('registers modules (feature 013), then roles (014), users (002), subscriptions (003), license reviews (029), health (016) and the Token tool (005)', () => {
    expect(sections).toEqual([
      {
        id: 'modules',
        path: '/modules',
        labelKey: 'modules',
        resource: 'modules',
        icon: 'modules',
      },
      { id: 'roles', path: '/roles', labelKey: 'roles', resource: 'roles', icon: 'roles' },
      { id: 'users', path: '/users', labelKey: 'users', resource: 'users', icon: 'users' },
      {
        id: 'subscriptions',
        path: '/subscriptions',
        labelKey: 'subscriptions',
        resource: 'subscriptions',
        icon: 'subscriptions',
      },
      {
        id: 'license-reviews',
        path: '/license-reviews',
        labelKey: 'licenseReviews',
        resource: 'staff_reviews',
        icon: 'licenseReviews',
      },
      { id: 'health', path: '/health', labelKey: 'health', resource: 'health', icon: 'health' },
      {
        id: 'token',
        path: '/tools/postman-token',
        labelKey: 'token',
        resource: 'token',
        icon: 'token',
      },
    ]);
  });

  it('shows the users section only to someone who can read the users', () => {
    expect(
      getVisibleSections(accessWith('users:read'), sections).map((section) => section.id),
    ).toEqual(['users']);
    expect(getVisibleSections(accessWith('users:write', 'tenants:read'), sections)).toEqual([]);
  });

  it('shows the subscriptions section only to someone who can read the subscriptions', () => {
    expect(
      getVisibleSections(accessWith('subscriptions:read'), sections).map((section) => section.id),
    ).toEqual(['subscriptions']);
    expect(
      getVisibleSections(
        accessWith('subscriptions:write', 'subscriptions:update', 'subscriptions:delete'),
        sections,
      ),
    ).toEqual([]);
  });

  it('shows «Salud de servicios» only to someone who can read the health of the services (FR-003)', () => {
    expect(
      getVisibleSections(accessWith('health:read'), sections).map((section) => section.id),
    ).toEqual(['health']);
    expect(
      getVisibleSections(accessWith('health:write', 'health:update', 'health:delete'), sections),
    ).toEqual([]);
    expect(
      getVisibleSections(
        accessWith('subscriptions:read', 'health:read', 'token:read'),
        sections,
      ).map((section) => section.id),
    ).toEqual(['subscriptions', 'health', 'token']);
  });

  it('shows «Revisión de cédulas» only to someone who can read the license reviews (FR-001 of 029)', () => {
    expect(
      getVisibleSections(accessWith('staff_reviews:read'), sections).map((section) => section.id),
    ).toEqual(['license-reviews']);
    expect(
      getVisibleSections(accessWith('staff_reviews:write', 'staff_reviews:delete'), sections),
    ).toEqual([]);
    expect(
      getVisibleSections(
        accessWith('subscriptions:read', 'staff_reviews:read', 'health:read'),
        sections,
      ).map((section) => section.id),
    ).toEqual(['subscriptions', 'license-reviews', 'health']);
  });
});
