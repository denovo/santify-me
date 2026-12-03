import { expect, test } from '@playwright/test';

test('camera controls, character selection and toggles work', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Santify me!' }).click();

  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
  await expect(page.getByText('Finding your face…')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Choose a Christmas character' })).toBeVisible();

  const santa = page.getByRole('radio', { name: /Classic Santa/ });
  const rudolph = page.getByRole('radio', { name: /Rudolph/ });
  await expect(santa).toHaveAttribute('aria-checked', 'true');

  await rudolph.click();
  await expect(rudolph).toHaveAttribute('aria-checked', 'true');
  await expect(santa).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('button', { name: /Cartoon ears/ })).toBeVisible();
  const realistic = page.getByRole('button', { name: /Realistic style/ });
  await expect(realistic).toHaveAttribute('aria-pressed', 'false');
  await realistic.click();
  await expect(realistic).toHaveAttribute('aria-pressed', 'true');

  const ears = page.getByRole('button', { name: /Cartoon ears/ });
  await expect(ears).toHaveAttribute('aria-pressed', 'true');
  await ears.click();
  await expect(ears).toHaveAttribute('aria-pressed', 'false');

  await santa.click();
  await expect(page.getByRole('button', { name: /Festive outfit/ })).toBeVisible();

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

test('camera permission denial offers the upload fallback', async ({ browser }) => {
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
  await expect(page.locator('.camera__status')).toContainText('Camera access was blocked');
  await expect(page.getByRole('button', { name: 'Or upload a photo' })).toBeVisible();
  await context.close();
});

test('switch camera and countdown controls are present and operable', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Santify me!' }).click();
  await page.getByRole('button', { name: 'Switch camera' }).click();
  await expect(page.locator('.camera__status')).toBeVisible();
  const timer = page.getByRole('checkbox', { name: 'Use a three second countdown' });
  await expect(timer).toBeVisible();
  await expect(timer).toBeChecked();
});
