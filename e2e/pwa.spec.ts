import { expect, test } from '@playwright/test';

test('manifest, metadata and icons are present', async ({ page }) => {
  await page.goto('/');
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toMatch(/(?:^|\/)manifest\.webmanifest\?release=[a-f0-9]{10}$/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#C62828');
  const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(ogImage).toMatch(/^https:\/\/santify\.me\/release\/[a-f0-9]{10}\/og-image\.png$/);
  expect((await page.request.get(new URL(ogImage!).pathname)).ok()).toBeTruthy();
  const iconHref = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(iconHref).toMatch(/^\/{1,2}release\/[a-f0-9]{10}\/favicon\.svg$/);

  const response = await page.request.get(manifestHref!);
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  expect(manifest.name).toContain('Santify Me!');
  expect(manifest.display).toBe('standalone');
  expect(manifest.orientation).toBeUndefined();
  expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === 'maskable')).toBeTruthy();
  expect(manifest.icons[0].src).toMatch(/^\/release\/[a-f0-9]{10}\/icons\//);
  for (const icon of manifest.icons) {
    const asset = await page.request.get(icon.src);
    expect(asset.ok()).toBeTruthy();
  }
});

test('hashed assets are immutable and the app shell is never cached', async ({ page }) => {
  await page.goto('/');
  const shell = await page.request.get('/index.html');
  expect(shell.headers()['cache-control']).toContain('no-cache');
  expect(shell.headers()['content-security-policy']).toContain("connect-src 'self'");
  expect(shell.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(shell.headers()['permissions-policy']).toBe('camera=(self), microphone=()');

  const script = await page.locator('script[src]').first().getAttribute('src');
  expect(script).toMatch(/(?:^|\/)main-[A-Za-z0-9_-]+\.js$/);
  const scriptResponse = await page.request.get(script!);
  expect(scriptResponse.headers()['cache-control']).toContain('immutable');

  const wordmark = await page.locator('link[rel="preload"][href$="/wordmark.svg"]').getAttribute('href');
  expect(wordmark).toMatch(/^\/release\/[a-f0-9]{10}\/art\/wordmark\.svg$/);
  const artResponse = await page.request.get(wordmark!);
  expect(artResponse.headers()['cache-control']).toContain('immutable');
});

test('welcome screen works offline after the service worker is installed', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 20_000,
  });
  // Launch once online from the installed app's start URL under SW control.
  await page.goto('/index.html');
  await expect(page.getByRole('heading', { name: /Give your photos/ })).toBeVisible();
  // On HTTPS Angular defers prefetch until idle. Wait for both the shell and
  // its illustrated assets before simulating an installed app going offline.
  const prefetchGroups = await page.evaluate(async () => {
    const { assetGroups } = await (await fetch('/ngsw.json', { cache: 'no-store' })).json();
    return assetGroups.filter(({ installMode }: { installMode: string }) => installMode === 'prefetch') as {
      name: string;
      urls: string[];
    }[];
  });
  await page.waitForFunction(
    async (groups) => {
      const keys = await caches.keys();
      for (const group of groups) {
        const key = keys.find((name) => name.endsWith(`:assets:${group.name}:cache`));
        if (!key) return false;
        const urls = new Set((await (await caches.open(key)).keys()).map(({ url }) => new URL(url).pathname));
        if (!group.urls.every((url) => urls.has(url))) return false;
      }
      return true;
    },
    prefetchGroups,
    { timeout: 30_000 },
  );
  await page.context().setOffline(true);
  await page.setViewportSize({ width: 568, height: 320 });
  await page.reload();
  await expect(
    page.getByRole('heading', { name: /Give your photos a little Christmas spirit/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('heading', { name: /Give your photos/ })).toBeFocused();
});

test('layout fits portrait and landscape viewports', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  const classic = page.getByRole('button', { name: 'Classic Santa' });
  const portrait = await classic.locator('img').boundingBox();
  expect(portrait?.width).toBeGreaterThanOrEqual(88);
  await classic.click();

  for (const viewport of [
    { width: 375, height: 667 },
    { width: 390, height: 844 },
    { width: 812, height: 375 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(page.locator('.photo-frame')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('region', { name: 'Festive controls' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Take photo' })).toBeInViewport({ ratio: 1 });
    const frame = await page.locator('.photo-frame').boundingBox();
    expect(frame?.width).toBeGreaterThan(180);
    expect(frame?.width).toBeCloseTo(frame!.height, 0);
  }

  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  expect((await page.locator('.photo-frame').boundingBox())?.width).toBeGreaterThan(150);
  const shutter = page.getByRole('button', { name: 'Take photo' });
  await expect(shutter).toBeEnabled();
  await shutter.scrollIntoViewIfNeeded();
  await expect(shutter).toBeInViewport({ ratio: 1 });
});
