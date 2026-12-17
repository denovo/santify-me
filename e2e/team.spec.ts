import { expect, test } from '@playwright/test';

test('the demo is exclusive to the team page and has offline instructions', async ({ page, context }) => {
  const requests: string[] = [];
  page.on('request', request => {
    if (request.url().endsWith('.mp4')) requests.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('video')).toHaveCount(0);
  const team = page.getByRole('link', { name: 'Santify your team' });
  await expect(team).toBeInViewport();
  await team.click();
  const demo = page.getByRole('button', { name: /See how to decorate a team photo/ });
  await expect(demo).toBeVisible();
  expect(requests).toEqual([]);
  await demo.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Team photo demo' });
  await expect(dialog).toBeVisible();
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(demo).toBeFocused();
  await expect(page.locator('video')).toHaveJSProperty('paused', true);
  await page.goto('/team');
  await context.setOffline(true);
  await demo.click();
  await expect(dialog.getByText(/The video couldn’t play/)).toBeVisible();
  await expect(dialog.getByText(/drag the new hat/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});

test('team page has its own crawlable preview and sitemap entry', async ({ request }) => {
  const team = await request.get('/team');
  expect(team.status()).toBe(200);
  const html = await team.text();
  expect(html).toContain('rel="canonical" href="https://santify.me/team"');
  expect(html).toContain('Give your team a little Christmas spirit.');
  const image = html.match(/property="og:image" content="([^"]+)"/)![1];
  expect(image).toMatch(/^https:\/\/santify\.me\/release\/\w+\/art\/team-social\.jpg$/);
  expect((await request.get(new URL(image).pathname)).headers()['content-type']).toContain('image/jpeg');
  expect(await (await request.get('/sitemap.xml')).text()).toContain('<loc>https://santify.me/team</loc>');
  expect((await request.get('/dashboard')).status()).toBe(404);
});

test('team challenge and group export stay on the team page', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (text: string) => { document.body.dataset['copied'] = text; },
    } });
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => {
      document.body.dataset['shared'] = JSON.stringify(data);
    } });
    Object.defineProperty(navigator, 'canShare', { value: () => true });
  });
  await page.goto('/');
  await page.getByRole('link', { name: /Santify your team/ }).click();
  await expect(page).toHaveURL(/\/team$/);
  await page.setViewportSize({ width: 320, height: 568 });
  const choose = page.getByRole('button', { name: 'Choose a team photo', exact: true });
  await expect(choose).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Copy team challenge' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', /https:\/\/santify.me\/team$/);
  const picker = page.waitForEvent('filechooser');
  await choose.click();
  await (await picker).setFiles('e2e/fixtures/group-photo.jpg');
  await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  await expect(page.locator('#camera-status')).toContainText('3 faces found');
  await page.getByRole('button', { name: 'Review photo' }).click();
  await expect(page.getByAltText('Your full festive photo')).toBeVisible();
  await page.getByRole('button', { name: 'Share website' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-shared', '{"url":"https://santify.me/team"}');
  await page.goBack();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(choose).toBeVisible();
});
