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
  await page.getByLabel('Choose a photograph').setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Rudolph' }).click();

  await expect(page.getByRole('button', { name: 'Review photo' })).toBeVisible();
  await page.getByText('Decoration settings', { exact: true }).click();
  await expect(page.getByRole('button', { name: /Cartoon ears/ })).toBeVisible();
  await expect(page.getByText('Photo selected')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review photo' })).toBeEnabled();
  await expect(page.locator('.camera__status')).toContainText('No face found.');

  await page.getByRole('button', { name: 'Review photo' }).click();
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

  await expect(page.getByRole('button', { name: 'Download photo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to edit' })).toBeVisible();
  expect(externalRequests).toEqual([]);
});

test('a wide team photo finds and exports all 12 small faces', async ({ page }) => {
  const buffer = await sharp({ create: { width: 1380, height: 600, channels: 3, background: 'white' } })
    .composite([0, 1, 2, 3].map(i => ({
      input: 'e2e/fixtures/group-photo.jpg', left: i % 2 * 690, top: Math.floor(i / 2) * 300,
    }))).png().toBuffer();
  await page.goto('/team');
  await page.getByLabel('Choose a team photograph').setInputFiles({ name: 'team.png', mimeType: 'image/png', buffer });
  await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  await expect(page.locator('#camera-status')).toContainText('12 faces found.');
  await expect(page.getByRole('button', { name: /Add look manually/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Review photo' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download photo' }).click();
  const original = await sharp(buffer).raw().toBuffer();
  const { data, info } = await sharp(await (await download).path()).raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([1380, 600]);
  const changes = Array(12).fill(0);
  for (let i = 0; i < data.length; i += 3) {
    if (Math.abs(data[i] - original[i]) > 50) {
      changes[Math.floor(i / 3 / 1380 / 300) * 6 + Math.floor((i / 3 % 1380) / 230)]++;
    }
  }
  for (const count of changes) expect(count).toBeGreaterThan(500);
});

test('a missed face can be decorated, dragged, exported and removed', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Choose a photograph').setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  await expect(page.locator('#camera-status')).toContainText('No face found');
  await page.getByRole('button', { name: /Add look manually/ }).click();
  await expect(page.locator('#camera-status')).toContainText('1 added manually');
  const canvas = page.locator('canvas.photo-frame__overlay');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height * .21;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - box.width * .22, y, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Move together' }).click();
  await page.getByRole('button', { name: 'Review photo' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download photo' }).click();
  const pixel = await sharp(await (await download).path()).extract({ left: 200, top: 150, width: 1, height: 1 }).raw().toBuffer();
  expect(pixel[0]).toBeGreaterThan(pixel[1] * 2);
  await page.getByRole('button', { name: 'Back to edit' }).click();
  await expect(page.locator('#camera-status')).toContainText('1 added manually');
  await page.getByRole('button', { name: 'Undo last addition' }).click();
  await expect(page.locator('#camera-status')).toContainText('No face found');
  await expect(page.getByRole('button', { name: 'Reset edits' })).toBeHidden();
});

test('a group photo decorates all three faces in the preview and full-frame download', async ({ page }) => {
  // Test collage made from NASA's public-domain Eileen Collins portrait, via scikit-image's astronaut fixture.
  const groupPath = 'e2e/fixtures/group-photo.jpg';
  const original = await sharp(groupPath).raw().toBuffer();
  await page.goto('/');
  await page.getByLabel('Choose a photograph').setInputFiles(groupPath);
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await expect(page.locator('.camera__status')).toHaveText('3 faces found. The whole photo will be saved.');
  const settings = page.getByText('Decoration settings', { exact: true });
  await settings.click();
  await page.getByRole('button', { name: /Add look manually/ }).click();
  await expect(page.locator('#manual-decoration option:checked')).toContainText('Manual 1');
  await page.getByRole('button', { name: 'Undo last addition' }).click();
  await expect(page.locator('#manual-decoration option:checked')).toContainText('Face');
  await expect(page.getByRole('button', { name: /Festive outfit/ })).toHaveCount(0);
  const canvas = page.locator('canvas.photo-frame__overlay');
  await expect(canvas).toHaveAttribute('width', '690');
  await expect(canvas).toHaveAttribute('height', '300');

  const readPreview = async () => {
    const dataUrl = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
    return sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).removeAlpha().raw().toBuffer();
  };
  const changedPanels = (before: Buffer, after: Buffer) => {
    const changes = [0, 0, 0];
    for (let pixel = 0; pixel < 690 * 300; pixel++) {
      const offset = pixel * 3;
      if (Math.abs(before[offset] - after[offset]) > 40) {
        changes[Math.floor((pixel % 690) / 230)]++;
      }
    }
    return changes.every((pixels) => pixels > 100);
  };
  await expect.poll(async () => changedPanels(original, await readPreview())).toBe(true);
  const dressed = await readPreview();
  const beard = page.getByRole('button', { name: /Fluffy beard/ });
  const moustache = page.getByRole('button', { name: /Moustache/ });
  await beard.click();
  await expect.poll(async () => changedPanels(dressed, await readPreview())).toBe(true);
  const noBeard = await readPreview();
  await moustache.click();
  await expect.poll(async () => changedPanels(noBeard, await readPreview())).toBe(true);
  const bare = await readPreview();
  // Sample inside each open mouth in the fixture; toggling facial hair must not paint over it.
  const mouthOffsets = [[98, 206], [353, 211], [576, 201]]
    .map(([x, y]) => (y * 690 + x) * 3);
  for (const offset of mouthOffsets) {
    expect(dressed.subarray(offset, offset + 3)).toEqual(bare.subarray(offset, offset + 3));
  }
  await beard.click();
  await moustache.click();

  await page.getByRole('button', { name: 'Review photo' }).click();
  await expect(page.getByAltText('Your full festive photo')).toBeVisible();
  await expect(page.getByAltText('Circular preview of your festive avatar')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download photo' }).click();
  const { data, info } = await sharp(await (await download).path())
    .raw().toBuffer({ resolveWithObject: true });
  expect({ width: info.width, height: info.height }).toEqual({ width: 690, height: 300 });
  expect(changedPanels(original, data)).toBe(true);
  for (const offset of mouthOffsets) {
    expect(Math.abs(data[offset] - original[offset])).toBeLessThan(25);
  }

  await page.getByRole('button', { name: 'Back to edit' }).click();
  await expect(page.locator('.camera__status')).toHaveText('3 faces found. The whole photo will be saved.');
  await settings.click();
  await expect(beard).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Flip photo' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Switch camera' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Review photo' }).click();
  await expect(page.getByAltText('Your full festive photo')).toBeVisible();
  await expect(page.getByAltText('Circular preview of your festive avatar')).toHaveCount(0);
});

test('an unreadable photo can be replaced on the welcome screen', async ({ page }) => {
  await page.goto('/');
  const upload = page.getByLabel('Choose a photograph');
  await upload.setInputFiles({
    name: 'unreadable.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  });
  await expect(page.locator('#upload-status')).toContainText('We couldn’t open that photo.');
  await expect(page.getByRole('button', { name: 'Review photo' })).toHaveCount(0);
  await upload.setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await expect(page.getByText('Photo selected')).toBeVisible();
});

test('a cancelled or unreadable replacement keeps the original preview and edits', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.getByLabel('Choose a photograph').setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  await page.getByText('Decoration settings', { exact: true }).click();
  const beard = page.getByRole('button', { name: /Fluffy beard/ });
  await beard.click();
  const preview = page.locator('canvas.photo-frame__overlay');
  const readPixel = () => preview.evaluate((canvas: HTMLCanvasElement) =>
    Array.from(canvas.getContext('2d')!.getImageData(360, 360, 1, 1).data));
  const originalPixel = await readPixel();
  expect(originalPixel[3]).toBe(255);
  const replace = page.getByRole('button', { name: 'Replace photo' });

  let chooser = page.waitForEvent('filechooser');
  await replace.click();
  await (await chooser).setFiles([]);
  await expect(page.locator('#preview-upload-status')).toBeEmpty();
  expect(await readPixel()).toEqual(originalPixel);

  chooser = page.waitForEvent('filechooser');
  await replace.press('Enter');
  await (await chooser).setFiles({
    name: 'unreadable.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  });
  const error = page.locator('#preview-upload-status');
  await expect(error).toHaveAttribute('role', 'status');
  await expect(error).toContainText('We couldn’t open that photo.');
  await expect(replace).toBeFocused();
  await expect(page.getByRole('button', { name: 'Review photo' })).toBeEnabled();
  expect(await readPixel()).toEqual(originalPixel);

  chooser = page.waitForEvent('filechooser');
  await replace.click();
  await (await chooser).setFiles('e2e/fixtures/group-photo.jpg');
  await expect(page.locator('.camera__status')).toContainText('3 faces found');
  await expect(error).toBeEmpty();
  await expect(beard).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Switch camera' })).toHaveCount(0);
});

test.describe('tracking progress and recovery', () => {
  test.use({ serviceWorkers: 'block' });

  test('a selected photo stays visible through tracking and JPEG preparation', async ({ page }) => {
    let loadModel!: () => void;
    const modelGate = new Promise<void>((resolve) => { loadModel = resolve; });
    await page.route(/\/face_landmarker\.task(?:\?|$)/, async (route) => {
      await modelGate;
      await route.continue();
    });
    await page.addInitScript(() => {
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        if (type !== 'image/jpeg') {
          toBlob.call(this, callback, type, quality);
          return;
        }
        document.addEventListener('finish-image-encoding', (event) => {
          if ((event as CustomEvent<boolean>).detail) toBlob.call(this, callback, type, quality);
          else callback(null);
        }, { once: true });
      };
    });

    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    await page.getByLabel('Choose a photograph').setInputFiles('e2e/fixtures/group-photo.jpg');
    await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
    const status = page.locator('#camera-status');
    const review = page.getByRole('button', { name: 'Review photo' });
    const preview = page.locator('.photo-frame__overlay');
    const previewAlpha = () => preview.evaluate((canvas: HTMLCanvasElement) =>
      canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3]);
    try {
      await expect(status).toHaveText('Loading face tracking…');
      await expect(status).toHaveAttribute('role', 'status');
      await expect(review).toBeDisabled();
      await expect.poll(previewAlpha).toBe(255);
      await status.evaluate((element) => {
        const observer = new MutationObserver(() => {
          if (element.textContent === 'Finding faces…') {
            element.setAttribute('data-found-progress', 'true');
            observer.disconnect();
          }
        });
        observer.observe(element, { childList: true, characterData: true, subtree: true });
      });
    } finally {
      loadModel();
    }
    await expect(status).toHaveAttribute('data-found-progress', 'true');
    await expect(status).toContainText('3 faces found.');
    await expect(review).toBeEnabled();

    const finishEncoding = (succeeded: boolean) => page.evaluate((detail) => {
      document.dispatchEvent(new CustomEvent('finish-image-encoding', { detail }));
    }, succeeded);
    await review.click();
    await expect(status).toHaveText('Preparing your photo…');
    await expect(review).toBeDisabled();
    expect(await previewAlpha()).toBe(255);
    await finishEncoding(false);
    await expect(status).toHaveText('We couldn’t prepare your photo. Try again.');
    await expect(review).toBeEnabled();
    await review.click();
    await expect(status).toHaveText('Preparing your photo…');
    await finishEncoding(true);
    await expect(page.getByAltText('Your full festive photo')).toBeVisible();
  });

  test('a blocked tracking model can be retried or bypassed explicitly', async ({ page }) => {
    let blockTracking = true;
    await page.route(/\/face_landmarker\.task(?:\?|$)/, (route) =>
      blockTracking ? route.abort() : route.continue());
    await page.goto('/');
    const upload = page.getByLabel('Choose a photograph');
    const photo = 'e2e/fixtures/group-photo.jpg';
    const classic = page.getByRole('button', { name: 'Classic Santa', exact: true });
    const retry = page.getByRole('button', { name: 'Retry tracking' });
    const bypass = page.getByRole('button', { name: 'Continue without decorations' });
    await upload.setInputFiles(photo);
    await classic.click();
    await expect(page.locator('.camera__status')).toContainText('We couldn’t track faces.');
    await expect(bypass).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Review photo' })).toBeDisabled();
    await page.getByRole('button', { name: /Add look manually/ }).click();
    await expect(page.getByRole('button', { name: 'Review photo' })).toBeEnabled();
    await page.getByRole('button', { name: 'Undo last addition' }).click();

    const square = page.getByRole('button', { name: 'Square avatar' });
    await square.click();
    blockTracking = false;
    await retry.click();
    await expect(page.locator('.camera__status')).toContainText('3 faces found');
    await expect(square).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Review photo' })).toBeEnabled();

    blockTracking = true;
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await upload.setInputFiles(photo);
    await classic.click();
    await bypass.click();
    await expect(page.getByAltText('Your square festive profile picture')).toBeVisible();
    await page.getByRole('button', { name: 'Back to edit' }).click();
    await expect(page.getByText('Photo selected')).toBeVisible();
    await expect(retry).toBeEnabled();
  });
});

for (const outcome of ['unsupported', 'failed', 'cancelled'] as const) {
  test(`sharing ${outcome} does not trigger a download`, async ({ page }) => {
    await page.addInitScript((outcome) => {
      navigator.canShare = () => outcome !== 'unsupported';
      navigator.share = async ({ files } = {}) => {
        document.body.dataset['sharedFile'] = files?.[0]?.name;
        throw new DOMException('Test share response', outcome === 'cancelled' ? 'AbortError' : 'NotAllowedError');
      };
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) document.body.dataset['downloadStarted'] = 'true';
        click.call(this);
      };
    }, outcome);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    await page.getByLabel('Choose a photograph').setInputFiles(photoPath);
    await page.getByRole('button', { name: 'Rudolph', exact: true }).click();
    await page.getByRole('button', { name: 'Review photo' }).click();
    const share = page.getByRole('button', { name: 'Share photo' });
    await share.click();
    const error = page.locator('#share-status');
    const body = page.locator('body');
    const fallback = page.getByRole('button', { name: 'Download instead' });
    if (outcome === 'cancelled') {
      await expect(body).toHaveAttribute('data-shared-file', 'santa-ify-me.jpg');
      await expect(share).not.toHaveAttribute('aria-disabled');
      await expect(error).toBeEmpty();
      await expect(fallback).toHaveCount(0);
      await expect(body).not.toHaveAttribute('data-download-started');
      return;
    }
    await expect(error).toHaveAttribute('role', 'status');
    await expect(error).toContainText(outcome === 'failed' ? 'We couldn’t share the photo' : 'This browser can’t share');
    await expect(body).not.toHaveAttribute('data-download-started');
    await page.setViewportSize({ width: 568, height: 320 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await fallback.scrollIntoViewIfNeeded();
    await expect(fallback).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(568);
    const download = page.waitForEvent('download');
    await fallback.click();
    expect((await download).suggestedFilename()).toBe('santa-ify-me.jpg');
  });
}

test('Review ignores selfie preferences and Flip photo matches the preview and JPEG', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('santify-preferences', JSON.stringify({ mirror: true, countdownEnabled: true }));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () => {
          document.body.dataset['cameraRequested'] = 'true';
          return Promise.reject(new DOMException('Unexpected camera request', 'NotAllowedError'));
        },
      },
    });
    const setInterval = window.setInterval;
    window.setInterval = (handler, delay, ...args) => {
      if (delay === 1000) document.body.dataset['countdownStarted'] = 'true';
      return setInterval(handler, delay, ...args);
    };
  });
  const image = await sharp(Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="600" height="600">
      <rect width="600" height="600" fill="#0040ff"/>
      <rect width="300" height="600" fill="#ff2000"/>
      <text x="85" y="350" style="font: bold 140px sans-serif" fill="white">F</text>
    </svg>
  `)).png().toBuffer();
  await page.goto('/');
  await page.getByLabel('Choose a photograph').setInputFiles({
    name: 'orientation.png', mimeType: 'image/png', buffer: image,
  });
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  const flip = page.getByRole('button', { name: 'Flip photo' });
  const review = page.getByRole('button', { name: 'Review photo' });
  await expect(flip).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Take photo' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Switch camera' })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: '3s timer' })).toHaveCount(0);
  const preview = page.locator('.photo-frame__overlay');
  const result = page.getByAltText('Your square festive profile picture');
  const previewSide = () => preview.evaluate((canvas: HTMLCanvasElement) => {
    const pixel = canvas.getContext('2d')!.getImageData(canvas.width / 4, canvas.height / 4, 1, 1).data;
    return pixel[0] - pixel[2];
  });

  for (const flipped of [false, true]) {
    if (flipped) await flip.click();
    const direction = flipped ? -1 : 1;
    await expect.poll(async () => (await previewSide()) * direction).toBeGreaterThan(100);
    await review.click();
    await expect(result).toBeVisible();
    const resultSide = await result.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.drawImage(image, 0, 0, 240, 120);
      const pixel = ctx.getImageData(60, 30, 1, 1).data;
      return pixel[0] - pixel[2];
    });
    expect(resultSide * direction).toBeGreaterThan(100);
    await page.getByRole('button', { name: 'Back to edit' }).click();
    await expect(flip).toHaveAttribute('aria-pressed', String(flipped));
  }
  const body = page.locator('body');
  await expect(body).not.toHaveAttribute('data-countdown-started');
  await expect(body).not.toHaveAttribute('data-camera-requested');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('santify-preferences')!)))
    .toMatchObject({ mirror: true, countdownEnabled: true });
});

for (const subject of ['off-centre portrait', 'no faces', 'group'] as const) {
  test(`explicit photo framing matches preview and JPEG for ${subject}`, async ({ page }) => {
    const groupPath = 'e2e/fixtures/group-photo.jpg';
    const width = 690;
    const height = 300;
    const edges = [
      { input: { create: { width: 48, height, channels: 3 as const, background: '#e23119' } }, left: 0, top: 0 },
      { input: { create: { width: 48, height, channels: 3 as const, background: '#164aee' } }, left: width - 48, top: 0 },
    ];
    const portrait = await sharp(groupPath).extract({ left: 0, top: 0, width: 230, height }).toBuffer();
    const photo = subject === 'group' ? groupPath : {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: await sharp({ create: { width, height, channels: 3, background: '#f5e4d7' } })
        .composite(subject === 'off-centre portrait' ? [...edges, { input: portrait, left: 140, top: 0 }] : edges)
        .png().toBuffer(),
    };

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/');
    await page.getByLabel('Choose a photograph').setInputFiles(photo);
    await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
    const preview = page.locator('.photo-frame__overlay');
    const full = page.getByRole('button', { name: 'Full photo', exact: true });
    const square = page.getByRole('button', { name: 'Square avatar', exact: true });
    const review = page.getByRole('button', { name: 'Review photo' });
    await expect(review).toBeEnabled();
    await expect(subject === 'group' ? full : square).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.camera__status')).toContainText(
      subject === 'no faces' ? 'No face found' : subject === 'group' ? '3 faces found' : 'Looking tree-mendous',
    );

    if (subject !== 'group') {
      await full.click();
      await expect(preview).toHaveCSS('object-fit', 'contain');
      await review.click();
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download photo' }).click();
      const { data, info } = await sharp(await (await download).path()).raw()
        .toBuffer({ resolveWithObject: true });
      expect({ width: info.width, height: info.height }).toEqual({ width, height });
      expect(data[4 * 3] - data[4 * 3 + 2]).toBeGreaterThan(100);
      const right = (width - 5) * 3;
      expect(data[right + 2] - data[right]).toBeGreaterThan(100);
      await page.getByRole('button', { name: 'Back to edit' }).click();
      await expect(full).toHaveAttribute('aria-pressed', 'true');
    }

    await square.click();
    await expect(preview).toHaveCSS('border-radius', '50%');
    await expect(review).toBeEnabled();
    const flip = page.getByRole('button', { name: 'Flip photo' });
    await flip.click();
    await expect(flip).toHaveAttribute('aria-pressed', 'true');
    const pixels = (image: Buffer | string) => sharp(image).resize(48, 48).removeAlpha().raw().toBuffer();
    const readPreview = async () => {
      const png = await preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
      return pixels(Buffer.from(png.split(',')[1], 'base64'));
    };
    const settings = page.getByText('Decoration settings', { exact: true });
    await settings.click();
    const hatAngle = page.getByRole('slider', { name: 'Hat angle' });
    const elementSize = page.getByRole('slider', { name: 'Element size' });
    const originalPixels = await readPreview();
    await hatAngle.press('End');
    await expect(hatAngle).toHaveValue('30');
    if (subject !== 'no faces') {
      await expect.poll(async () => (await readPreview()).equals(originalPixels)).toBe(false);
    }
    const tiltedPixels = await readPreview();
    await elementSize.press('Home');
    await expect(elementSize).toHaveValue('70');
    if (subject !== 'no faces') {
      await expect.poll(async () => (await readPreview()).equals(tiltedPixels)).toBe(false);
    }
    const previewPixels = await readPreview();
    for (const viewport of [{ width: 640, height: 360 }, { width: 360, height: 640 }]) {
      await page.setViewportSize(viewport);
      await expect(flip).toHaveAttribute('aria-pressed', 'true');
      await expect(square).toHaveAttribute('aria-pressed', 'true');
      await expect(review).toBeEnabled();
      expect((await readPreview()).equals(previewPixels)).toBe(true);
    }
    await review.click();
    const result = page.getByAltText('Your square festive profile picture');
    const avatar = page.getByAltText('Circular preview of your festive avatar');
    await expect(avatar).toHaveAttribute('src', (await result.getAttribute('src'))!);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download photo' }).click();
    const path = (await (await download).path())!;
    const jpeg = await sharp(path).metadata();
    expect({ width: jpeg.width, height: jpeg.height }).toEqual({ width: 1080, height: 1080 });
    const jpegPixels = await pixels(path);
    const difference = previewPixels.reduce((sum, pixel, index) => sum + Math.abs(pixel - jpegPixels[index]), 0);
    expect(difference / previewPixels.length).toBeLessThan(8);
    await page.getByRole('button', { name: 'Back to edit' }).click();
    await expect(square).toHaveAttribute('aria-pressed', 'true');
    await settings.click();
    await expect(hatAngle).toHaveValue('30');
    await expect(elementSize).toHaveValue('70');
  });
}

test('website sharing falls back to a copyable link without sending the photo', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async () => { throw new DOMException('Denied', 'NotAllowedError'); },
    } });
  });
  await page.goto('/');
  await page.getByLabel('Choose a photograph').setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Rudolph', exact: true }).click();
  await page.getByRole('button', { name: 'Review photo' }).click();
  await page.getByRole('button', { name: 'Share website' }).press('Enter');
  await expect(page.locator('.results__website [role=status]')).toContainText('https://santify.me');
  await expect(page.getByRole('button', { name: 'Download photo' })).toBeEnabled();
});

test('download uses the santa-ify-me filename', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Choose a photograph').setInputFiles(photoPath);
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await page.getByRole('button', { name: 'Review photo' }).click();
  await expect(page.getByRole('button', { name: 'Download photo' })).toBeVisible({ timeout: 30_000 });

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download photo' }).click();
  expect((await download).suggestedFilename()).toBe('santa-ify-me.jpg');
});

test('an uploaded portrait keeps the photo and edits while comparing looks in the preview', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => {
      document.body.dataset['cameraRequested'] = 'true';
      return Promise.reject(new DOMException('Unexpected camera request', 'NotAllowedError'));
    };
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const portrait = await sharp('e2e/fixtures/group-photo.jpg')
    .extract({ left: 0, top: 0, width: 230, height: 300 }).jpeg().toBuffer();
  await page.getByLabel('Choose a photograph').setInputFiles({
    name: 'portrait.jpg', mimeType: 'image/jpeg', buffer: portrait,
  });
  await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  const settings = page.getByText('Decoration settings', { exact: true });
  await settings.click();
  const beard = page.getByRole('button', { name: /Fluffy beard/ });
  await beard.click();
  await expect(beard).toHaveAttribute('aria-pressed', 'false');

  const changeLook = page.getByRole('button', { name: 'Change look' });
  const picker = page.getByRole('dialog', { name: 'Choose a look' });
  const preview = await page.locator('.photo-frame__overlay').elementHandle();
  const before = await preview!.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await changeLook.click();
  await expect(picker.getByRole('button', { name: 'Close' })).toBeFocused();
  await expect(picker.getByRole('button', { name: 'Classic Santa', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(changeLook).toBeFocused();
  await expect(picker).toBeHidden();

  await changeLook.click();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(picker).toBeVisible();
  await page.mouse.click(20, 150);
  await expect(picker).toBeHidden();
  await expect(changeLook).toBeFocused();
  await changeLook.click();
  await picker.getByRole('region', { name: 'Deck Yourself' }).getByRole('button', { name: 'Wreath Yourself' }).click();
  await expect(changeLook).toHaveAccessibleDescription('Wreath Yourself');
  await expect(changeLook).toBeFocused();
  await expect(picker).toBeHidden();
  await expect.poll(() => preview!.evaluate((canvas: HTMLCanvasElement, original) =>
    canvas.isConnected && canvas.toDataURL() !== original, before)).toBe(true);
  await changeLook.click();
  await expect(picker.getByRole('button', { name: 'Wreath Yourself' })).toHaveAttribute('aria-pressed', 'true');
  await picker.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  await expect(changeLook).toHaveAccessibleDescription('Classic Santa');
  await expect(beard).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Review photo' }).click();
  const result = page.getByAltText('Your square festive profile picture');
  await expect(result).toBeVisible();
  await page.getByRole('button', { name: 'Back to edit' }).click();
  await expect(page.getByRole('heading', { name: 'Photo preview' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Switch camera' })).toHaveCount(0);
  await settings.click();
  await expect(beard).toHaveAttribute('aria-pressed', 'false');

  await page.getByRole('button', { name: 'Review photo' }).click();
  await expect(result).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download photo' }).click();
  expect((await download).suggestedFilename()).toBe('santa-ify-me.jpg');
  await expect(page.locator('body')).not.toHaveAttribute('data-camera-requested', 'true');
});
