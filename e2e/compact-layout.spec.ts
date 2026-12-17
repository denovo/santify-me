import { expect, test, type Locator } from '@playwright/test';
import sharp from 'sharp';

const viewports = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 664 },
];
const landscapeViewports = [
  { width: 568, height: 320 },
  { width: 640, height: 360 },
  { width: 812, height: 375 },
];
const groupPath = 'e2e/fixtures/group-photo.jpg';

async function expectWithinViewport(locator: Locator, viewport: (typeof viewports)[number]) {
  const box = (await locator.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  return box;
}

async function expectButtonTextToFit(button: Locator) {
  const fits = await button.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const label = range.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return box.width >= 44 && box.height >= 44 &&
      box.left <= label.left && box.right >= label.right &&
      box.top <= label.top && box.bottom >= label.bottom;
  });
  expect(fits, `Text and touch target for "${await button.innerText()}"`).toBe(true);
}

test('the app and privacy notice fit a narrow screen at enlarged text size', async ({ page }) => {
  await page.setViewportSize(viewports[0]);
  for (const path of ['/', '/privacy.html']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveCSS('touch-action', 'manipulation');
    const widths = await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
      return [document.documentElement.scrollWidth, document.body.scrollWidth];
    });
    expect(widths).toEqual([viewports[0].width, viewports[0].width]);
  }
});

test('Welcome shows both source actions and Group selfie on compact phones', async ({ page }) => {
  const selfie = page.getByRole('button', { name: 'Take a selfie', exact: true });
  const upload = page.getByRole('button', { name: 'Choose a photo', exact: true });
  const groupSelfie = page.getByRole('button', { name: /Group selfie/ });

  for (const viewport of [...viewports, ...landscapeViewports]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    expect(await page.evaluate(() => scrollY)).toBe(0);
    const selfieBox = await expectWithinViewport(selfie, viewport);
    const uploadBox = await expectWithinViewport(upload, viewport);
    const groupBox = await expectWithinViewport(groupSelfie, viewport);
    expect(selfieBox.y + selfieBox.height).toBeLessThanOrEqual(uploadBox.y);
    expect(uploadBox.y + uploadBox.height).toBeLessThanOrEqual(groupBox.y);
    for (const button of [selfie, upload, groupSelfie]) await expectButtonTextToFit(button);
  }

  for (const viewport of [viewports[0], landscapeViewports[0]]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    for (const button of [selfie, upload, groupSelfie]) {
      await expectButtonTextToFit(button);
      await button.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await expectWithinViewport(button, viewport);
    }
  }
  const chooser = page.waitForEvent('filechooser');
  await upload.click();
  await (await chooser).setFiles(groupPath);
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeFocused();
});

test('back actions and the settings disclosure have 44px targets on a narrow phone', async ({ page }) => {
  await page.setViewportSize(viewports[0]);
  await page.goto('/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const privacy = page.getByRole('link', { name: 'Read the privacy notice' });
  await expectButtonTextToFit(privacy);
  await privacy.click();
  const privacyBack = page.getByRole('link', { name: 'Back to Santify Me!' });
  await expectButtonTextToFit(privacyBack);
  await privacyBack.click();

  await page.getByRole('button', { name: 'Take a selfie', exact: true }).click();
  const back = page.getByRole('button', { name: 'Back to welcome' });
  await expectButtonTextToFit(back);
  await back.press('Enter');
  await expect(page.getByRole('heading', { name: /Give your photos/ })).toBeFocused();

  await page.getByLabel('Choose a photograph').setInputFiles(groupPath);
  await page.getByRole('button', { name: 'Christmas Elf' }).click();
  const home = page.getByRole('button', { name: 'Home', exact: true });
  const changeLook = page.getByRole('button', { name: 'Change look' });
  const settings = page.locator('summary').filter({ hasText: 'Decoration settings' });
  const review = page.getByRole('button', { name: 'Review photo' });
  for (const target of [home, changeLook, settings, review]) await expectButtonTextToFit(target);

  await changeLook.click();
  const close = page.getByRole('button', { name: 'Close', exact: true });
  await expectButtonTextToFit(close);
  await close.press('Enter');
  await expect(changeLook).toBeFocused();

  await review.click();
  const backToEdit = page.getByRole('button', { name: 'Back to edit' });
  await expectButtonTextToFit(backToEdit);
  await backToEdit.press('Enter');
  await expect(page.getByRole('heading', { name: 'Photo preview' })).toBeFocused();
  await home.press('Enter');
  await expect(page.getByRole('heading', { name: /Give your photos/ })).toBeFocused();
});

for (const format of ['square', 'landscape group', 'tall group'] as const) {
  test(`${format} Results show the finished photo and actions on compact phones`, async ({ page }) => {
    let photo: Parameters<Locator['setInputFiles']>[0] = groupPath;
    if (format === 'square') {
      const buffer = await sharp(groupPath).extract({ left: 0, top: 0, width: 230, height: 300 })
        .jpeg().toBuffer();
      photo = { name: 'portrait.jpg', mimeType: 'image/jpeg', buffer };
    } else if (format === 'tall group') {
      const panels = await Promise.all([0, 230].map((left) =>
        sharp(groupPath).extract({ left, top: 0, width: 230, height: 300 }).toBuffer(),
      ));
      const buffer = await sharp({
        create: { width: 230, height: 600, channels: 3, background: '#fff5e4' },
      }).composite(panels.map((input, index) => ({ input, left: 0, top: index * 300 })))
        .jpeg().toBuffer();
      photo = { name: 'tall-group.jpg', mimeType: 'image/jpeg', buffer };
    }

    await page.setViewportSize(landscapeViewports[0]);
    await page.goto('/');
    await page.getByLabel('Choose a photograph').setInputFiles(photo);
    await page.getByRole('button', { name: 'Classic Santa', exact: true }).click();
    await page.getByRole('button', { name: 'Review photo' }).click();

    const result = page.getByAltText(format === 'square'
      ? 'Your square festive profile picture'
      : 'Your full festive photo');
    const download = page.getByRole('button', { name: 'Download photo' });
    const share = page.getByRole('button', { name: 'Share photo' });
    const edit = page.getByRole('button', { name: 'Back to edit' });
    await expect(page.getByRole('heading', { name: /Well, aren’t you looking festive!/ })).toBeFocused();
    await expect.poll(() => result.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    const dimensions = await result.evaluate((img: HTMLImageElement) => ({
      width: img.naturalWidth,
      height: img.naturalHeight,
    }));
    expect(dimensions).toEqual(format === 'square' ? { width: 1080, height: 1080 }
      : format === 'landscape group' ? { width: 690, height: 300 } : { width: 230, height: 600 });
    const resultUrl = await result.getAttribute('src');
    expect(await page.evaluate(() => scrollY)).toBe(0);

    for (const viewport of [...viewports, ...landscapeViewports]) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => scrollTo(0, 0));
      const imageBox = await expectWithinViewport(result, viewport);
      const downloadBox = await expectWithinViewport(download, viewport);
      if (viewport.width > viewport.height) {
        expect(imageBox.x + imageBox.width).toBeLessThanOrEqual(downloadBox.x);
      } else {
        expect(imageBox.y + imageBox.height).toBeLessThanOrEqual(downloadBox.y);
      }
      await expect(result).toHaveAttribute('src', resultUrl!);
      expect(imageBox.width / imageBox.height).toBeCloseTo(dimensions.width / dimensions.height);
      await expectWithinViewport(share, viewport);
      await expectWithinViewport(edit, viewport);
      for (const button of [download, share, edit]) await expectButtonTextToFit(button);
    }

    for (const viewport of [viewports[0], landscapeViewports[0]]) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      for (const button of [download, share, edit]) {
        await expectButtonTextToFit(button);
        await button.evaluate((element) => element.scrollIntoView({ block: 'center' }));
        await expectWithinViewport(button, viewport);
      }
    }
    const downloaded = page.waitForEvent('download');
    await download.click();
    const { width, height } = await sharp(await (await downloaded).path()).metadata();
    expect({ width, height }).toEqual(dimensions);
    await edit.click();
    await expect(page.getByRole('heading', { name: 'Photo preview' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Switch camera' })).toHaveCount(0);
  });
}
