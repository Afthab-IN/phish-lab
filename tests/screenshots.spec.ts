import { expect, test, type Page } from '@playwright/test';

// Writes the README screenshots. Run with: pnpm screenshots (needs a fresh build on port 5403).
const shots: {
  name: string;
  path: string;
  prepare?: (page: Page) => Promise<void>;
}[] = [
  { name: 'overview', path: '/' },
  {
    name: 'try-it-debrief',
    path: '/try',
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Open the inbox' }).click();
      await page.getByRole('button', { name: /ChartWell EHR Support/ }).click();
      await page.getByRole('link', { name: 'Re-validate my ChartWell access' }).click();
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByRole('heading', { name: 'This was a practice phish.' })).toBeVisible();
      await page.waitForTimeout(400);
    },
  },
  { name: 'campaign-timelapse', path: '/campaigns/c-2026-q4' },
  { name: 'analytics', path: '/analytics' },
];

for (const shot of shots) {
  test(shot.name, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(shot.path);
    await page.waitForLoadState('networkidle');
    if (shot.prepare) await shot.prepare(page);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `docs/screenshots/${shot.name}.png` });
  });
}
