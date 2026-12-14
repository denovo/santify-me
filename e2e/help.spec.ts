import { expect, test } from '@playwright/test';
import sharp from 'sharp';

// Let Playwright inspect the outgoing POST before the installed PWA intercepts it.
test.use({ serviceWorkers: 'block' });

test('contextual help is reachable from camera permission through saving at enlarged text', async ({ page }) => {
  const events: string[] = [];
  await page.route('**/events', async route => {
    const request = route.request();
    expect(request.method()).toBe('POST');
    expect(request.postData()).toBeNull();
    expect(await request.headerValue('referer')).toBeNull();
    expect(await request.headerValue('cookie')).toBeNull();
    events.push(request.headers()['x-santify-event']);
    await route.fulfill({ status: 204 });
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => Promise.reject(new DOMException('Camera denied', 'NotAllowedError')) },
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const cameraHelp = page.getByText('Why does Santify Me need camera access?', { exact: true });
  await cameraHelp.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/without allowing camera access/)).toBeVisible();
  await expect(page.getByText(/Your face stays on your device/)).toBeVisible();

  await page.getByRole('button', { name: /Group selfie/ }).click();
  await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator('#camera-status')).toContainText('Camera access is blocked');
  await page.getByText('Group selfie tips', { exact: true }).click();
  await expect(page.getByText(/Fit two or three faces in the frame/)).toBeVisible();
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a photo instead' }).click();
  const buffer = await sharp({ create: { width: 240, height: 180, channels: 3, background: '#fff5e4' } })
    .png().toBuffer();
  await (await picker).setFiles({ name: 'blank.png', mimeType: 'image/png', buffer });
  await expect(page.locator('#camera-status')).toContainText('No face found');
  await expect(page.getByText('Tips for finding faces', { exact: true })).toBeVisible();
  await expect(page.getByText(/Try a clear photo with people facing the camera/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(568);

  await page.getByRole('button', { name: 'Review photo' }).click();
  const saveHelp = page.getByText('Help with downloading and sharing', { exact: true });
  const downloadName = page.getByRole('main').getByText('santa-ify-me.jpg', { exact: true });
  await expect(saveHelp).toBeVisible();
  await expect(downloadName).toBeHidden();
  await saveHelp.click();
  await page.setViewportSize({ width: 640, height: 360 });
  await expect(downloadName).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(640);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download photo' }).click();
  expect((await download).suggestedFilename()).toBe('santa-ify-me.jpg');
  await expect.poll(() => [...events].sort()).toEqual([
    'download', 'generated', 'group_start', 'look_santa', 'no_face', 'page_view', 'permission_denied',
  ]);
});
