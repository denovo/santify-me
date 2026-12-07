import { expect, test } from '@playwright/test';

test('camera controls and toggles work with the chosen character', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Santify me!' }).click();
  await expect(page.locator('video')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rudolph' }).click();

  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
  await expect(page.getByText('Finding your face…')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Cartoon ears/ })).toBeVisible();
  const realistic = page.getByRole('button', { name: /Realistic style/ });
  await expect(realistic).toHaveAttribute('aria-pressed', 'false');
  await realistic.click();
  await expect(realistic).toHaveAttribute('aria-pressed', 'true');

  const ears = page.getByRole('button', { name: /Cartoon ears/ });
  await expect(ears).toHaveAttribute('aria-pressed', 'true');
  await ears.click();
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

test('camera permission denial directs users to the welcome upload', async ({ browser }) => {
  const context = await browser.newContext({ permissions: [] });
  await context.grantPermissions([]);
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
        enumerateDevices: () => Promise.resolve([]),
      },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Santify me!' }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await expect(page.locator('.camera__status')).toContainText('Go back to upload a photo', {
    ignoreCase: true,
  });
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeDisabled();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to welcome' }).click();
  await expect(page.getByRole('button', { name: 'Upload a photo', exact: true })).toBeVisible();
  await context.close();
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
  await page.getByRole('button', { name: 'Santify me!' }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-camera-requested', 'true');
  await page.getByRole('button', { name: 'Back to welcome' }).click();
  await expect(page.getByRole('heading', { name: /Give your profile picture/ })).toBeFocused();
  await page.evaluate(() => document.dispatchEvent(new Event('finish-camera-request')));
  await expect.poll(() => body.evaluate((element) => {
    document.dispatchEvent(new Event('check-camera-track'));
    return element.dataset['cameraTrack'];
  })).toBe('ended');
});

test('leaving during countdown clears it and the camera stops on results', async ({ page }) => {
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
  const start = page.getByRole('button', { name: 'Santify me!' });
  const classic = page.getByRole('button', { name: 'Classic Santa' });
  const shutter = page.getByRole('button', { name: 'Take photo' });
  await start.click();
  await classic.click();
  await shutter.click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: 'Back to welcome' }).click();
  await start.click();
  await classic.click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Use a three second countdown' }).uncheck();
  await shutter.click();
  await expect(page.getByRole('heading', { name: /Well, aren’t you looking festive/ })).toBeFocused();
  await expect.poll(() => page.locator('body').evaluate((element) => {
    document.dispatchEvent(new Event('check-camera-tracks'));
    return element.dataset['cameraTracks'];
  })).toBe('ended,ended');
});

test('switch camera and countdown controls are present and operable', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Santify me!' }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await page.getByRole('button', { name: 'Switch camera' }).click();
  await expect(page.locator('.camera__status')).toBeVisible();
  const timer = page.getByRole('checkbox', { name: 'Use a three second countdown' });
  await expect(timer).toBeVisible();
  await expect(timer).toBeChecked();
});
