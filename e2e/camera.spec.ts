import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

test('camera controls and toggles work with the chosen character', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await expect(page.locator('video')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rudolph' }).click();

  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
  await expect(page.locator('#camera-status')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toHaveCount(0);
  const settings = page.locator('summary').filter({ hasText: 'Decoration settings' });
  await expect(page.getByRole('button', { name: /Cartoon ears/ })).toBeHidden();
  await settings.press('Enter');
  await expect(page.getByRole('button', { name: /Cartoon ears/ })).toBeVisible();
  const realistic = page.getByRole('button', { name: /Realistic style/ });
  await expect(realistic).toHaveAttribute('aria-pressed', 'false');
  await realistic.click();
  await expect(realistic).toHaveAttribute('aria-pressed', 'true');

  const ears = page.getByRole('button', { name: /Cartoon ears/ });
  await expect(ears).toHaveAttribute('aria-pressed', 'true');
  await ears.click();
  await expect(ears).toHaveAttribute('aria-pressed', 'false');
  await settings.press('Space');
  await expect(ears).toBeHidden();
  await settings.press('Enter');
  await expect(ears).toHaveAttribute('aria-pressed', 'false');

  await expect(page.getByRole('button', { name: 'Mirror the preview' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Mirror the preview' }).click();
  await expect(page.getByRole('button', { name: 'Mirror the preview' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('the Elf outfit keeps drawing from one bitmap as the subject steps back', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  const portrait = await sharp('e2e/fixtures/group-photo.jpg')
    .extract({ left: 230, top: 0, width: 230, height: 300 })
    .jpeg()
    .toBuffer();
  await page.addInitScript((jpeg) => {
    let height = 960;
    document.addEventListener('step-back', () => { height = 485; });
    navigator.mediaDevices.getUserMedia = async () => {
      const image = new Image();
      image.src = jpeg;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 960;
      const ctx = canvas.getContext('2d')!;
      const stream = canvas.captureStream(20);
      const track = stream.getVideoTracks()[0];
      const draw = () => {
        if (track.readyState === 'ended') return;
        ctx.fillStyle = '#eee';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const width = height * image.naturalWidth / image.naturalHeight;
        ctx.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
        requestAnimationFrame(draw);
      };
      draw();
      return stream;
    };

    const bitmaps = new Set<HTMLCanvasElement>();
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      source: CanvasImageSource, ...args: number[]
    ) {
      if (this.canvas.classList.contains('photo-frame__overlay') &&
          source instanceof HTMLCanvasElement && source.width === 700 && source.height === 640) {
        bitmaps.add(source);
        this.canvas.dataset['outfitBitmaps'] = String(bitmaps.size);
        this.canvas.dataset['outfitWidth'] = String(args[2]);
      }
      Reflect.apply(drawImage, this, [source, ...args]);
    };
  }, `data:image/jpeg;base64,${portrait.toString('base64')}`);

  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await page.getByRole('button', { name: 'Christmas Elf' }).click();
  await expect(page.locator('.camera__status')).toContainText('Looking tree-mendous');
  await page.getByText('Decoration settings', { exact: true }).click();
  await page.getByRole('button', { name: /Festive outfit/ }).click();
  await expect(page.getByText('Outfit tracking ready', { exact: true })).toBeAttached();
  const overlay = page.locator('.photo-frame__overlay');
  await expect(overlay).toHaveAttribute('data-outfit-bitmaps', '1');
  const outfitWidth = async () => Number(await overlay.getAttribute('data-outfit-width'));
  const nearWidth = await outfitWidth();
  await page.evaluate(() => document.dispatchEvent(new Event('step-back')));
  await expect.poll(outfitWidth).toBeLessThan(nearWidth * 0.85);
  await expect(overlay).toHaveAttribute('data-outfit-bitmaps', '1');
  await expect(page.locator('.camera__status')).toContainText('Looking tree-mendous');
  await page.getByRole('checkbox', { name: '3s timer' }).uncheck();
  await page.getByRole('button', { name: 'Take photo' }).click();
  await expect(page.getByAltText('Your square festive profile picture')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a solo selfie saves a square photo after rotating', async ({ page }) => {
  await checkRotatedSelfie(page, false);
});

test('a group selfie tracks two and three people and saves the whole camera frame', async ({ page }) => {
  await checkRotatedSelfie(page, true);
});

test('live team selfie decorates six faces in the downloaded JPEG', async ({ page }) => {
  const fixture = await mockSelfieCamera(page, true);
  await page.goto('/team');
  await page.getByRole('button', { name: /Live group selfie/ }).click();
  await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  await expect(page.locator('#camera-status')).toContainText('6 faces in frame.');
  await page.getByRole('button', { name: 'Mirror the preview' }).click();
  await page.getByRole('checkbox', { name: '3s timer' }).uncheck();
  await page.getByRole('button', { name: 'Take photo' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download photo' }).click();
  const { data, info } = await sharp(await (await download).path()).raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([690, 600]);
  const original = await sharp(fixture).raw().toBuffer();
  const changed = Array(6).fill(0);
  for (let pixel = 0; pixel < info.width * info.height; pixel++) {
    const offset = pixel * 3;
    if (Math.abs(data[offset] - original[offset % original.length]) > 40) {
      changed[Math.floor(offset / original.length) * 3 + Math.floor((pixel % info.width) / 230)]++;
    }
  }
  for (const pixels of changed) expect(pixels).toBeGreaterThan(100);
});

async function mockSelfieCamera(page: Page, twoRows = false) {
  const fixture = readFileSync('e2e/fixtures/group-photo.jpg');
  await page.addInitScript(({ jpeg, twoRows }) => {
    let faces = twoRows ? 6 : 2;
    document.addEventListener('show-third-face', () => { faces = 3; });
    document.addEventListener('hide-third-face', () => { faces = 2; });
    const getUserMedia = async () => {
      const image = new Image();
      image.src = jpeg;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight * (twoRows ? 2 : 1);
      const ctx = canvas.getContext('2d')!;
      const stream = canvas.captureStream(20);
      const track = stream.getVideoTracks()[0];
      const draw = () => {
        if (track.readyState === 'ended') return;
        ctx.drawImage(image, 0, 0);
        if (twoRows) ctx.drawImage(image, 0, image.naturalHeight);
        if (faces === 2) {
          ctx.fillStyle = '#eee';
          ctx.fillRect(460, 0, 230, canvas.height);
        }
        setTimeout(draw, 80);
      };
      draw();
      return stream;
    };
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  }, { jpeg: `data:image/jpeg;base64,${fixture.toString('base64')}`, twoRows });
  return fixture;
}

async function checkRotatedSelfie(page: Page, group: boolean) {
  const fixture = await mockSelfieCamera(page);

  const landscape = [{ width: 568, height: 320 }, { width: 640, height: 360 }, { width: 812, height: 375 }];
  await page.setViewportSize(landscape[0]);
  await page.goto('/');
  await page.getByRole('button', { name: group ? /Group selfie/ : /^Take a selfie$/ }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  const status = page.locator('.camera__status');
  const shutter = page.getByRole('button', { name: 'Take photo' });
  const hatAngle = page.getByRole('slider', { name: 'Hat angle' });
  const elementSize = page.getByRole('slider', { name: 'Element size' });
  const video = page.locator('video');
  const settings = page.getByText('Decoration settings', { exact: true });
  await expect(shutter).toBeEnabled();
  const streamId = () => video.evaluate((el: HTMLVideoElement) => (el.srcObject as MediaStream).id);
  const stream = await streamId();
  const mirror = page.getByRole('button', { name: 'Mirror the preview' });
  await mirror.click();
  for (const viewport of [{ width: 320, height: 568 }, ...landscape]) {
    await page.setViewportSize(viewport);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    await expect(page.locator('.photo-frame')).toBeInViewport({ ratio: 1 });
    await expect(settings).toBeInViewport({ ratio: 1 });
    await expect(shutter).toBeInViewport({ ratio: 1 });
    await expect(mirror).toHaveAttribute('aria-pressed', 'false');
    expect(await streamId()).toBe(stream);
  }

  const changeLook = page.getByRole('button', { name: 'Change look' });
  const looks = page.getByRole('dialog', { name: 'Choose a look' });
  await changeLook.click();
  await looks.getByRole('button', { name: 'Rudolph', exact: true }).click();
  await expect(changeLook).toHaveAccessibleDescription('Rudolph');
  const frameWidth = (await page.locator('.photo-frame').boundingBox())?.width;
  await settings.click();
  expect((await page.locator('.photo-frame').boundingBox())?.width).toBe(frameWidth);
  await expect(hatAngle).toBeVisible();
  await expect(hatAngle).toBeDisabled();
  await expect(elementSize).toBeEnabled();
  expect(await streamId()).toBe(stream);
  await changeLook.click();
  await looks.getByRole('button', { name: 'Classic Santa', exact: true }).click();
  await expect(changeLook).toHaveAccessibleDescription('Classic Santa');
  await expect(hatAngle).toBeEnabled();
  expect(await streamId()).toBe(stream);

  await page.getByRole('checkbox', { name: '3s timer' }).uncheck();
  if (!group) {
    await shutter.click();
    await expect(page.getByAltText('Your square festive profile picture')).toBeInViewport({ ratio: 1 });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download photo' }).click();
    const { width, height } = await sharp(await (await download).path()).metadata();
    expect({ width, height }).toEqual({ width: 1080, height: 1080 });
    return;
  }
  await expect(status).toContainText('2 faces in frame.');
  await page.evaluate(() => document.dispatchEvent(new Event('show-third-face')));
  await expect(status).toContainText('3 faces in frame.');
  await page.evaluate(() => document.dispatchEvent(new Event('hide-third-face')));
  await expect(status).toContainText('2 faces in frame.');
  await page.evaluate(() => document.dispatchEvent(new Event('show-third-face')));
  await expect(status).toContainText('3 faces in frame.');
  await expect(status).toHaveAttribute('role', 'status');
  const stableCountAnnouncements = await status.evaluate(async (element) => {
    const announcements: string[] = [];
    const observer = new MutationObserver(() => announcements.push(element.textContent ?? ''));
    observer.observe(element, { childList: true, characterData: true, subtree: true });
    for (let frame = 0; frame < 12; frame++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    observer.disconnect();
    return announcements;
  });
  expect(stableCountAnnouncements).toEqual([]);
  await expect(page.getByRole('button', { name: /Festive outfit/ })).toHaveCount(0);

  await shutter.click();
  await expect(page.getByAltText('Your festive group photo')).toBeVisible();
  await expect(page.getByAltText('Circular preview of your festive avatar')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download photo' }).click();
  const { data, info } = await sharp(await (await download).path())
    .raw().toBuffer({ resolveWithObject: true });
  expect({ width: info.width, height: info.height }).toEqual({ width: 690, height: 300 });
  const original = await sharp(fixture).raw().toBuffer();
  const changed = [0, 0, 0];
  for (let pixel = 0; pixel < info.width * info.height; pixel++) {
    const offset = pixel * 3;
    if (Math.abs(data[offset] - original[offset]) > 40) {
      changed[Math.floor((pixel % info.width) / 230)]++;
    }
  }
  expect(changed.every((pixels) => pixels > 100)).toBe(true);

  await page.getByRole('button', { name: 'Retake' }).click();
  await expect(status).toContainText('3 faces in frame.');
}

test('camera permission denial can be recovered with a photo and the same look', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () => {
          const requests = Number(document.body.dataset['cameraRequests'] ?? 0);
          document.body.dataset['cameraRequests'] = String(requests + 1);
          return new Promise<MediaStream>((_, reject) => {
            document.addEventListener('deny-camera', () => {
              reject(new DOMException('denied', 'NotAllowedError'));
            }, { once: true });
          });
        },
      },
    });
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await page.getByRole('button', { name: 'Rudolph' }).click();
  const status = page.locator('#camera-status');
  await expect(status).toHaveText('Waiting for camera permission…');
  const spinner = page.locator('.camera-loader');
  await expect(spinner).toBeVisible();
  const loader = (await spinner.boundingBox())!;
  const frame = (await page.locator('.photo-frame').boundingBox())!;
  expect(loader.x).toBeGreaterThan(frame.x + frame.width / 2);
  expect(loader.y).toBeGreaterThan(frame.y + frame.height / 2);
  expect(loader.x + loader.width).toBeLessThan(frame.x + frame.width);
  expect(loader.y + loader.height).toBeLessThan(frame.y + frame.height);
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeDisabled();
  await page.getByText('Decoration settings', { exact: true }).click();
  const ears = page.getByRole('button', { name: /Cartoon ears/ });
  await ears.click();
  await page.evaluate(() => document.dispatchEvent(new Event('deny-camera')));
  await expect(status).toContainText('Camera access is blocked');
  await expect(spinner).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeDisabled();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const choosePhoto = page.getByRole('button', { name: 'Choose a photo instead' });
  for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(viewport);
    await choosePhoto.evaluate((button) => button.scrollIntoView({ block: 'center' }));
    await expect(choosePhoto).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  }
  const chooser = page.waitForEvent('filechooser');
  await choosePhoto.click();
  await (await chooser).setFiles('e2e/fixtures/group-photo.jpg');
  await expect(page.getByRole('heading', { name: 'Photo preview' })).toBeFocused();
  await expect(page.locator('.camera__status')).toContainText('3 faces found');
  await expect(ears).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toHaveCount(0);
  await expect(page.locator('body')).toHaveAttribute('data-camera-requests', '1');

  await page.getByRole('button', { name: 'Review photo' }).click();
  await expect(page.getByAltText('Your full festive photo')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download photo' }).click();
  expect((await download).suggestedFilename()).toBe('santa-ify-me.jpg');
});

test('a failed camera switch can fall back to still-photo tracking', async ({ page }) => {
  await page.addInitScript(() => {
    const camera = navigator.mediaDevices;
    const open = camera.getUserMedia.bind(camera);
    let openCount = 0;
    camera.getUserMedia = (options) => ++openCount === 1
      ? open(options)
      : Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Switch camera' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a photo instead' }).click();
  await (await chooser).setFiles('e2e/fixtures/group-photo.jpg');
  await expect(page.locator('.camera__status')).toContainText('3 faces found');
});

test('leaving the camera stops a stream that finishes opening later', async ({ page }) => {
  await page.addInitScript(() => {
    const camera = navigator.mediaDevices;
    const open = camera.getUserMedia.bind(camera);
    camera.getUserMedia = (options) =>
      new Promise((resolve, reject) => {
        document.addEventListener('finish-camera-request', () => {
          void open(options).then((stream) => {
            document.addEventListener('check-camera-track', () => {
              document.body.dataset['cameraTrack'] = stream.getVideoTracks()[0]?.readyState;
            });
            resolve(stream);
          }, reject);
        }, { once: true });
        document.body.dataset['cameraRequested'] = 'true';
      });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-camera-requested', 'true');
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Give your photos/ })).toBeFocused();
  await page.evaluate(() => document.dispatchEvent(new Event('finish-camera-request')));
  await expect.poll(() => body.evaluate((element) => {
    document.dispatchEvent(new Event('check-camera-track'));
    return element.dataset['cameraTrack'];
  })).toBe('ended');
});

test('browser Back during countdown clears it and the camera stops on results', async ({ page }) => {
  await page.addInitScript(() => {
    const streams: MediaStream[] = [];
    const camera = navigator.mediaDevices;
    const open = camera.getUserMedia.bind(camera);
    camera.getUserMedia = async (options) => {
      const stream = await open(options);
      streams.push(stream);
      return stream;
    };
    document.addEventListener('check-camera-tracks', () => {
      document.body.dataset['cameraTracks'] = streams.map((stream) =>
        stream.getVideoTracks()[0]?.readyState,
      ).join(',');
    });
  });
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Take a selfie', exact: true });
  const classic = page.getByRole('button', { name: 'Classic Santa' });
  const shutter = page.getByRole('button', { name: 'Take photo' });
  await start.click();
  await classic.click();
  await shutter.click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeFocused();
  await expect.poll(() => page.locator('body').evaluate((element) => {
    document.dispatchEvent(new Event('check-camera-tracks'));
    return element.dataset['cameraTracks'];
  })).toBe('ended');
  await classic.click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await page.getByRole('checkbox', { name: '3s timer' }).uncheck();
  await shutter.click();
  await expect(page.getByRole('heading', { name: /Well, aren’t you looking festive/ })).toBeFocused();
  await expect.poll(() => page.locator('body').evaluate((element) => {
    document.dispatchEvent(new Event('check-camera-tracks'));
    return element.dataset['cameraTracks'];
  })).toBe('ended,ended');
});

test('switch camera and countdown controls are present and operable', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await page.getByRole('button', { name: 'Switch camera' }).click();
  await expect(page.locator('.camera__status')).toBeVisible();
  const timer = page.getByRole('checkbox', { name: '3s timer' });
  await expect(timer).toBeVisible();
  await expect(timer).toBeChecked();
});

test('a live countdown can be cancelled and then restarted', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  const shutter = page.getByRole('button', { name: 'Take photo' });
  const cancel = page.getByRole('button', { name: 'Cancel countdown' });
  await expect(page.getByRole('checkbox', { name: '3s timer' })).toBeChecked();
  await expect(shutter).toBeEnabled();
  await page.clock.install();
  await shutter.click();
  const number = page.locator('.countdown__number');
  await expect(number).toHaveText('3');
  await cancel.click();
  await page.clock.runFor(3100);
  await expect(page.getByRole('timer')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Photo preview' })).toBeAttached();

  await shutter.click();
  await expect(number).toHaveText('3');
  await page.clock.runFor(1000);
  await expect(number).toHaveText('2');
  await page.clock.runFor(1000);
  await expect(number).toHaveText('1');
  await page.clock.runFor(1000);
  await expect(page.getByAltText('Your square festive profile picture')).toBeVisible();
});
