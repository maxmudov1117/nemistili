import { test, expect } from '@playwright/test';

/**
 * TZ Sections 1.4, 7.1, 7.4, 13:
 * - Swiss / Dieter Rams layout integrity (zero horizontal overflow on 375px mobile & desktop)
 * - Long German compound words never break layout containers
 * - uz-Latn / ru / de i18n language switching
 * - Mandatory Goethe/telc non-affiliation & "Taxminiy baho" legal disclaimer
 * - WCAG 2.1 AA accessibility landmarks & skip-link
 */

test.describe('Landing Page, Swiss Layout Integrity, i18n & WCAG Landmarks', () => {
  test('renders zero horizontal overflow at 375px mobile viewport and handles long German words', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    // 1. Assert zero horizontal overflow on the document
    const overflow = await page.evaluate(() => {
      return {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    // 2. Switch to German (longest UI labels & compound nouns) and re-check overflow
    await page.getByRole('group', { name: 'Language switcher' }).getByRole('button', { name: 'DE' }).click();
    await expect(page.locator('h1')).toContainText('Angst vor Sprechen?');

    const overflowDe = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflowDe.scrollWidth).toBeLessThanOrEqual(overflowDe.clientWidth + 1);

    // 3. Inject an extra-long German compound word into a paragraph container to verify word-wrapping rules
    const breaksContainer = await page.evaluate(() => {
      const target = document.querySelector('main p');
      if (!target) return false;
      const original = target.textContent;
      target.textContent =
        'Fremdsprachenprüfungsvorbereitungsplattform und Sprachkompetenzbewertungsverfahren im Alltag.';
      const broken = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      target.textContent = original;
      return broken;
    });
    expect(breaksContainer).toBe(false);
  });

  test('switches seamlessly across uz-Latn, ru, and de locales', async ({ page }) => {
    await page.goto('/');

    const switcher = page.getByRole('group', { name: 'Language switcher' });
    const uzBtn = switcher.getByRole('button', { name: 'UZ' });
    const ruBtn = switcher.getByRole('button', { name: 'RU' });
    const deBtn = switcher.getByRole('button', { name: 'DE' });

    // Default uz-Latn
    await expect(uzBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#hero-heading')).toContainText('Sprechen’dan qo‘rqasanmi?');

    // Switch to RU
    await ruBtn.click();
    await expect(ruBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(uzBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#hero-heading')).toContainText('Боишься Sprechen?');

    // Switch to DE
    await deBtn.click();
    await expect(deBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#hero-heading')).toContainText('Angst vor Sprechen?');

    // Switch back to UZ
    await uzBtn.click();
    await expect(uzBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#hero-heading')).toContainText('Sprechen’dan qo‘rqasanmi?');
  });

  test('displays mandatory Goethe/telc legal disclaimer and estimate notice (TZ 1.4)', async ({ page }) => {
    await page.goto('/');

    const disclaimer = page.locator('footer').getByRole('note');
    await expect(disclaimer).toBeVisible();
    await expect(disclaimer).toContainText(/Goethe \/ telc/i);
    await expect(disclaimer).toContainText(/taxminiy baho/i);

    // Also verify disclaimer translates accurately in German
    await page.getByRole('group', { name: 'Language switcher' }).getByRole('button', { name: 'DE' }).click();
    const disclaimerDe = page.locator('footer').getByRole('note');
    await expect(disclaimerDe).toBeVisible();
    await expect(disclaimerDe).toContainText(/keine Verbindung zu offiziellen Prüfungsinstituten/i);
  });

  test('satisfies WCAG 2.1 AA landmarks, skip-link, and single H1 structure', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator('header.site-header')).toBeVisible();
    await expect(page.locator('main#main-content')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();

    // Skip to content link points to #main-content
    const skipLink = page.locator('a.skip-link[href="#main-content"]');
    await expect(skipLink).toHaveCount(1);

    // Exactly one H1 on the page
    await expect(page.locator('h1')).toHaveCount(1);

    // German sample content explicitly marked with lang="de" for screen readers
    const germanBlocks = page.locator('[lang="de"]');
    expect(await germanBlocks.count()).toBeGreaterThanOrEqual(3);
  });

  test('server HTML contains the landing text for search engines', async ({ request }) => {
    const html = await (await request.get('/')).text();
    expect(html).toContain('id="hero-heading"');
    expect(html).toContain('id="mini-test"');
  });

  test('mini-test gives an estimated level without login', async ({ page }) => {
    await page.goto('/');
    const test = page.locator('#mini-test');
    await test.getByRole('button', { name: 'Boshlash' }).click();
    for (const word of ['komme', 'ein', 'bin', 'meinen', 'weil', 'dem', 'hätte', 'Trotz']) {
      await test.getByRole('button', { name: word, exact: true }).click();
    }
    await expect(test.getByRole('heading', { name: 'B2' })).toBeVisible();
    await expect(test.getByRole('note')).toContainText('rasmiy imtihon natijasi emas');
  });
});
