import { configure, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { messages } from '@/shared/messages/es';
import {
  createLicenseReviewsMock,
  credentialIdOf,
  defaultPeople,
  INDIVIDUAL_CLINIC_ID,
  INDIVIDUAL_ORGANIZATION_ID,
  NOT_PDF_BYTES,
  personIdOf,
  simCredential,
  simPerson,
  type LicenseReviewsInitial,
} from '@/test/handlers/licenseReviews';
import { ADMIN_SUB, createUsersDirectoryMock } from '@/test/handlers/usersDirectory';
import { ADMIN_ID } from '@/test/handlers/usersDirectory/seed';
import { renderApp } from '@/test/renderApp';

beforeAll(async () => {
  configure({ asyncUtilTimeout: 10_000 });
  await Promise.all([
    import('@/features/license-reviews'),
    import('@/features/license-reviews/pages/LicenseReviewsPage'),
    import('@/features/home'),
    import('@/features/users'),
  ]);
}, 90_000);

afterEach(() => {
  vi.restoreAllMocks();
});

const text = messages.licenseReviews;
const dialogText = text.dialog;
const ANA = 'Ana López Ruiz';
const profilePath = (userId = personIdOf(1)) => `/api/v1/professional-profiles/${userId}`;
const certificatePath = (userId = personIdOf(1)) => `${profilePath(userId)}/license-certificate`;

function start(initial: LicenseReviewsInitial = defaultPeople()) {
  const directory = createUsersDirectoryMock();
  directory.grant('Administrator', 'staff_reviews:read');
  return createLicenseReviewsMock({ directory, initial });
}

/** Opens the inbox and the review of a person, as Soporte does. */
async function openReview(name = ANA) {
  const app = renderApp({ url: '/license-reviews', sub: ADMIN_SUB, signedIn: true });
  const reviewButton = await screen.findByRole('button', { name: text.reviewPerson(name) });
  await app.user.click(reviewButton);
  const dialog = await screen.findByRole('dialog', { name });
  return { ...app, dialog, reviewButton };
}

/** The items of the list of licenses, in order. */
async function credentialItems(dialog: HTMLElement): Promise<HTMLElement[]> {
  const list = await within(dialog).findByRole('list', { name: dialogText.credentialsTitle });
  return within(list).getAllByRole('listitem');
}

/** Three failures in a row of the path: the first answer and the two retries of a GET. */
function failThrice(clinics: ReturnType<typeof start>, path: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    clinics.failNext({ method: 'GET', path, status: 503, code: 'dependency_unavailable' });
  }
}

describe('the review of a person (US2)', { timeout: 30_000 }, () => {
  it('opens labelled by the name, with the focus on it and the date of the certificate (US2-1)', async () => {
    start();
    const { dialog } = await openReview();

    const heading = within(dialog).getByRole('heading', { level: 2, name: ANA });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
    expect(
      within(dialog).getByText(dialogText.certificateUploaded('12 nov 2026')),
    ).toBeInTheDocument();
  });

  it('shows every credential, the degrees first, with its license, institution and state (US2-1)', async () => {
    const clinics = start();
    clinics.state.putMailyReview(credentialIdOf(2), {
      status: 'verified',
      reason: null,
      license: 'AB-1234',
    });
    clinics.addPerson(
      simPerson({
        userId: personIdOf(2),
        firstName: 'Berta',
        paternalLastName: 'Díaz',
        maternalLastName: null,
        certificate: {
          uploadedAt: '2026-11-20T10:00:00Z',
          bytes: new TextEncoder().encode('%PDF-'),
          contentType: 'application/pdf',
        },
        credentials: [simCredential({ id: credentialIdOf(4), license: '7654321' })],
      }),
    );
    const { dialog } = await openReview();

    const [degree, pediatrics, neonatology] = await credentialItems(dialog);
    if (degree === undefined || pediatrics === undefined || neonatology === undefined) {
      throw new Error('Expected three credentials');
    }
    expect(within(degree).getByText('Carrera · Médico Cirujano')).toBeInTheDocument();
    expect(within(degree).getByText(dialogText.primary)).toBeInTheDocument();
    expect(within(degree).getByText(dialogText.license('1234567'))).toBeInTheDocument();
    expect(within(degree).getByText('UNAM')).toBeInTheDocument();
    expect(within(degree).getByText(dialogText.status.unverified)).toBeInTheDocument();
    expect(within(degree).getByText(dialogText.pendingMark)).toBeInTheDocument();

    expect(within(pediatrics).getByText('Especialidad · Pediatría')).toBeInTheDocument();
    expect(within(pediatrics).getByText('Hospital Infantil de México')).toBeInTheDocument();
    expect(
      within(pediatrics).getByText(dialogText.status.verifiedByMaily('1 dic 2026')),
    ).toBeInTheDocument();
    expect(within(pediatrics).queryByText(dialogText.pendingMark)).not.toBeInTheDocument();

    expect(within(neonatology).getByText(dialogText.noLicense)).toBeInTheDocument();
    expect(within(neonatology).getByText(dialogText.noInstitution)).toBeInTheDocument();
    expect(within(neonatology).queryByText(dialogText.pendingMark)).not.toBeInTheDocument();
  });

  it('shows the verification of an organization with its name', async () => {
    const clinics = start();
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
    const { dialog } = await openReview();

    const [degree] = await credentialItems(dialog);
    expect(
      within(degree ?? dialog).getByText(
        dialogText.status.verifiedByOrganization('Consultorio Ana', '20 nov 2026'),
      ),
    ).toBeInTheDocument();
  });

  it('shows the certificate in the dialog, from an address blob: (FR-008, research D4)', async () => {
    start();
    const { dialog, container } = await openReview();

    const frame = await within(dialog).findByTitle(dialogText.certificateFrame(ANA));
    expect(frame.tagName).toBe('IFRAME');
    expect(frame.getAttribute('src')).toMatch(/^blob:/);
    expect(frame).not.toHaveAttribute('sandbox');
    expect(within(dialog).queryByRole('button', { name: /descargar/i })).not.toBeInTheDocument();
    await credentialItems(dialog);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('never shows a file that is not a PDF, and the licenses are still there (FR-010)', async () => {
    const clinics = start();
    clinics.setCertificate(personIdOf(1), {
      uploadedAt: '2026-11-12T16:30:00Z',
      bytes: NOT_PDF_BYTES,
      contentType: 'application/pdf',
    });
    const { dialog, container } = await openReview();

    expect(await within(dialog).findByText(dialogText.certificateNotPdf)).toBeInTheDocument();
    expect(within(dialog).queryByTitle(dialogText.certificateFrame(ANA))).not.toBeInTheDocument();
    expect(await credentialItems(dialog)).toHaveLength(3);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says the certificate is gone, offering to refresh the inbox', async () => {
    const clinics = start();
    const app = renderApp({ url: '/license-reviews', sub: ADMIN_SUB, signedIn: true });
    const reviewButton = await screen.findByRole('button', { name: text.reviewPerson(ANA) });
    clinics.setCertificate(personIdOf(1), null);
    await app.user.click(reviewButton);
    const dialog = await screen.findByRole('dialog', { name: ANA });

    expect(await within(dialog).findByText(dialogText.certificateGone)).toBeInTheDocument();
    expect(
      within(dialog).getAllByRole('button', { name: dialogText.refreshInbox }).length,
    ).toBeGreaterThan(0);
  });

  it('retries the certificate when it failed, which is another read (consumo §3)', async () => {
    const clinics = start();
    failThrice(clinics, certificatePath());
    const { dialog, user } = await openReview();

    expect(await within(dialog).findByText(dialogText.certificateFailed)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: messages.common.retry }));

    expect(await within(dialog).findByTitle(dialogText.certificateFrame(ANA))).toBeInTheDocument();
    expect(clinics.requestsTo('GET', certificatePath())).toHaveLength(4);
  });

  it('shows the loading of the licenses with the name and the date already there', async () => {
    const clinics = start();
    const app = renderApp({ url: '/license-reviews', sub: ADMIN_SUB, signedIn: true });
    const reviewButton = await screen.findByRole('button', { name: text.reviewPerson(ANA) });
    const release = clinics.defer();
    await app.user.click(reviewButton);
    const dialog = await screen.findByRole('dialog', { name: ANA });

    expect(within(dialog).getByText(dialogText.profileLoading)).toBeInTheDocument();
    expect(
      within(dialog).getByText(dialogText.certificateUploaded('12 nov 2026')),
    ).toBeInTheDocument();
    expect(await axe(app.container)).toHaveNoViolations();
    release();
    expect(await credentialItems(dialog)).toHaveLength(3);
  });

  it('offers «Reintentar» when the person could not be read, and shows the licenses after (constitution VI)', async () => {
    const clinics = start();
    failThrice(clinics, profilePath());
    const { dialog, user } = await openReview();

    expect(await within(dialog).findByText(dialogText.profileFailed)).toBeInTheDocument();
    await user.click(
      within(dialog).getAllByRole('button', { name: messages.common.retry })[0] ?? dialog,
    );

    expect(await credentialItems(dialog)).toHaveLength(3);
  });

  it('says the person can no longer be reviewed, and refreshing the inbox closes the review (US2-4)', async () => {
    const clinics = start();
    const app = renderApp({ url: '/license-reviews', sub: ADMIN_SUB, signedIn: true });
    const reviewButton = await screen.findByRole('button', { name: text.reviewPerson(ANA) });
    clinics.deactivate(personIdOf(1), INDIVIDUAL_CLINIC_ID);
    await app.user.click(reviewButton);
    const dialog = await screen.findByRole('dialog', { name: ANA });

    expect(await within(dialog).findByText(dialogText.gone)).toBeInTheDocument();
    await app.user.click(
      within(dialog).getAllByRole('button', { name: dialogText.refreshInbox })[0] ?? dialog,
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: text.reviewPerson(ANA) }),
      ).not.toBeInTheDocument();
    });
  });

  it('is read only for whoever is the person: nobody reviews their own licenses (FR-003)', async () => {
    start({
      people: [
        simPerson({
          userId: ADMIN_ID,
          firstName: 'Admin',
          paternalLastName: 'Sistema',
          maternalLastName: null,
        }),
      ],
    });
    const { dialog, container } = await openReview('Admin Sistema');

    expect(await within(dialog).findByText(dialogText.ownProfile)).toBeInTheDocument();
    await credentialItems(dialog);
    expect(await axe(container)).toHaveNoViolations();
  });

  it.each([
    [
      'the button',
      async (user: ReturnType<typeof renderApp>['user'], dialog: HTMLElement) => {
        await user.click(within(dialog).getByRole('button', { name: dialogText.close }));
      },
    ],
    [
      'Escape',
      async (user: ReturnType<typeof renderApp>['user']) => {
        await user.keyboard('{Escape}');
      },
    ],
  ])(
    'closes with %s, gives the focus back to «Revisar» and revokes the address of the certificate (FR-009)',
    async (_how, close) => {
      start();
      const revoke = vi.spyOn(URL, 'revokeObjectURL');
      const { dialog, user, reviewButton } = await openReview();
      const frame = await within(dialog).findByTitle(dialogText.certificateFrame(ANA));
      const address = frame.getAttribute('src');

      await close(user, dialog);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(reviewButton).toHaveFocus();
      expect(revoke).toHaveBeenCalledWith(address);
    },
  );
});
