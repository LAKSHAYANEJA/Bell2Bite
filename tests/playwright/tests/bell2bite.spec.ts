import { expect, test } from '@playwright/test';

const TECHNICAL_JARGON = [
  'postgresql',
  'postgres',
  'redis',
  'fastapi',
  'oauth',
  'pkce',
  'json-rpc',
  'opentelemetry',
  'prometheus',
  'sqlite',
];

test.describe('Bell2Bite Web & Partner E2E Verification', () => {
  test('Public login page renders without console errors or technical jargon & captures clean timings', async ({ page }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page.getByText(/BELL2BITE/i).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Admin \/ Partner Portal Login/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Privacy Policy/i })).toBeVisible();

    const bodyText = (await page.locator('body').innerText()).toLowerCase();
    for (const word of TECHNICAL_JARGON) {
      expect(bodyText, `Must not expose "${word}" in student UI`).not.toContain(word);
    }

    const timing = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return nav
        ? {
            ttfb: nav.responseStart - nav.requestStart,
            domInteractive: nav.domInteractive - nav.startTime,
          }
        : { ttfb: 0, domInteractive: 0 };
    });
    expect(timing.ttfb).toBeLessThan(3000);
    expect(timing.domInteractive).toBeLessThan(5000);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors.filter((e) => !e.includes('Failed to load resource'))).toEqual([]);
  });

  test('Register, Forgot Password & Privacy compliance pages render cleanly', async ({ page }) => {
    await page.goto('/register', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();

    await page.goto('/forgot-password', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('input[type="email"]')).toBeVisible();

    await page.goto('/privacy', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Instant Account & Data Deletion/i)).toBeVisible();
    await expect(page.getByText(/Optional Swiggy Account Link/i)).toBeVisible();
  });

  test('Partner Admin Portal (/partner/) mounts Vue 3 portal cleanly', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/partner/', { waitUntil: 'networkidle' });
    await expect(page.locator('#app')).not.toBeEmpty();
    const text = await page.locator('body').innerText();
    expect(text.length).toBeGreaterThan(25);
    expect(pageErrors).toEqual([]);
  });
});
