import { test, expect } from '@playwright/test';

/**
 * TZ Sections 3.7, 13:
 * B2B Teacher Panel:
 * - Classes list & invite codes (SW-B1A-4921, SW-B2I-8834) with copy feedback
 * - Creating a new class assignment
 * - Class filter & CSV export download trigger
 * - AI score override drawer (role="dialog") with audit reason & "O‘qituvchi tasdiqlagan" badge
 */

test.describe('B2B Teacher Panel', () => {
  test('displays classes, invite codes, and copies invite code', async ({ page }) => {
    await page.goto('/teacher');

    const classesSection = page.locator('section[aria-labelledby="classes-heading"]');
    await expect(classesSection).toBeVisible();
    await expect(classesSection).toContainText('Toshkent B1-A (Kechki)');
    await expect(classesSection).toContainText('SW-B1A-4921');
    await expect(classesSection).toContainText('Samarqand B2 Intensiv');
    await expect(classesSection).toContainText('SW-B2I-8834');

    const firstCopyBtn = classesSection.getByRole('button', { name: /Kodni nusxalash/i }).first();
    await firstCopyBtn.click();
    await expect(classesSection.getByRole('button', { name: /Nusxalandi/i })).toBeVisible();
  });

  test('creates a new assignment and shows confirmation notice', async ({ page }) => {
    await page.goto('/teacher');

    await page.locator('#assign-class').selectOption('cls-b2-b');
    await page.locator('#assign-module').selectOption('schreiben');
    await page.locator('#assign-level').selectOption('B2');
    await page.locator('#assign-due').fill('2026-12-20');

    await page.getByRole('button', { name: /Topshiriq yaratish/i }).click();
    const notice = page.getByRole('status');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Samarqand B2 Intensiv');
    await expect(notice).toContainText('SCHREIBEN (B2)');
  });

  test('filters students by class and triggers CSV export download', async ({ page }) => {
    await page.goto('/teacher');

    const rows = page.locator('section[aria-labelledby="students-heading"] tbody tr');
    await expect(rows).toHaveCount(4);

    // Filter to cls-b1-a (2 students)
    await page.getByLabel('Filter by class').selectOption('cls-b1-a');
    await expect(rows).toHaveCount(2);

    // Trigger CSV export and verify browser download event
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /CSV yuklab olish/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('sprachwerk-report-cls-b1-a.csv');
  });

  test('opens AI score override drawer, saves new score with audit reason, and marks student verified', async ({
    page,
  }) => {
    await page.goto('/teacher');

    // Open override drawer for Karimov Sardor (first row, AI score 74)
    const firstRow = page.locator('section[aria-labelledby="students-heading"] tbody tr').first();
    await expect(firstRow).toContainText('Karimov Sardor');
    await firstRow.getByRole('button', { name: /Bahoni tahrirlash/i }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('AUDIT · SCORE OVERRIDE');
    await expect(dialog).toContainText('Karimov Sardor');

    // Enter new score and audit reason
    await dialog.locator('#override-score-input').fill('82');
    await dialog
      .locator('#override-reason-input')
      .fill('Barcha Leitpunkte aniq va ravon tushuntirilgan, talaffuz B1.2 darajasida.');
    await dialog.getByRole('button', { name: /Saqlash/i }).click();

    // Drawer closes and table updates with 82/100 + teacher-verified badge
    await expect(dialog).toHaveCount(0);
    await expect(firstRow).toContainText('82/100');
    await expect(firstRow).toContainText(/O‘qituvchi tasdiqlagan/i);
  });
});
