import { configure, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeAll, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import type { AppEnv } from '@/app/config/env';
import { messages } from '@/shared/messages/es';
import {
  CLINICS_API_BASE_URL,
  createLicenseReviewsMock,
  credentialIdOf,
  defaultPeople,
  makePendingPeople,
  personIdOf,
  simCredential,
  simPerson,
  type LicenseReviewsInitial,
} from '@/test/handlers/licenseReviews';
import {
  ADMIN_SUB,
  createUsersDirectoryMock,
  defaultDirectory,
} from '@/test/handlers/usersDirectory';
import { ADMIN_ID } from '@/test/handlers/usersDirectory/seed';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';

// The page is a lazy chunk with the Data Grid: load it here so that no test pays for it while it waits.
beforeAll(async () => {
  configure({ asyncUtilTimeout: 10_000 });
  await Promise.all([
    import('@/features/license-reviews'),
    import('@/features/license-reviews/pages/LicenseReviewsPage'),
    import('@/features/home'),
    import('@/features/users'),
  ]);
}, 90_000);

const text = messages.licenseReviews;
const PENDING = '/api/v1/professional-reviews/pending';

/** The operator, an Administrator, with the permissions given, and mailySoft-clinicas that asks it. */
function start({
  grant = ['staff_reviews:read'],
  roleIds,
  initial = defaultPeople(),
}: {
  readonly grant?: readonly string[];
  readonly roleIds?: readonly number[];
  readonly initial?: LicenseReviewsInitial;
} = {}) {
  const base = defaultDirectory();
  const directory = createUsersDirectoryMock(
    roleIds === undefined
      ? base
      : { ...base, associations: roleIds.map((roleId) => ({ userId: ADMIN_ID, roleId })) },
  );
  for (const permission of grant) {
    directory.grant('Administrator', permission);
  }
  const clinics = createLicenseReviewsMock({ directory, initial });
  return { directory, clinics, inboxRequests: () => clinics.requestsTo('GET', PENDING).length };
}

function open(url = '/', env: Partial<AppEnv> = {}) {
  return renderApp({ url, sub: ADMIN_SUB, signedIn: true, env });
}

const navigation = () => screen.getByRole('navigation', { name: messages.nav.label });
const entry = () =>
  within(navigation()).queryByRole('link', { name: messages.nav.sections.licenseReviews });
const heading = () => screen.queryByRole('heading', { level: 1, name: text.title });
const grid = () => screen.getByRole('grid', { name: text.gridLabel });
const refreshButton = () => screen.getByRole('button', { name: text.refresh });

/** The names in the column Persona, in the order of the rows. */
function names(): string[] {
  return within(grid())
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('gridcell')[0]?.textContent ?? '');
}

/** A few real turns of the event loop, to see that nothing else was asked for. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  }
}

describe(
  '«Revisión de cédulas»: the entry, the page and its permission (US1)',
  { timeout: 30_000 },
  () => {
    it('is listed after Suscripciones and before Salud de servicios, and opens the inbox (US1-1)', async () => {
      start({ grant: ['staff_reviews:read', 'health:read'] });
      const { user, router } = open();
      await screen.findByRole('navigation', { name: messages.nav.label });

      const labels = within(navigation())
        .getAllByRole('link')
        .map((link) => link.textContent);
      const at = (label: string) => labels.findIndex((candidate) => candidate.includes(label));
      expect(at(messages.nav.sections.licenseReviews)).toBe(
        at(messages.nav.sections.subscriptions) + 1,
      );
      expect(at(messages.nav.sections.health)).toBe(at(messages.nav.sections.licenseReviews) + 1);

      const link = entry();
      if (link === null) {
        throw new Error('Expected the entry of «Revisión de cédulas»');
      }
      await user.click(link);

      expect(router.state.location.pathname).toBe('/license-reviews');
      expect(await screen.findByText('Ana López Ruiz')).toBeInTheDocument();
      expect(document.title).toBe(`${messages.titles.licenseReviews} — ${messages.common.appName}`);
      await waitFor(() => {
        expect(heading()).toHaveFocus();
      });
    });

    it('is neither listed nor opened without staff_reviews:read, and asks Clínicas nothing (US1-6)', async () => {
      const { clinics } = start({ grant: [] });
      const { router } = open('/license-reviews');

      expect(await screen.findByText(messages.home.permissionsChanged)).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/');
      expect(entry()).not.toBeInTheDocument();
      await settle();
      expect(clinics.requests).toEqual([]);
    });

    it('does not count a staff_reviews:read that only a role of type Clínica gives (feature 006)', async () => {
      const { directory, clinics } = start({ grant: [], roleIds: [1, 3] });
      directory.grant('Owner', 'staff_reviews:read');
      open('/license-reviews');

      expect(await screen.findByText(messages.home.permissionsChanged)).toBeInTheDocument();
      expect(entry()).not.toBeInTheDocument();
      await settle();
      expect(clinics.requests).toEqual([]);
    });

    it('says the section is not available when the environment has no API of clínicas, asking nothing (FR-017)', async () => {
      const { clinics } = start();
      const { container } = open('/license-reviews', { VITE_CLINICS_API_URL: undefined });

      expect(await screen.findByText(text.notConfigured)).toBeInTheDocument();
      expect(heading()).toBeInTheDocument();
      await settle();
      expect(clinics.requests).toEqual([]);
      expect(await axe(container)).toHaveNoViolations();
    });
  },
);

describe('the inbox (US1)', { timeout: 30_000 }, () => {
  it('shows the first 10 people in the order of the service, with their certificate and pending licenses (US1-2)', async () => {
    start({ initial: { people: makePendingPeople(30) } });
    const { container } = open('/license-reviews');

    expect(await screen.findByText(text.total(30))).toBeInTheDocument();
    expect(names()).toEqual(
      Array.from(
        { length: 10 },
        (_, index) => `Doctora Prueba ${String(index + 1).padStart(2, '0')}`,
      ),
    );
    const firstRow = within(grid()).getAllByRole('row')[1];
    if (firstRow === undefined) {
      throw new Error('Expected a first row');
    }
    expect(within(firstRow).getByText(/^1 oct 2026 · hace \d+ días$/)).toBeInTheDocument();
    expect(within(firstRow).getByText('Carrera · Médico Cirujano · 9000001')).toBeInTheDocument();
    expect(screen.getByText('1–10 de 30')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('names a credential without a name and a person without a name (FR-004)', async () => {
    start({
      initial: {
        people: [
          simPerson({
            firstName: null,
            paternalLastName: null,
            maternalLastName: null,
            credentials: [simCredential({ kind: 'specialty', name: null, license: 'AB-1234' })],
          }),
        ],
      },
    });
    open('/license-reviews');

    expect(await screen.findByText(text.noName)).toBeInTheDocument();
    expect(screen.getByText('Especialidad sin nombre · AB-1234')).toBeInTheDocument();
  });

  it('pages and changes the page size in the address, which reloading and Atrás keep (US1-3)', async () => {
    const { inboxRequests } = start({ initial: { people: makePendingPeople(30) } });
    const { user, router } = open('/license-reviews');
    await screen.findByText('1–10 de 30');

    await user.click(screen.getByRole('button', { name: 'Ir a la página siguiente' }));
    expect(await screen.findByText('11–20 de 30')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=2');
    expect(names()[0]).toBe('Doctora Prueba 11');

    await user.click(screen.getByLabelText(/filas por página/i));
    await user.click(screen.getByRole('option', { name: '25' }));
    expect(await screen.findByText('1–25 de 30')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page_size=25');

    await router.navigate(-1);
    expect(await screen.findByText('11–20 de 30')).toBeInTheDocument();
    expect(inboxRequests()).toBeGreaterThanOrEqual(3);
  });

  it('goes to the last page that exists when the address asks for one past it', async () => {
    start({ initial: { people: makePendingPeople(30) } });
    const { router } = open('/license-reviews?page=5');

    expect(await screen.findByText('21–30 de 30')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=3');
    });
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('says so when nobody is pending (US1-4)', async () => {
    start({ initial: { people: [] } });
    const { container } = open('/license-reviews');

    expect(await screen.findByText(text.empty)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows an error with «Reintentar» when the service cannot tell the plans, and recovers (US1-5)', async () => {
    const { clinics } = start();
    clinics.plansUnavailable();
    const { user, container } = open('/license-reviews');

    expect(await screen.findByText(text.loadFailed.title)).toBeInTheDocument();
    expect(screen.queryByText(/maily-system-api|dependency_unavailable/)).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    clinics.recover();
    await user.click(screen.getByRole('button', { name: messages.common.retry }));

    expect(await screen.findByText('Ana López Ruiz')).toBeInTheDocument();
  });

  it('shows the same error for an answer out of contract, never half of it', async () => {
    start();
    server.use(
      http.get(`${CLINICS_API_BASE_URL}${PENDING}`, () =>
        HttpResponse.json({ items: [{ user_id: 'x' }], total: 1, page: 1, limit: 10 }),
      ),
    );
    open('/license-reviews');

    expect(await screen.findByText(text.loadFailed.title)).toBeInTheDocument();
    expect(screen.queryByRole('grid', { name: text.gridLabel })).not.toBeInTheDocument();
  });

  it('tells a refusal of the permission by the service without closing the session', async () => {
    const { directory } = start();
    const { user, logout } = open('/');
    await screen.findByRole('navigation', { name: messages.nav.label });
    directory.revoke('Administrator', 'staff_reviews:read');
    const link = entry();
    if (link === null) {
      throw new Error('Expected the entry of «Revisión de cédulas»');
    }
    await user.click(link);

    expect(await screen.findByText(text.forbiddenInbox)).toBeInTheDocument();
    expect(logout).not.toHaveBeenCalled();
  });

  it('asks again with «Actualizar», which waits disabled meanwhile (US1-7)', async () => {
    const { clinics, inboxRequests } = start();
    const { user } = open('/license-reviews');
    await screen.findByText('Ana López Ruiz');
    clinics.addPerson(
      simPerson({
        userId: personIdOf(9),
        firstName: 'Diana',
        paternalLastName: 'Mora',
        maternalLastName: null,
        credentials: [simCredential({ id: credentialIdOf(90), license: '1111111' })],
      }),
    );
    const release = clinics.defer();

    await user.click(refreshButton());

    await waitFor(() => {
      expect(refreshButton()).toBeDisabled();
    });
    release();
    expect(await screen.findByText('Diana Mora')).toBeInTheDocument();
    expect(refreshButton()).toBeEnabled();
    expect(inboxRequests()).toBe(2);
  });

  it('reads neither the person nor the certificate until someone reviews (FR-008)', async () => {
    const { clinics } = start();
    open('/license-reviews');
    await screen.findByText('Ana López Ruiz');

    await settle();

    expect(clinics.requestsTo('GET', /^\/api\/v1\/professional-profiles\//)).toEqual([]);
  });

  it('passes axe while it loads', async () => {
    const { clinics } = start();
    const release = clinics.defer();
    const { container } = open('/license-reviews');
    await screen.findByRole('heading', { level: 1, name: text.title });

    expect(await axe(container)).toHaveNoViolations();
    release();
  });
});
