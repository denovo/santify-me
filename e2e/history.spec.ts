import { expect, test } from '@playwright/test';

test('browser Back closes the picker and follows the upload flow before leaving the app', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => {
        document.body.dataset['cameraRequested'] = 'true';
        return Promise.reject(new DOMException('Unexpected camera request', 'NotAllowedError'));
      } },
    });
  });
  const previousSite = 'https://previous.example/';
  await page.route(previousSite, (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Previous site</h1>' }));
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto(previousSite);
  await page.goto('/');
  const appUrl = page.url();
  await page.getByLabel('Upload a photograph').setInputFiles('e2e/fixtures/group-photo.jpg');
  await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  const changeLook = page.getByRole('button', { name: 'Change look' });
  const picker = page.getByRole('dialog', { name: 'Choose a look' });
  await changeLook.click();
  await expect(picker).toBeVisible();
  await page.goBack();
  await expect(picker).toBeHidden();
  await expect(changeLook).toBeFocused();
  await page.goForward();
  await expect(picker).toBeVisible();
  await picker.getByRole('button', { name: 'Close' }).click();
  await expect(changeLook).toBeFocused();

  const flip = page.getByRole('button', { name: 'Flip photo' });
  const review = page.getByRole('button', { name: 'Review photo' });
  await flip.click();
  await review.click();
  const result = page.getByAltText('Your full festive photo');
  await expect(result).toBeVisible();
  const resultUrl = await result.getAttribute('src');
  await expect(page).toHaveURL(appUrl);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Photo preview' })).toBeFocused();
  await expect(flip).toHaveAttribute('aria-pressed', 'true');
  await expect(review).toBeEnabled();
  await page.goForward();
  await expect(result).toHaveAttribute('src', resultUrl!);

  await page.goBack();
  await expect(review).toBeEnabled();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeFocused();
  await expect(page.getByText('Pick a look for your photo.')).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-camera-requested');
  await page.goBack();
  await expect(page.getByRole('heading', { name: /Give your profile picture/ })).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(previousSite);
  await expect(page.getByRole('heading', { name: 'Previous site' })).toBeVisible();
});

test('reload and Forward from a stale session show Welcome rather than a missing result', async ({ page }) => {
  await page.goto('/index.html');
  await page.getByLabel('Upload a photograph').setInputFiles('e2e/fixtures/group-photo.jpg');
  await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  await page.getByRole('button', { name: 'Review photo' }).click();
  await expect(page.getByRole('button', { name: 'Download photo' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Review photo' })).toBeVisible();
  await page.reload();
  const welcome = page.getByRole('heading', { name: /Give your profile picture/ });
  await expect(welcome).toBeVisible();
  await page.goForward();
  await expect(welcome).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download photo' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Santify me!' }).click();
  await expect(page.getByText('Pick a look to open your camera.')).toBeVisible();
});
