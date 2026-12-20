import { test, expect } from '@playwright/test';

/**
 * TZ Sections 1.4, 3.2–3.8, 13:
 * Full learner E2E journey:
 *   Landing -> Placement -> Sprechen (mic test, mode toggle, state machine, 30s reconnect, text fallback)
 *   -> Schreiben editor -> Lesen/Hören mock test (strict 2x audio replay enforcement)
 *   -> Result page ("Taxminiy baho" disclaimer & clickable [t_start – t_end] evidence quotes)
 *   -> Pricing (Payme / Click / Uzum checkout)
 */

test.describe('Full Learner Exam Preparation Journey', () => {
  test('Step 1: Landing -> Placement test (Lesen, Hören, Sprechen, Result)', async ({ page }) => {
    await page.goto('/');

    // Click primary CTA to enter Placement Test
    await page.getByRole('link', { name: /Darajani bepul aniqlash/i }).click();
    await expect(page).toHaveURL(/\/placement/);

    // Step 01: Lesen
    await expect(page.locator('section[aria-label="Lesen sample"]')).toBeVisible();
    await page.getByLabel('Sich vorab per E-Mail anmelden.').check();
    await page.getByRole('button', { name: /Keyingi bosqich/i }).click();

    // Step 02: Hören (verify replay counter starts at 2)
    const horenSection = page.locator('section[aria-label="Hören sample"]');
    await expect(horenSection).toBeVisible();
    await expect(horenSection).toContainText('2');
    await page.getByLabel('Gleis 7 mit zwanzig Minuten Verspätung').check();
    await page.getByRole('button', { name: /Keyingi bosqich/i }).click();

    // Step 03: Sprechen text fallback
    await expect(page.locator('section[aria-label="Sprechen prompt"]')).toBeVisible();
    await page
      .locator('#placement-fallback')
      .fill(
        'Ich heiße Sardor, ich lerne Deutsch seit einem Jahr, weil ich in Deutschland Informatik studieren möchte.'
      );
    await page.getByRole('button', { name: /Natijani hisoblash/i }).click();

    // Step 04: Result with mandatory DisclaimerBanner and CEFR band
    await expect(page.getByRole('note', { name: /TAXMINIY BAHO/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Haftalik rejaga/i })).toBeVisible();
  });

  test('Step 2: Sprechen session (mic test, mode toggle, state machine, 30s reconnect, text fallback)', async ({
    page,
  }) => {
    await page.goto('/sprechen');

    // Mode toggle: Exam (default) <-> Practice
    const examModeBtn = page.getByRole('button', { name: /Imtihon rejimi/i });
    const practiceModeBtn = page.getByRole('button', { name: /Mashq rejimi/i });
    await expect(examModeBtn).toHaveAttribute('aria-pressed', 'true');
    await practiceModeBtn.click();
    await expect(practiceModeBtn).toHaveAttribute('aria-pressed', 'true');
    await examModeBtn.click();
    await expect(examModeBtn).toHaveAttribute('aria-pressed', 'true');

    // Mic test button present & clickable (may grant or fall back to text mode in headless browser)
    const micTestBtn = page.getByRole('button', { name: /Mikrofonni tekshirish/i });
    await expect(micTestBtn).toBeVisible();
    await micTestBtn.click();

    // Start live session
    await page.getByRole('button', { name: /Sessiyani boshlash/i }).click();

    // Verify Examiner state machine transitions: intro -> prep -> speak -> qa -> wrap_up
    const stateSteps = page.locator('.state-machine .state-step');
    await expect(stateSteps).toHaveCount(5);
    await expect(stateSteps.nth(0)).toHaveAttribute('data-status', 'active');

    const advanceBtn = page.getByRole('button', { name: /Keyingi bosqich/i });
    await advanceBtn.click();
    await expect(stateSteps.nth(0)).toHaveAttribute('data-status', 'done');
    await expect(stateSteps.nth(1)).toHaveAttribute('data-status', 'active');

    await advanceBtn.click();
    await expect(stateSteps.nth(2)).toHaveAttribute('data-status', 'active');

    // Test 30-second disconnect & resume banner
    await page.getByRole('button', { name: /30s uzilishni sinash/i }).click();
    const reconnectBanner = page.locator('.banner-reconnect');
    await expect(reconnectBanner).toBeVisible();
    await expect(reconnectBanner).toContainText(/TOKEN:/);
    await reconnectBanner.getByRole('button', { name: /Hozir tiklash/i }).click();
    await expect(reconnectBanner).toHaveCount(0);

    // Ensure text fallback mode is open and send a German learner turn
    const fallbackToggle = page.getByRole('button', { name: /Matnli zaxira rejimi/i });
    const toggleText = await fallbackToggle.textContent();
    if (toggleText?.includes('OFF')) {
      await fallbackToggle.click();
    }
    const textInput = page.getByPlaceholder(/Nemis tilida javobingizni kiriting/i);
    await expect(textInput).toBeVisible();
    await textInput.fill('Wir könnten uns am Samstag um 16 Uhr im Zentrum treffen.');
    await page.getByRole('button', { name: /^Yuborish$/i }).click();
    await expect(page.getByText('Wir könnten uns am Samstag um 16 Uhr im Zentrum treffen.')).toBeVisible();

    // Finish session -> redirects to Result page
    await page.getByRole('button', { name: /Sessiyani yakunlash/i }).click();
    await expect(page).toHaveURL(/\/results\/demo-b1-sprechen/);
  });

  test('Step 3: Schreiben editor (level switch, umlaut bar, word count, submit)', async ({ page }) => {
    await page.goto('/schreiben');

    // Switch between B1 and B2
    const levelGroup = page.getByRole('group', { name: 'Level selection' });
    await levelGroup.getByRole('button', { name: 'B2' }).click();
    await expect(page.getByText(/Forumsbeitrag/i)).toBeVisible();
    await levelGroup.getByRole('button', { name: 'B1' }).click();
    await expect(page.getByText(/Persönlicher Brief/i)).toBeVisible();

    // Type German text and use Umlaut quick-insert button
    const editor = page.locator('#schreiben-editor');
    await editor.fill(
      'Lieber Lukas, es tut mir sehr leid, dass ich am Wochenende nicht zu deiner Geburtstagsfeier kommen konnte. Ich war leider krank. Wie war die Feier und wer war dabei? Wir k'
    );
    await page.getByRole('group', { name: 'German special characters' }).getByRole('button', { name: 'ö' }).click();
    await expect(editor).toHaveValue(/Wir kö$/);

    // Submit and verify rubric feedback + DisclaimerBanner
    await page.getByRole('button', { name: /Tekshirishga yuborish/i }).click();
    await expect(page.getByRole('note', { name: /TAXMINIY BAHO/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /To‘liq tahlil sahifasini ochish/i })).toBeVisible();
  });

  test('Step 4: Lesen & Hören mock test with strict 2x audio replay enforcement', async ({ page }) => {
    await page.goto('/practice');

    // Complete Lesen tasks (MC, Richtig/Falsch, Zuordnung, Lückentext)
    await page.getByLabel('Fernzüge wie der ICE').check();
    await page.getByRole('button', { name: 'FALSCH' }).click();
    await page.locator('#match-a').selectOption('2');
    await page.locator('#match-b').selectOption('1');
    await page.locator('#fill-blank').fill('obwohl');

    await page.getByRole('button', { name: /Javoblarni tekshirish/i }).click();
    await expect(page.getByText(/5 \/ 5/)).toBeVisible();

    // Switch to Hören tab and verify strict 2x replay limit
    await page.getByRole('tab', { name: /Hören/i }).click();
    const horenSection = page.locator('section[aria-label="Hören mock test"]');
    await expect(horenSection).toBeVisible();
    await expect(horenSection).toContainText('2 / 2');

    // Stub speechSynthesis so playback completes deterministically across headless browsers
    await page.evaluate(() => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.speak = (utter: SpeechSynthesisUtterance) => {
          setTimeout(() => utter.onend?.(new SpeechSynthesisEvent('end', { utterance: utter })), 50);
        };
      }
    });

    const playBtn = horenSection.getByRole('button', { name: /Audioni ijro etish|To‘xtatish/i });

    // Replay 1
    await playBtn.click();
    await expect(horenSection).toContainText('1 / 2');
    // Stop or wait for completion
    await expect(horenSection.getByRole('button', { name: /Audioni ijro etish/i })).toBeEnabled({ timeout: 6000 });

    // Replay 2
    await horenSection.getByRole('button', { name: /Audioni ijro etish/i }).click();
    await expect(horenSection).toContainText('0 / 2');

    // After 2nd playback finishes, button MUST be disabled and replay-limit message shown
    const playBtnFinal = horenSection.getByRole('button', { name: /Audioni ijro etish/i });
    await expect(playBtnFinal).toBeDisabled({ timeout: 6000 });
    await expect(horenSection).toContainText(/tinglash limiti tugadi/i);
  });

  test('Step 5: Result page ("Taxminiy baho" disclaimer & clickable [t_start – t_end] evidence quotes)', async ({
    page,
  }) => {
    await page.goto('/results/demo-b1-sprechen');

    // 1. Mandatory "Taxminiy baho" disclaimer
    const disclaimer = page.getByRole('note', { name: /TAXMINIY BAHO/i });
    await expect(disclaimer).toBeVisible();
    await expect(disclaimer).toContainText(/taxminiy baho/i);

    // 2. 6-criterion rubric table present
    const rubricRows = page.locator('section[aria-labelledby="rubric-table-heading"] tbody tr');
    expect(await rubricRows.count()).toBeGreaterThanOrEqual(4);

    // 3. Clickable [t_start – t_end] evidence quotes
    const evidenceSection = page.locator('section[aria-labelledby="evidence-heading"]');
    await expect(evidenceSection).toBeVisible();

    const quoteButtons = evidenceSection.locator('button', { hasText: /▶ \[\d{2}:\d{2} – \d{2}:\d{2}\]/ });
    expect(await quoteButtons.count()).toBeGreaterThanOrEqual(2);

    // Click second evidence quote and verify the active playing segment badge updates
    const secondLabel = (await quoteButtons.nth(1).textContent())?.replace('▶ ', '').trim() ?? '';
    await quoteButtons.nth(1).click();
    await expect(evidenceSection.locator('.tag-dark')).toContainText(secondLabel);

    // 4. Side-by-side Original vs Corrected section
    await expect(page.locator('section[aria-labelledby="comparison-heading"]')).toBeVisible();
  });

  test('Step 6: Pricing page with Payme, Click, and Uzum Bank checkout', async ({ page }) => {
    await page.goto('/pricing');

    // Toggle billing cycle
    const cycleGroup = page.getByRole('group', { name: 'Billing cycle' });
    await cycleGroup.getByRole('button', { name: /Yillik/i }).click();
    await expect(cycleGroup.getByRole('button', { name: /Yillik/i })).toHaveAttribute('aria-pressed', 'true');

    // Verify all 3 Uzbekistan payment gateways are selectable
    const paymeBtn = page.getByRole('button', { name: 'PAYME' });
    const clickBtn = page.getByRole('button', { name: 'CLICK' });
    const uzumBtn = page.getByRole('button', { name: 'UZUM BANK' });

    await expect(paymeBtn).toBeVisible();
    await expect(clickBtn).toBeVisible();
    await expect(uzumBtn).toBeVisible();

    // Select Click and complete checkout
    await clickBtn.click();
    await expect(clickBtn).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /To‘lovga o‘tish/i }).click();

    const orderStatus = page.getByRole('status');
    await expect(orderStatus).toBeVisible();
    await expect(orderStatus).toContainText(/ORDER: SW-CLICK-\d+/);
  });
});
