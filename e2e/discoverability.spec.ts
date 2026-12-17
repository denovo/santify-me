import { expect, test } from '@playwright/test';

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('homepage and privacy notice are readable and linked', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('free Christmas profile picture maker');
    await expect(page.getByRole('main')).toContainText('up to 12 faces');
    await page.getByText('Frequently asked questions').click();
    await expect(page.getByText(/two to six people/)).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://santify.me/',
    );

    await page.getByRole('link', { name: 'Read the privacy notice' }).click();
    await expect(page.getByRole('heading', { name: 'Privacy notice', level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('does not upload or keep copies');
    await page.getByRole('link', { name: 'Back to Santify Me!' }).click();
    await expect(page.getByRole('main')).toContainText('up to 12 faces');
  });
});

test('crawler endpoints return their own content and unknown paths return 404', async ({
  request,
}) => {
  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(robots.headers()['content-type']).toContain('text/plain');
  expect(await robots.text()).toContain('Sitemap: https://santify.me/sitemap.xml');

  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()['content-type']).toContain('xml');
  expect(await sitemap.text()).toContain('<loc>https://santify.me/privacy.html</loc>');

  for (const path of ['/llms.txt', '/nonexistent-path']) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

test('the guide is available when Angular runs and stays out of the editor', async ({ page }) => {
  await page.goto('/');
  const guide = page.getByRole('complementary');
  await expect(guide).toBeVisible();
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await expect(guide).toBeHidden();
});
