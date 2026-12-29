import { expect, test } from '@playwright/test';
import { QUESTION_BANK } from '../src/domain/quiz';
import { dumpBrowserStorage, expectNoErrors, watchConsole } from './helpers';

test('overview loads with the start here panel and every page renders under the CSP', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Phishing practice, run like a lab.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();
  await expect(page.getByText('Human risk score', { exact: false }).first()).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Primary' });
  for (const [link, heading] of [
    ['Campaigns', 'Campaigns'],
    ['Lures', 'Lure library'],
    ['Analytics', 'Results analytics'],
    ['Training', 'Training loop'],
    ['Try it yourself', 'Could you spot the phish?'],
    ['Ethics', 'Ethics and safety'],
    ['Report', 'Security awareness program, 2026'],
  ] as const) {
    await nav.getByRole('link', { name: link, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  await expectNoErrors(errors);
});

test('try it yourself: a typed password is never stored, and the debrief shows the red flags', async ({
  page,
}) => {
  const errors = watchConsole(page);
  const secret = 'Correct-Horse-Battery-9931';
  await page.goto('/try');
  await page.getByRole('button', { name: 'Open the inbox' }).click();
  await page.getByRole('button', { name: /ChartWell EHR Support/ }).click();
  await page.getByRole('link', { name: 'Re-validate my ChartWell access' }).click();
  await page.getByTestId('lookalike-password').fill(secret);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('heading', { name: 'This was a practice phish.' })).toBeVisible();
  await expect(page.getByText('Lookalike sender').first()).toBeVisible();

  await page.getByRole('button', { name: 'Report it now' }).click();
  await page.getByRole('button', { name: /SwiftParcel/ }).click();
  await page.getByRole('button', { name: 'Report phishing' }).click();
  await page.getByRole('button', { name: 'Finish and score' }).click();
  await expect(page.getByText(/You scored \d+ of \d+/)).toBeVisible();

  const stored = await dumpBrowserStorage(page);
  expect(stored).toContain('ehr-downtime'); // the attempt itself was saved
  expect(stored).not.toContain(secret);
  await expectNoErrors(errors);
});

test('campaign builder launches a simulation and plays it back', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/lures/vendor-invoice');
  await page.getByRole('link', { name: 'Use in a campaign' }).click();
  await expect(page.getByRole('heading', { name: 'Plan a campaign' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Vendor invoice and bank change/ })).toBeChecked();

  await page.getByLabel('Campaign name').fill('Smoke test campaign');
  await expect(page.getByText('Sent in working hours')).toBeVisible();
  await page.getByRole('button', { name: 'Run simulation' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Smoke test campaign' })).toBeVisible();
  await expect(page.getByText('FIG. 1 TIME-LAPSE', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: 'Campaigns', exact: true }).first().click();
  await expect(page.getByRole('link', { name: 'Smoke test campaign' })).toBeVisible();
  await expectNoErrors(errors);
});

test('sensitive lures are blocked until HR signs off', async ({ page }) => {
  await page.goto('/campaigns/new?template=benefits');
  await expect(page.getByText('HR sign-off needed')).toBeVisible();
  await page.getByRole('button', { name: 'Run simulation' }).click();
  await expect(page.getByText('Resolve the blocked pre-flight checks first.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Plan a campaign' })).toBeVisible();

  await page.getByLabel(/HR has signed off/).check();
  await expect(page.getByText('HR sign-off recorded')).toBeVisible();
});

test('lesson, quiz, certificate and public verification', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/training/lesson');
  await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
  for (let i = 0; i < 12; i++) {
    const next = page.getByRole('button', { name: /^(Next|Start the quiz)$/ });
    if (!(await next.isVisible())) break;
    await next.click();
  }
  const fieldsets = page.locator('form.quiz fieldset');
  await expect(fieldsets).toHaveCount(5);
  for (const fs of await fieldsets.all()) {
    const legend = (await fs.locator('legend').innerText()).replace(/^\d+\.\s*/, '');
    const q = QUESTION_BANK.find((b) => legend.includes(b.prompt));
    expect(q, `question for "${legend}"`).toBeDefined();
    const answer = q!.options.find((o) => o.id === q!.correct)!;
    await fs.getByRole('radio', { name: answer.text, exact: true }).check();
  }
  await page.getByLabel('Name on your certificate (optional)').fill('Jordan Ellis');
  await page.getByRole('button', { name: 'Submit answers' }).click();
  await expect(page.getByRole('heading', { name: 'Passed with 100%' })).toBeVisible();
  const certId = (await page.locator('.quiz__result .mono').innerText()).trim();
  expect(certId).toMatch(/^PL-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]$/);

  await page.getByRole('link', { name: 'View and print certificate' }).click();
  await expect(page.getByRole('heading', { name: 'Jordan Ellis' })).toBeVisible();

  await page.goto(`/verify/${certId.toLowerCase()}`);
  await expect(page.getByRole('heading', { name: 'Valid certificate' })).toBeVisible();
  await expect(page.getByText('Jordan Ellis')).toBeVisible();

  const last = certId.at(-1)!;
  const tampered = certId.slice(0, -1) + (last === 'A' ? 'B' : 'A');
  await page.goto(`/verify/${tampered}`);
  await expect(page.getByRole('heading', { name: 'Not a valid certificate id' })).toBeVisible();
  await expectNoErrors(errors);
});

test('revealing repeat clicker names needs a reason and is written to the audit log', async ({ page }) => {
  await page.goto('/analytics');
  await page.getByRole('button', { name: 'Reveal names' }).click();
  await page.getByRole('button', { name: 'Reveal and log' }).click();
  await expect(page.getByRole('alert')).toContainText('at least 10 characters');
  await page.getByLabel('Reason').fill('Plan private coaching for Q1');
  await page.getByRole('button', { name: 'Reveal and log' }).click();
  await expect(page.getByRole('button', { name: 'Hide names' })).toBeVisible();

  await page.goto('/ethics');
  await expect(page.locator('#audit')).toContainText('Plan private coaching for Q1');
});

test('leadership report exports CSV', async ({ page }) => {
  await page.goto('/report');
  await expect(page.getByRole('heading', { name: 'Control evidence' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Campaigns CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('phish-lab-campaigns.csv');
});

test('reset demo data restores the seeded year', async ({ page }) => {
  await page.goto('/campaigns/new');
  await page.getByLabel('Campaign name').fill('Temporary campaign');
  await page.getByRole('button', { name: 'Run simulation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Temporary campaign' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await page
    .getByRole('dialog', { name: 'Reset the demo?' })
    .getByRole('button', { name: 'Reset demo data' })
    .click();
  await expect(page.getByRole('dialog', { name: 'Reset the demo?' })).toBeHidden();
  await page.goto('/campaigns');
  await expect(page.getByRole('link', { name: 'Temporary campaign' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Q4 2026/ }).first()).toBeVisible();
});

test.describe('phone width', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  for (const path of ['/', '/analytics', '/campaigns/c-2026-q4', '/try', '/report', '/training']) {
    test(`no sideways scrolling on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
