import { expect, test, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function hats(preview: Locator) {
  return preview.evaluate(async (element: HTMLCanvasElement | HTMLImageElement) => {
    let canvas: HTMLCanvasElement;
    if (element instanceof HTMLImageElement) {
      await element.decode();
      canvas = document.createElement('canvas');
      canvas.width = element.naturalWidth;
      canvas.height = element.naturalHeight;
      canvas.getContext('2d')!.drawImage(element, 0, 0);
    } else {
      canvas = element;
    }
    const { width, height } = canvas;
    const video = element.parentElement?.querySelector<HTMLVideoElement>(
      'video.photo-frame__video--group',
    );
    const pictureHeight = video?.videoWidth
      ? (width * video.videoHeight) / video.videoWidth
      : height;
    const top = (height - pictureHeight) / 2;
    const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    const left: { x: number; y: number }[] = [];
    let right = 0;
    for (let y = Math.ceil(top); y < top + pictureHeight * 0.47; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (data[i + 1] <= data[i] * 1.35 || data[i + 1] <= data[i + 2] * 1.35) continue;
        if (x < width / 3) left.push({ x, y });
        else right++;
      }
    }
    const meanX = left.reduce((sum, point) => sum + point.x, 0) / left.length;
    const meanY = left.reduce((sum, point) => sum + point.y, 0) / left.length;
    // Pick a painted pixel; a decoration's geometric centre can be transparent.
    let point = left[0];
    let distance = Infinity;
    for (const candidate of left) {
      const next = Math.hypot(candidate.x - meanX, candidate.y - meanY);
      if (next < distance) {
        point = candidate;
        distance = next;
      }
    }
    const rect = element.getBoundingClientRect();
    const scale = Math.min(rect.width / width, rect.height / height);
    return {
      heightRatio: (meanY - top) / pictureHeight,
      left: left.length,
      right,
      x: rect.left + (rect.width - width * scale) / 2 + (point?.x ?? 0) * scale,
      y: rect.top + (rect.height - height * scale) / 2 + (point?.y ?? 0) * scale,
    };
  });
}

test('dragging one decoration edits only that face, matches the export, and can be reset', async ({
  page,
  hasTouch,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('Choose a photograph').setInputFiles('e2e/fixtures/group-photo.jpg');
  await page.getByRole('button', { name: 'Christmas Elf' }).click();
  await expect(page.getByRole('status').filter({ hasText: '3 faces found' })).toBeVisible();
  const preview = page.locator('.photo-frame__overlay');
  const reset = page.locator('.camera__header').getByRole('button', { name: 'Reset edits' });
  if (hasTouch) {
    await expect(page.getByText('Drag to move. Pinch to resize.')).toBeVisible();
  } else {
    await expect(page.getByText(/Use − .* to resize/)).toBeVisible();
  }
  const before = await hats(preview);
  expect(before.left).toBeGreaterThan(200);
  await expect(reset).toBeHidden();

  await page.mouse.move(before.x, before.y);
  await expect(preview).toHaveCSS('cursor', 'grab');
  await page.mouse.down();
  await page.mouse.move(before.x, before.y + 15, { steps: 4 });
  await page.mouse.up();
  await expect(reset).toBeVisible();
  await expect
    .poll(async () => (await hats(preview)).heightRatio)
    .toBeGreaterThan(before.heightRatio + 0.03);
  expect((await hats(preview)).right).toBe(before.right);

  if (hasTouch) {
    const cdp = await page.context().newCDPSession(page);
    const dragged = await hats(preview);
    const { x, y } = dragged;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x, y, id: 1 },
        { x: x + 26, y, id: 2 },
      ],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: x - 5, y, id: 1 },
        { x: x + 31, y, id: 2 },
      ],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => (await hats(preview)).left).toBeGreaterThan(dragged.left * 1.15);
    expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  } else {
    const dragged = await hats(preview);
    await page.getByRole('button', { name: 'Enlarge selection' }).click();
    await expect.poll(async () => (await hats(preview)).left).toBeGreaterThan(dragged.left * 1.12);
    expect((await hats(preview)).right).toBe(before.right);
    await page.getByRole('button', { name: 'Shrink selection' }).click();
    await expect.poll(async () => (await hats(preview)).left).toBeCloseTo(dragged.left, 0);
    await preview.dispatchEvent('wheel', {
      clientX: dragged.x, clientY: dragged.y, deltaY: -10, ctrlKey: true, cancelable: true,
    });
    await expect.poll(async () => (await hats(preview)).left).toBeGreaterThan(dragged.left * 1.12);
  }

  const edited = await hats(preview);
  await page.getByRole('button', { name: 'Review photo' }).click();
  const saved = await hats(page.getByAltText('Your full festive photo'));
  expect(Math.abs(saved.heightRatio - edited.heightRatio)).toBeLessThan(0.015);
  expect(saved.left / edited.left).toBeGreaterThan(0.9);
  expect(saved.left / edited.left).toBeLessThan(1.12);

  await page.getByRole('button', { name: 'Back to edit' }).click();
  await expect(reset).toBeVisible();
  await reset.click();
  await expect(reset).toBeHidden();
  await expect
    .poll(async () => (await hats(preview)).heightRatio)
    .toBeCloseTo(before.heightRatio, 2);

  await page.getByText('Decoration settings', { exact: true }).click();
  await page.getByLabel('Decoration', { exact: true }).selectOption({ label: 'elf hat — Face 1' });
  await page.getByRole('button', { name: 'Move down', exact: true }).click();
  await expect(reset).toBeVisible();
  await expect
    .poll(async () => (await hats(preview)).heightRatio)
    .toBeGreaterThan(before.heightRatio + 0.006);
});

test('manual edits follow their face into a live group capture', async ({ page }) => {
  const fixture = readFileSync('e2e/fixtures/group-photo.jpg').toString('base64');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((jpeg) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const image = new Image();
      image.src = jpeg;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      const stream = canvas.captureStream(20);
      const draw = () => {
        if (!stream.active) return;
        ctx.drawImage(image, 0, 0);
        setTimeout(draw, 80);
      };
      draw();
      return stream;
    };
  }, `data:image/jpeg;base64,${fixture}`);
  await page.goto('/');
  await page.getByRole('button', { name: /Group selfie/ }).click();
  await page.getByRole('button', { name: 'Christmas Elf' }).click();
  await page.getByRole('button', { name: 'Mirror the preview' }).click();
  await page.getByRole('checkbox', { name: '3s timer' }).uncheck();
  await expect(page.getByText('3 faces in frame. The whole photo will be saved.')).toBeVisible();
  const preview = page.locator('.photo-frame__overlay');
  const before = await hats(preview);
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x, before.y + 13, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Reset edits' })).toBeVisible();
  await expect
    .poll(async () => (await hats(preview)).heightRatio)
    .toBeGreaterThan(before.heightRatio + 0.03);
  await page.getByRole('button', { name: 'Take photo' }).click();
  const result = page.getByAltText('Your festive group photo');
  await expect(result).toBeVisible();
  const saved = await hats(result);
  expect(saved.heightRatio).toBeGreaterThan(before.heightRatio + 0.025);
});
