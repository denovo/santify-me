import { expect, test } from '@playwright/test';

test('welcome screen establishes the brand and privacy promise', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/Santify Me! — Free Christmas Profile Picture Maker/);
  await expect(
    page.getByRole('heading', { name: /Give your photos a little Christmas spirit/ }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Take a selfie', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose a photo', exact: true })).toBeVisible();
  await expect(page.getByText(/Free · Private · No sign-up/)).toBeVisible();
  await expect(page.locator('.welcome__santa')).toBeVisible();
  await expect(page.locator('.welcome__actions .btn')).toHaveCount(2);
  await expect(page.locator('.welcome__examples img')).toHaveCount(4);
  await expect.poll(() => page.locator('.welcome__examples img').evaluateAll(images =>
    images.every(image => (image as HTMLImageElement).naturalWidth === 192))).toBe(true);
  await expect(page.getByRole('button', { name: 'Classic Santa' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Take a selfie as/ })).toHaveCount(0);
});

test('a returning visitor can open their last look directly from Welcome', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => {
        const requests = Number(document.body.dataset['cameraRequests'] ?? 0);
        document.body.dataset['cameraRequests'] = String(requests + 1);
        return new Promise<MediaStream>(() => {});
      } },
    });
  });
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Take a selfie', exact: true });
  await start.click();
  await page.getByRole('button', { name: 'Christmas Elf', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-camera-requests', '1');
  await page.reload();
  const shortcut = page.getByRole('button', { name: 'Take a selfie as Christmas Elf' });
  for (const viewport of [
    { width: 320, height: 568 }, { width: 360, height: 640 }, { width: 390, height: 664 },
    { width: 568, height: 320 }, { width: 640, height: 360 },
  ]) {
    await page.setViewportSize(viewport);
    for (const button of [start, page.getByRole('button', { name: 'Choose a photo' }),
      page.getByRole('button', { name: /Group selfie/ }), shortcut]) {
      await expect(button).toBeInViewport({ ratio: 1 });
    }
  }
  await shortcut.click();
  await expect(page.getByRole('heading', { name: 'Photo preview' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Change look' })).toHaveAccessibleDescription('Christmas Elf');
  await expect(page.locator('body')).toHaveAttribute('data-camera-requests', '1');
  await page.goBack();
  await expect(shortcut).toBeVisible();
});

for (const storage of ['invalid', 'unavailable'] as const) {
  test(`${storage} preferences leave the ordinary selfie path available`, async ({ page }) => {
    await page.addInitScript((storage) => {
      if (storage === 'invalid') {
        localStorage.setItem('santify-preferences', JSON.stringify({ character: 'removed-look' }));
      } else {
        Object.defineProperty(window, 'localStorage', { get() {
          throw new DOMException('Storage unavailable', 'SecurityError');
        } });
      }
    }, storage);
    await page.goto('/');
    await expect(page.getByRole('button', { name: /Take a selfie as/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeFocused();
  });
}

test('character choice is remembered and carried into the camera', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await page.getByRole('button', { name: 'Christmas Elf' }).click();
  await page.getByText('Decoration settings', { exact: true }).click();
  await expect(page.getByRole('button', { name: /Festive outfit/ })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Christmas Elf' })).toHaveAccessibleDescription(
    /Current choice/,
  );
});

test('snow is decorative and excluded from the camera flow', async ({ page }) => {
  await page.goto('/');
  const snow = page.locator('.snow-overlay');
  await expect(snow).toBeVisible();
  await expect(snow).toHaveAttribute('aria-hidden', 'true');

  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
  await expect(snow).toHaveCount(0);
});

test('snow ignores document growth, coalesces resize bursts and responds to motion changes', async ({ page }) => {
  await page.setViewportSize({ width: 416, height: 844 });
  await page.goto('/');
  const snow = page.locator('.snow-overlay');
  const measure = () => snow.evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height]);
  await expect(snow).toBeVisible();
  const normal = await measure();
  expect(normal[0]).toBeLessThanOrEqual(624);
  expect(normal[1]).toBeLessThanOrEqual(1266);
  const writes = await snow.evaluate(async (canvas) => {
    let count = 0;
    const observer = new MutationObserver(records => count += records.length);
    observer.observe(canvas, { attributes: true, attributeFilter: ['width', 'height'] });
    document.body.style.height = '115556px';
    Object.defineProperty(window, 'innerHeight', { value: 115556, configurable: true });
    for (let i = 0; i < 100; i++) window.dispatchEvent(new Event('resize'));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    observer.disconnect();
    return count;
  });
  expect(writes).toBe(0);
  expect(await measure()).toEqual(normal);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(snow).toBeHidden();
  await expect.poll(measure).toEqual([1, 1]);
  await page.setViewportSize({ width: 3000, height: 2800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(async () => (await measure())[0]).toBeGreaterThan(1);
  const [width, height] = await measure();
  expect(Math.max(width, height)).toBeLessThanOrEqual(2048);
  expect(width * height).toBeLessThanOrEqual(2_000_000);
});

test('primary actions are reachable by keyboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Choose a photo', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Choose a photograph')).not.toBeFocused();
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).focus();
  await expect(page.getByRole('button', { name: 'Take a selfie', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Take photo' })).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Classic Santa' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Photo preview' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
});
