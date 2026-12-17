import { expect, test } from '@playwright/test';
import sharp from 'sharp';

async function portrait() {
  return sharp('e2e/fixtures/group-photo.jpg')
    .extract({ left: 230, top: 40, width: 230, height: 260 })
    .jpeg()
    .toBuffer();
}

const looks = [
  ['Oh Christmas Tree!', "You're looking tree-mendous!"],
  ['Wreath Yourself', "Season's greetings, you absolute wreath!"],
  ['Snow Globe', "You're snow joke."],
  ['Christmas Pudding', "You're an absolute pudding."],
] as const;

for (const [name, line] of looks) {
  test(`${name} captures its glint in the JPEG shown in the circular avatar`, async ({ page }) => {
    await page.addInitScript(() => {
      const trace = { preview: [] as number[], capture: [] as number[] };
      Object.assign(window, { glintTrace: trace });
      const curves = new WeakSet<CanvasRenderingContext2D>();
      const proto = CanvasRenderingContext2D.prototype;
      const { clearRect, quadraticCurveTo, fill } = proto;
      proto.clearRect = function (...args) {
        if (this.canvas.classList.contains('photo-frame__overlay')) trace.preview = [];
        Reflect.apply(clearRect, this, args);
      };
      proto.quadraticCurveTo = function (...args) {
        curves.add(this);
        Reflect.apply(quadraticCurveTo, this, args);
      };
      proto.fill = function (...args: unknown[]) {
        if (curves.delete(this)) {
          if (this.canvas.classList.contains('photo-frame__overlay')) trace.preview.push(this.globalAlpha);
          else if (this.canvas.width === 1080) trace.capture.push(this.globalAlpha);
        }
        Reflect.apply(fill, this, args);
      };
    });
    await page.goto('/');
    await page.getByLabel('Choose a photograph').setInputFiles({
      name: 'portrait.jpg', mimeType: 'image/jpeg', buffer: await portrait(),
    });
    await expect(page.locator('.characters .character')).toHaveCount(8);
    const choice = page.getByRole('button', { name, exact: true });
    await choice.scrollIntoViewIfNeeded();
    expect((await choice.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    await expect.poll(() => choice.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
    await choice.click();
    await expect(page.locator('.camera__status')).toHaveText(line);
    const glint = await page.getByRole('button', { name: 'Review photo' }).evaluate((shutter: HTMLButtonElement) => {
      const { glintTrace } = window as unknown as {
        glintTrace: { preview: number[]; capture: number[] };
      };
      return new Promise<number[]>((resolve) => {
        const captureDuringGlint = () => {
          if (!glintTrace.preview.some((alpha) => alpha > 0.25)) {
            requestAnimationFrame(captureDuringGlint);
            return;
          }
          const preview = [...glintTrace.preview];
          shutter.click();
          resolve(preview);
        };
        requestAnimationFrame(captureDuringGlint);
      });
    });
    const photo = page.getByAltText('Your square festive profile picture');
    const avatar = page.getByAltText('Circular preview of your festive avatar');
    await expect(photo).toBeVisible();
    await expect(avatar).toHaveAttribute('src', (await photo.getAttribute('src'))!);
    await expect(avatar).toHaveCSS('border-top-left-radius', '50%');
    await expect(page.getByText(line, { exact: true })).toBeVisible();
    const exportedGlint = await page.evaluate(() =>
      (window as unknown as { glintTrace: { capture: number[] } }).glintTrace.capture,
    );
    expect(exportedGlint).toEqual(glint);
    expect(await photo.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    })).toEqual([1080, 1080]);
  });
}

for (const name of ['Oh Christmas Tree!', 'Christmas Pudding', 'Rudolph']) {
  test(`${name} animates the photo preview only when motion is allowed`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByLabel('Choose a photograph').setInputFiles({
      name: 'portrait.jpg', mimeType: 'image/jpeg', buffer: await portrait(),
    });
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Review photo' })).toBeEnabled();
    const changes = () => page.locator('.photo-frame__overlay').evaluate(async (canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d')!;
      const pixels = () => ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const before = pixels();
      // Sample before the first glint or antler sway so only the new effect is visible.
      const start = performance.now();
      while (performance.now() - start < 215) await new Promise(requestAnimationFrame);
      const after = pixels();
      return before.some((value, i) => Math.abs(value - after[i]) > 8);
    });
    expect(await changes()).toBe(false);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(changes).toBe(true);
  });
}

test('Snow Globe captures the last rendered snowfall and keeps it still with reduced motion', async ({ page }) => {
  await page.addInitScript(() => {
    const trace = { preview: 0, export: 0, capturedPreview: 0 };
    Object.assign(window, { snowTrace: trace });
    const arc = CanvasRenderingContext2D.prototype.arc;
    const fill = CanvasRenderingContext2D.prototype.fill;
    const lastParticle = new WeakMap<CanvasRenderingContext2D, number>();
    CanvasRenderingContext2D.prototype.arc = function (x, y, r, ...args) {
      if (r > 1 && r < 3) lastParticle.set(this, y);
      Reflect.apply(arc, this, [x, y, r, ...args]);
    };
    CanvasRenderingContext2D.prototype.fill = function (...args: unknown[]) {
      const last = lastParticle.get(this);
      if (last !== undefined) {
        if (this.canvas.classList.contains('photo-frame__overlay')) trace.preview = last;
        if (this.canvas.width === 1080) {
          trace.export = last;
          trace.capturedPreview = trace.preview;
        }
        lastParticle.delete(this);
      }
      Reflect.apply(fill, this, args);
    };
  });
  const trace = () => page.evaluate(() => (
    window as unknown as { snowTrace: { preview: number; export: number; capturedPreview: number } }
  ).snowTrace);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('Choose a photograph').setInputFiles({
    name: 'portrait.jpg', mimeType: 'image/jpeg', buffer: await portrait(),
  });
  await page.getByRole('button', { name: 'Snow Globe', exact: true }).click();
  await expect.poll(async () => (await trace()).preview).toBeGreaterThan(0);
  const still = (await trace()).preview;
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect((await trace()).preview).toBe(still);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(async () => (await trace()).preview).not.toBe(still);
  await page.getByRole('button', { name: 'Review photo' }).click();
  await expect(page.getByAltText('Your square festive profile picture')).toBeVisible();
  const captured = await trace();
  expect(captured.export).toBeGreaterThan(0);
  expect(captured.export).toBe(captured.capturedPreview);
});

test('the wreath disappears when tracking is lost and returns when the face comes back', async ({ page }) => {
  await page.addInitScript((jpeg) => {
    let visible = true;
    document.addEventListener('toggle-subject', () => { visible = !visible; });
    navigator.mediaDevices.getUserMedia = async () => {
      const img = new Image();
      img.src = jpeg;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 480;
      const ctx = canvas.getContext('2d')!;
      const stream = canvas.captureStream(20);
      const track = stream.getVideoTracks()[0];
      const draw = () => {
        if (track.readyState === 'ended') return;
        ctx.fillStyle = '#eee';
        ctx.fillRect(0, 0, 480, 480);
        if (visible) ctx.drawImage(img, 67, 45, 345, 390);
        requestAnimationFrame(draw);
      };
      draw();
      return stream;
    };
  }, `data:image/jpeg;base64,${(await portrait()).toString('base64')}`);

  await page.goto('/');
  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  await page.getByRole('button', { name: 'Wreath Yourself' }).click();
  const status = page.locator('.camera__status');
  const hasFoliage = () => page.locator('.photo-frame__overlay').evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    let green = 0;
    for (let index = 0; index < pixels.length; index += 16) {
      if (pixels[index] < 70 && pixels[index + 1] > pixels[index] + 20 && pixels[index + 2] < 100) green++;
    }
    return green > 100;
  });
  await expect(status).toHaveText(looks[1][1]);
  await expect.poll(hasFoliage).toBe(true);
  await page.evaluate(() => document.dispatchEvent(new Event('toggle-subject')));
  await expect(status).toContainText('No face found.');
  await expect.poll(hasFoliage).toBe(false);
  await page.evaluate(() => document.dispatchEvent(new Event('toggle-subject')));
  await expect(status).toHaveText(looks[1][1]);
  await expect.poll(hasFoliage).toBe(true);
});
