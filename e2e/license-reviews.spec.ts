import { expect, test, type Locator, type Page } from '@playwright/test';

import { messages } from '../src/shared/messages/es';
import { account, hasAccounts } from './fixtures/accounts';
import { signIn } from './fixtures/signIn';

/**
 * «Revisión de cédulas» against the real mailySoft-clinicas (feature 029, quickstart V10 to V12).
 * Besides A1, it needs Clínicas with its 015 deployed and reachable through `VITE_CLINICS_API_URL`,
 * maily-system-api for the plans, and `staff_reviews:read`, `write` and `delete` in the role of A1
 * (the 015 gives them to Administrator as to Support). The people come from the environment: test
 * doctors of a plan Individual with a test PDF, never a real certificate (quickstart). It verifies
 * a pending license and withdraws that verification in the same review, so it leaves the person as
 * it found her (constitution VII); it never rejects, because the doctor would see the reason.
 */
const text = messages.licenseReviews;

test.skip(!hasAccounts('A1'), 'Needs E2E_AUTH0_USER_A1 and E2E_AUTH0_PASSWORD_A1');

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The buttons whose accessible name starts with the given label, without what follows it. */
function startingWith(scope: Page | Locator, label: string): Locator {
  return scope.getByRole('button', { name: new RegExp(`^${escapeRegExp(label)}`) });
}

/** What follows the label in the accessible name of the button: the person or the license. */
async function nameAfter(button: Locator, label: string): Promise<string> {
  const name = await button.getAttribute('aria-label');
  if (!name?.startsWith(label)) {
    throw new Error(`Expected a button named «${label}…»`);
  }
  return name.slice(label.length);
}

/** Signs in as A1 on the way to the inbox, and waits until it shows its people or says none. */
async function openInbox(page: Page): Promise<{ readonly empty: boolean }> {
  await page.goto('/license-reviews');
  await signIn(page, account('A1'));
  await expect(page).toHaveURL(/\/license-reviews$/);
  await expect(page.getByRole('heading', { level: 1, name: text.title })).toBeVisible();
  const grid = page.getByRole('grid', { name: text.gridLabel });
  const empty = page.getByText(text.empty);
  await expect(grid.or(empty)).toBeVisible();
  return { empty: await empty.isVisible() };
}

test.describe('«Revisión de cédulas» (A1)', () => {
  test('V10: shows the inbox of Clínicas, or says nobody is pending', async ({ page }) => {
    await openInbox(page);

    await expect(page.getByText(text.notConfigured)).toHaveCount(0);
    await expect(page.getByText(text.loadFailed.title)).toHaveCount(0);
    await expect(page.getByText(text.forbiddenInbox)).toHaveCount(0);
  });

  test('V11 and V12: shows the certificate, verifies a pending license and withdraws it', async ({
    page,
  }) => {
    const { empty } = await openInbox(page);
    test.skip(empty, 'Nobody is pending in this environment: load a test doctor (quickstart)');

    const reviewButton = startingWith(page, text.reviewPerson('')).first();
    const person = await nameAfter(reviewButton, text.reviewPerson(''));
    await reviewButton.click();
    const review = page.getByRole('dialog', { name: person });
    await expect(review.getByTitle(text.dialog.certificateFrame(person))).toBeVisible();

    const verifyButton = startingWith(review, text.actions.verifyLabel('')).first();
    const license = await nameAfter(verifyButton, text.actions.verifyLabel(''));
    await verifyButton.click();
    const verify = page.getByRole('dialog', { name: text.verify.title });
    await verify.getByRole('button', { name: text.verify.confirm }).click();
    await expect(page.getByText(text.verify.done(license, person))).toBeVisible();

    await review.getByRole('button', { name: text.actions.withdrawLabel(license) }).click();
    const withdraw = page.getByRole('dialog', { name: text.withdraw.title });
    await withdraw.getByRole('button', { name: text.withdraw.confirm }).click();
    await expect(page.getByText(text.withdraw.done(license, person))).toBeVisible();
    await expect(
      review.getByRole('button', { name: text.actions.verifyLabel(license) }),
    ).toBeVisible();
  });
});
