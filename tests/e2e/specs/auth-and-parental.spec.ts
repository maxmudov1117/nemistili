import { test, expect } from '@playwright/test';

/**
 * TZ Sections 3.1, 9.2, 13:
 * - Google OAuth 2.0 & Telegram Bot (@SprachwerkAuthBot) login options
 * - Phone OTP (+998) login tab
 * - Mandatory <16 age check triggering Parental Consent workflow
 * - Blocks completion if parental consent fields or checkboxes are missing
 */

test.describe('Authentication & <16 Parental Consent Flow', () => {
  test('displays Google OAuth, Telegram Bot, and Phone OTP login options', async ({ page }) => {
    await page.goto('/auth');

    const tablist = page.getByRole('tablist', { name: 'Authentication methods' });
    await expect(tablist).toBeVisible();

    // OAuth tab active by default
    await expect(page.getByRole('button', { name: /Google/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Telegram/i })).toBeVisible();
    await expect(page.getByText('@SprachwerkAuthBot')).toBeVisible();

    // Switch to Phone OTP tab
    await tablist.getByRole('tab', { name: /OTP/i }).click();
    await expect(page.locator('#phone-input')).toBeVisible();

    await page.locator('#phone-input').fill('+998 90 123 45 67');
    await page.getByRole('button', { name: /SMS/i }).click();
    await expect(page.locator('#otp-input')).toBeVisible();
  });

  test('triggers mandatory Parental Consent flow for users under 16 and validates required fields', async ({
    page,
  }) => {
    await page.goto('/auth');

    // Select Google OAuth provider
    await page.getByRole('button', { name: /Google/i }).click();
    await expect(page.getByText('TANLANDI')).toBeVisible();

    // Adult birth year (2005 -> age 21 in 2026): parental consent region must NOT be visible
    await page.locator('#birth-year').fill('2005');
    const parentalRegion = page.getByRole('region', { name: 'Parental consent' });
    await expect(parentalRegion).toHaveCount(0);

    // Minor birth year (2012 -> age 14 in 2026): parental consent region MUST appear
    await page.locator('#birth-year').fill('2012');
    await expect(parentalRegion).toBeVisible();
    await expect(parentalRegion).toContainText(/TZ 3\.1 \/ 9\.2/i);

    // Attempt to submit without filling parental consent -> must show error alert
    await page.getByRole('button', { name: /Tasdiqlash va davom etish/i }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/ota-ona roziligi/i);

    // Fill parent details & check both mandatory voice and data consent checkboxes
    await page.locator('#parent-name').fill('Karimova Dilnoza');
    await page.locator('#parent-contact').fill('+998 90 777 88 99');
    const checkboxes = parentalRegion.locator('input[type="checkbox"]');
    expect(await checkboxes.count()).toBe(2);
    await checkboxes.nth(0).check();
    await checkboxes.nth(1).check();

    // Submit again -> succeeds and displays confirmation with parent info
    await page.getByRole('button', { name: /Tasdiqlash va davom etish/i }).click();
    const statusBox = page.getByRole('status');
    await expect(statusBox).toBeVisible();
    await expect(statusBox).toContainText('AUTH OK · GOOGLE');
    await expect(statusBox).toContainText('Karimova Dilnoza');
    await expect(statusBox.getByRole('link', { name: /Daraja testi/i })).toBeVisible();
  });

  test('completes Telegram Bot authentication for adult learner without parental consent', async ({
    page,
  }) => {
    await page.goto('/auth');

    await page.getByRole('button', { name: /Telegram/i }).click();
    await page.locator('#birth-year').fill('2000');
    await page.getByRole('button', { name: /Tasdiqlash va davom etish/i }).click();

    const statusBox = page.getByRole('status');
    await expect(statusBox).toBeVisible();
    await expect(statusBox).toContainText('AUTH OK · TELEGRAM');
  });
});
