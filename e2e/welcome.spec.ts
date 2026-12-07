import { expect, test } from '@playwright/test';

test('welcome screen establishes the brand and privacy promise', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/Santify Me! — Free Christmas Profile Picture Maker/);
  await expect(
    page.getByRole('heading', { name: /Give your profile picture a little Christmas spirit/ }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Santify me!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload a photo', exact: true })).toBeVisible();
  await expect(page.getByText(/Even Santa doesn’t get a copy/)).toBeVisible();
  await expect(page.locator('.welcome__santa')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Classic Santa' })).toHaveCount(0);
});

test('character choice is remembered and carried into the camera', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Santify me!' }).click();
  await page.getByRole('button', { name: 'Christmas Elf' }).click();
  await expect(page.getByRole('button', { name: /Festive outfit/ })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Santify me!' }).click();
  await expect(page.getByRole('button', { name: 'Christmas Elf' })).toHaveAccessibleDescription(
    /Current choice/,
  );
});

test('snow is decorative and excluded from the camera flow', async ({ page }) => {
  await page.goto('/');
  const snow = page.locator('.snow-overlay');
  await expect(snow).toBeVisible();
  await expect(snow).toHaveAttribute('aria-hidden', 'true');

  await page.getByRole('button', { name: 'Santify me!' }).click();
  await page.getByRole('button', { name: 'Classic Santa' }).click();
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
  await expect(snow).toHaveCount(0);
});

test('primary actions are reachable by keyboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Upload a photo', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Upload a photograph')).not.toBeFocused();
  await page.getByRole('button', { name: 'Santify me!' }).focus();
  await expect(page.getByRole('button', { name: 'Santify me!' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Take photo' })).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Classic Santa' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Photo preview' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
});
