import { configure, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeAll, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { messages } from '@/shared/messages/es';
import {
  CLINICS_API_BASE_URL,
  createLicenseReviewsMock,
  credentialIdOf,
  INDIVIDUAL_CLINIC_ID,
  INDIVIDUAL_ORGANIZATION_ID,
  personIdOf,
  UNAM,
} from '@/test/handlers/licenseReviews';
import { ADMIN_SUB, createUsersDirectoryMock } from '@/test/handlers/usersDirectory';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';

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
const ANA = 'Ana López Ruiz';
const DEGREE = 'Carrera · Médico Cirujano';
const REVIEW = /\/maily-review$/;

function start(grant: readonly string[] = ['staff_reviews:read', 'staff_reviews:write']) {
  const directory = createUsersDirectoryMock();
  for (const permission of grant) {
    directory.grant('Administrator', permission);
  }
  const clinics = createLicenseReviewsMock({ directory });
  return { directory, clinics };
}

/** Opens the inbox and the review of a person, and waits for its licenses. */
async function openReview(name = ANA) {
  const app = renderApp({ url: '/license-reviews', sub: ADMIN_SUB, signedIn: true });
  await app.user.click(await screen.findByRole('button', { name: text.reviewPerson(name) }));
  const review = await screen.findByRole('dialog', { name });
  await within(review).findByRole('list', { name: text.dialog.credentialsTitle });
  return { ...app, review };
}

/** The item of a license in the review. */
function itemOf(review: HTMLElement, license: string): HTMLElement {
  const item = within(review)
    .getAllByRole('listitem')
    .find((candidate) => within(candidate).queryByText(text.dialog.license(license)) !== null);
  if (item === undefined) {
    throw new Error(`Expected the license ${license}`);
  }
  return item;
}

async function confirmVerify(app: Awaited<ReturnType<typeof openReview>>) {
  await app.user.click(
    within(app.review).getByRole('button', { name: text.actions.verifyLabel('1234567') }),
  );
  const confirm = await screen.findByRole('dialog', { name: text.verify.title });
  await app.user.click(within(confirm).getByRole('button', { name: text.verify.confirm }));
  return confirm;
}

describe('verify a license (US3)', { timeout: 30_000 }, () => {
  it('asks to confirm, naming the person and the license, and sends what was seen (US3-1, FR-011)', async () => {
    const { clinics } = start();
    const app = await openReview();
    await app.user.click(
      within(app.review).getByRole('button', { name: text.actions.verifyLabel('1234567') }),
    );
    const confirm = await screen.findByRole('dialog', { name: text.verify.title });

    expect(
      within(confirm).getByText(text.verify.message('1234567', DEGREE, ANA)),
    ).toBeInTheDocument();
    expect(await axe(app.container)).toHaveNoViolations();
    await app.user.click(within(confirm).getByRole('button', { name: text.verify.confirm }));

    expect(await screen.findByText(text.verify.done('1234567', ANA))).toBeInTheDocument();
    expect(clinics.requestsTo('PUT', REVIEW)[0]?.body).toEqual({
      status: 'verified',
      license: '1234567',
      reason: null,
      institution_id: UNAM.id,
      institution_name: null,
    });
    const degree = itemOf(app.review, '1234567');
    expect(
      await within(degree).findByText(text.dialog.status.verifiedByMaily('1 dic 2026')),
    ).toBeInTheDocument();
    expect(within(degree).queryByText(text.dialog.pendingMark)).not.toBeInTheDocument();
  });

  it('sends one request for a double click, and the confirmation waits meanwhile (US3-7)', async () => {
    const { clinics } = start();
    const app = await openReview();
    await app.user.click(
      within(app.review).getByRole('button', { name: text.actions.verifyLabel('1234567') }),
    );
    const confirm = await screen.findByRole('dialog', { name: text.verify.title });
    const release = clinics.defer();

    await app.user.dblClick(within(confirm).getByRole('button', { name: text.verify.confirm }));

    expect(clinics.requestsTo('PUT', REVIEW)).toHaveLength(1);
    expect(within(confirm).getByRole('button', { name: messages.common.cancel })).toBeDisabled();
    release();
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: text.verify.title })).not.toBeInTheDocument();
    });
    expect(clinics.requestsTo('PUT', REVIEW)).toHaveLength(1);
  });

  it('refuses a license that changed meanwhile and shows the new one (US3-3, SC-004)', async () => {
    const { clinics } = start();
    const app = await openReview();
    clinics.changeCredential(personIdOf(1), credentialIdOf(1), { license: '7777777' });

    await confirmVerify(app);

    expect(await screen.findByText(text.errors.changed)).toBeInTheDocument();
    expect(await within(app.review).findByText(text.dialog.license('7777777'))).toBeInTheDocument();
    expect(clinics.state.reviews()).toEqual([]);
  });

  it('refuses an institution that changed meanwhile, with the same license (SC-004, analyze G3)', async () => {
    const { clinics } = start();
    const app = await openReview();
    clinics.changeCredential(personIdOf(1), credentialIdOf(1), {
      institution: { id: null, name: 'Otra Universidad', shortName: null },
    });

    await confirmVerify(app);

    expect(await screen.findByText(text.errors.changed)).toBeInTheDocument();
    expect(await within(app.review).findByText('Otra Universidad')).toBeInTheDocument();
    expect(clinics.state.reviews()).toEqual([]);
  });

  it('tells a person without a certificate any more, and reads the person again (US3-4)', async () => {
    const { clinics } = start();
    const app = await openReview();
    const readsBefore = clinics.requestsTo(
      'GET',
      `/api/v1/professional-profiles/${personIdOf(1)}`,
    ).length;
    clinics.setCertificate(personIdOf(1), null);

    await confirmVerify(app);

    expect(await screen.findByText(text.errors.cannotReview)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        clinics.requestsTo('GET', `/api/v1/professional-profiles/${personIdOf(1)}`).length,
      ).toBeGreaterThan(readsBefore);
    });
  });

  it('tells a person no longer active in the clinic (US3-4)', async () => {
    const { clinics } = start();
    const app = await openReview();
    clinics.deactivate(personIdOf(1), INDIVIDUAL_CLINIC_ID);

    await confirmVerify(app);

    expect(await screen.findByText(text.errors.gone)).toBeInTheDocument();
  });

  it('tells a refusal of the permission without closing the session (US3-5)', async () => {
    const { directory } = start();
    const app = await openReview();
    directory.revoke('Administrator', 'staff_reviews:write');

    await confirmVerify(app);

    expect(await screen.findByText(text.errors.forbidden)).toBeInTheDocument();
    expect(app.logout).not.toHaveBeenCalled();
  });

  it('tells a service that does not answer, keeping the confirmation to try again', async () => {
    const { clinics } = start();
    const app = await openReview();
    clinics.failNext({ method: 'PUT', path: REVIEW, status: 503, code: 'dependency_unavailable' });

    const confirm = await confirmVerify(app);

    expect(await screen.findByText(text.errors.failed)).toBeInTheDocument();
    expect(confirm).toBeInTheDocument();
    expect(clinics.requestsTo('PUT', REVIEW)).toHaveLength(1);
  });

  it('takes the person out of the inbox once nothing is pending (US3-6)', async () => {
    start();
    const app = await openReview('Berta Díaz');
    await app.user.click(
      within(app.review).getByRole('button', { name: text.actions.verifyLabel('7654321') }),
    );
    const confirm = await screen.findByRole('dialog', { name: text.verify.title });
    await app.user.click(within(confirm).getByRole('button', { name: text.verify.confirm }));
    await screen.findByText(text.verify.done('7654321', 'Berta Díaz'));

    await app.user.click(within(app.review).getByRole('button', { name: text.dialog.close }));

    // While a dialog closes, MUI hides the page behind it from the queries by role: wait for it first.
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByRole('button', { name: text.reviewPerson(ANA) })).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: text.reviewPerson('Berta Díaz') }),
      ).not.toBeInTheDocument();
    });
  });

  it('offers neither verifying nor rejecting with staff_reviews:read alone (US3-5)', async () => {
    start(['staff_reviews:read']);
    const app = await openReview();

    expect(
      within(app.review).queryByRole('button', { name: text.actions.verifyLabel('1234567') }),
    ).not.toBeInTheDocument();
    expect(
      within(app.review).queryByRole('button', { name: text.actions.rejectLabel('1234567') }),
    ).not.toBeInTheDocument();
  });
});

describe('reject a license (US3)', { timeout: 30_000 }, () => {
  async function openReject() {
    const started = start();
    const app = await openReview();
    await app.user.click(
      within(app.review).getByRole('button', { name: text.actions.rejectLabel('1234567') }),
    );
    const form = await screen.findByRole('dialog', {
      name: text.reject.title('1234567', DEGREE, ANA),
    });
    const reason = within(form).getByRole('textbox', { name: text.reject.reasonLabel });
    const submit = () =>
      app.user.click(within(form).getByRole('button', { name: text.reject.confirm }));
    return { ...started, app, form, reason, submit };
  }

  it('asks for a reason in a dialog that names the license, and says the person will read it (US3-2, FR-012)', async () => {
    const { app, form } = await openReject();

    expect(within(form).getByText(text.reject.counter(0))).toBeInTheDocument();
    expect(within(form).getByText(text.reject.reasonHelp(ANA))).toBeInTheDocument();
    expect(await axe(app.container)).toHaveNoViolations();
  });

  it.each([
    ['no reason', '', text.reject.reasonRequired],
    ['only spaces', '   ', text.reject.reasonRequired],
    ['301 characters', 'a'.repeat(301), text.reject.reasonTooLong],
  ])('does not send %s', async (_case, value, error) => {
    const { app, form, reason, submit, clinics } = await openReject();
    if (value !== '') {
      await app.user.click(reason);
      await app.user.paste(value);
    }

    await submit();

    expect(await within(form).findByText(error)).toBeInTheDocument();
    expect(clinics.requestsTo('PUT', REVIEW)).toEqual([]);
  });

  it('sends the reason trimmed, and the license shows the rejection without the mark «Pendiente»', async () => {
    const { app, reason, submit, clinics } = await openReject();
    await app.user.type(reason, '  La constancia no muestra esta cédula  ');

    await submit();

    expect(await screen.findByText(text.reject.done('1234567', ANA))).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: text.reject.title('1234567', DEGREE, ANA) }),
      ).not.toBeInTheDocument();
    });
    expect(clinics.requestsTo('PUT', REVIEW)[0]?.body).toMatchObject({
      status: 'rejected',
      reason: 'La constancia no muestra esta cédula',
    });
    const degree = itemOf(app.review, '1234567');
    expect(
      await within(degree).findByText(
        text.dialog.rejectedHere('La constancia no muestra esta cédula'),
      ),
    ).toBeInTheDocument();
    expect(within(degree).queryByText(text.dialog.pendingMark)).not.toBeInTheDocument();
  });

  it('refuses a license that changed meanwhile (SC-004)', async () => {
    const { app, reason, submit, clinics } = await openReject();
    clinics.changeCredential(personIdOf(1), credentialIdOf(1), { license: '7777777' });
    await app.user.type(reason, 'No coincide');

    await submit();

    expect(await screen.findByText(text.errors.changed)).toBeInTheDocument();
    expect(await within(app.review).findByText(text.dialog.license('7777777'))).toBeInTheDocument();
  });

  it('puts a refusal of the data under the reason, whatever field the service names (research D11)', async () => {
    const { app, form, reason, submit } = await openReject();
    server.use(
      http.put(
        `${CLINICS_API_BASE_URL}/api/v1/professional-profiles/:userId/credentials/:credentialId/maily-review`,
        () =>
          HttpResponse.json(
            {
              code: 'validation_error',
              message: 'Hay datos que no son válidos.',
              errors: [{ field: 'body', message: 'El motivo puede tener hasta 300 caracteres.' }],
            },
            { status: 422 },
          ),
      ),
    );
    await app.user.type(reason, 'No coincide');

    await submit();

    expect(await within(form).findByText(text.reject.reasonRefused)).toBeInTheDocument();
    expect(form).toBeInTheDocument();
  });
});

describe('withdraw a verification of Maily (US4)', { timeout: 30_000 }, () => {
  const ALL = ['staff_reviews:read', 'staff_reviews:write', 'staff_reviews:delete'];
  const withdrawButton = (review: HTMLElement) =>
    within(review).queryByRole('button', { name: text.actions.withdrawLabel('1234567') });

  /** Ana with her degree verified by Maily before the review opens. */
  function startVerified(grant: readonly string[] = ALL) {
    const started = start(grant);
    started.clinics.state.putMailyReview(credentialIdOf(1), {
      status: 'verified',
      reason: null,
      license: '1234567',
    });
    return started;
  }

  async function confirmWithdraw(app: Awaited<ReturnType<typeof openReview>>) {
    await app.user.click(withdrawButton(app.review) ?? app.review);
    const confirm = await screen.findByRole('dialog', { name: text.withdraw.title });
    await app.user.click(within(confirm).getByRole('button', { name: text.withdraw.confirm }));
    return confirm;
  }

  it('asks to confirm naming the person and the license, withdraws it and the license is unverified again (US4-1)', async () => {
    const { clinics } = startVerified();
    const app = await openReview();
    await app.user.click(withdrawButton(app.review) ?? app.review);
    const confirm = await screen.findByRole('dialog', { name: text.withdraw.title });

    expect(within(confirm).getByText(text.withdraw.message('1234567', ANA))).toBeInTheDocument();
    expect(await axe(app.container)).toHaveNoViolations();
    await app.user.click(within(confirm).getByRole('button', { name: text.withdraw.confirm }));

    expect(await screen.findByText(text.withdraw.done('1234567', ANA))).toBeInTheDocument();
    expect(clinics.requestsTo('DELETE', REVIEW).map((request) => request.search)).toEqual([
      `?clinic_id=${INDIVIDUAL_CLINIC_ID}`,
    ]);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: text.withdraw.title })).not.toBeInTheDocument();
    });
    const degree = itemOf(app.review, '1234567');
    expect(await within(degree).findByText(text.dialog.status.unverified)).toBeInTheDocument();
    expect(clinics.state.reviews()).toEqual([]);
  });

  it('offers to withdraw only a verification of Maily, never one of an organization (US4-2)', async () => {
    const { clinics } = start(ALL);
    clinics.addReview({
      credentialId: credentialIdOf(1),
      scope: {
        kind: 'organization',
        organizationId: INDIVIDUAL_ORGANIZATION_ID,
        organizationName: 'Consultorio Ana',
      },
      status: 'verified',
      reason: null,
      license: '1234567',
      reviewedAt: '2026-11-20T09:00:00.000Z',
    });
    const app = await openReview();

    expect(withdrawButton(app.review)).not.toBeInTheDocument();
    expect(
      within(app.review).getByRole('button', { name: text.actions.verifyLabel('1234567') }),
    ).toBeInTheDocument();
  });

  it('offers no withdrawing without staff_reviews:delete (US4-3)', async () => {
    startVerified(['staff_reviews:read', 'staff_reviews:write']);
    const app = await openReview();

    expect(withdrawButton(app.review)).not.toBeInTheDocument();
  });

  it('with read and delete but not write, offers withdrawing and neither verifying nor rejecting (SC-002)', async () => {
    startVerified(['staff_reviews:read', 'staff_reviews:delete']);
    const app = await openReview();

    expect(withdrawButton(app.review)).toBeInTheDocument();
    expect(
      within(app.review).queryByRole('button', { name: text.actions.verifyLabel('AB-1234') }),
    ).not.toBeInTheDocument();
  });

  it('tells a person no longer active in the clinic', async () => {
    const { clinics } = startVerified();
    const app = await openReview();
    clinics.deactivate(personIdOf(1), INDIVIDUAL_CLINIC_ID);

    await confirmWithdraw(app);

    expect(await screen.findByText(text.errors.gone)).toBeInTheDocument();
  });

  it('tells a refusal of the permission without closing the session', async () => {
    const { directory } = startVerified();
    const app = await openReview();
    directory.revoke('Administrator', 'staff_reviews:delete');

    await confirmWithdraw(app);

    expect(await screen.findByText(text.errors.forbidden)).toBeInTheDocument();
    expect(app.logout).not.toHaveBeenCalled();
  });

  it('tells a service that does not answer, keeping the confirmation to try again', async () => {
    const { clinics } = startVerified();
    const app = await openReview();
    clinics.failNext({
      method: 'DELETE',
      path: REVIEW,
      status: 503,
      code: 'dependency_unavailable',
    });

    const confirm = await confirmWithdraw(app);

    expect(await screen.findByText(text.errors.failed)).toBeInTheDocument();
    expect(confirm).toBeInTheDocument();
    expect(clinics.state.reviews()).toHaveLength(1);
  });
});
