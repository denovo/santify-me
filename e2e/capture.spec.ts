import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let photoPath: string;

test.beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'santa-ify-e2e-'));
  photoPath = join(dir, 'portrait.png');
  await sharp({
    create: { width: 720, height: 720, channels: 3, background: '#FFF5E4' },
  })
    .png()
    .toFile(photoPath);
});

test('uploaded photo produces a square export and circular preview', async ({ page }) => {
  const externalRequests: string[] = [];
  await page.context().route('https://odml.pa.googleapis.com/**', async (route) => {
    externalRequests.push(route.request().url());
    await route.abort();
  });
  await page.goto('/');
  await page.getByLabel('Upload a photograph').setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Rudolph' }).click();

  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Cartoon ears/ })).toBeVisible();
  await expect(page.getByText('Photo uploaded')).toBeVisible();
  await expect(page.getByText('Finding your face…')).toBeHidden({ timeout: 30_000 });
  await expect(page.locator('.camera__status')).toContainText('No face found.');

  await page.getByRole('button', { name: 'Take photo' }).click();
  await expect(
    page.getByRole('heading', { name: /Well, aren’t you looking festive!/ }),
  ).toBeVisible({ timeout: 30_000 });

  const square = page.getByAltText('Your square festive profile picture');
  const avatar = page.getByAltText('Circular preview of your festive avatar');
  await expect(square).toBeVisible();
  await expect(avatar).toBeVisible();

  const dimensions = await square.evaluate((img: HTMLImageElement) => ({
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
  }));
  expect(dimensions.naturalWidth).toBe(1080);
  expect(dimensions.naturalHeight).toBe(1080);

  await expect(page.getByRole('button', { name: 'Download image' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retake' })).toBeVisible();
  expect(externalRequests).toEqual([]);
});

test('an unreadable photo can be replaced on the welcome screen', async ({ page }) => {
  await page.goto('/');
  const upload = page.getByLabel('Upload a photograph');
  await upload.setInputFiles({
    name: 'unreadable.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  });
  await expect(page.getByText('That photo could not be opened.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Take photo' })).toHaveCount(0);
  await upload.setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await expect(page.getByText('Photo uploaded')).toBeVisible();
});

test('timer shows an animated 3, 2, 1 overlay before capture', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Upload a photograph').setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await page.getByRole('checkbox', { name: 'Use a three second countdown' }).check();
  await page.getByRole('button', { name: 'Take photo' }).click();

  const number = page.locator('.countdown__number');
  await expect(number).toHaveText('3');
  await expect(number).toHaveText('2', { timeout: 2_000 });
  await expect(number).toHaveText('1', { timeout: 2_000 });
  await expect(page.getByRole('heading', { name: /Well, aren’t you looking festive!/ })).toBeVisible({
    timeout: 10_000,
  });
});

test('download uses the santa-ify-me filename', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Upload a photograph').setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await page.getByRole('button', { name: 'Take photo' }).click();
  await expect(page.getByRole('button', { name: 'Download image' })).toBeVisible({ timeout: 30_000 });

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download image' }).click();
  expect((await download).suggestedFilename()).toBe('santa-ify-me.jpg');
});

test('retake returns to the camera screen', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Upload a photograph').setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await page.getByRole('button', { name: 'Take photo' }).click();
  await page.getByRole('button', { name: 'Retake' }).click();
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
});
