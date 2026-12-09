// Start, Tabs, Sprache und Ansicht.
import { test, expect, openTab } from './fixtures.js';

const TABS = ['blocklist', 'blocker', 'followers', 'overlap', 'ghosts', 'interactions', 'lists', 'timeline', 'history'];

test('Demo-Modus startet ohne Fehler und zeigt die Blockliste', async ({ page, openDemo }) => {
    await openDemo();
    await expect(page.locator('#user-display-name')).toHaveText('Test User');
    await expect(page.locator('#tab-blocklist')).toBeVisible();
    await expect(page.locator('#stat-total')).not.toHaveText('0');
});

test('alle Arbeitsbereiche lassen sich öffnen', async ({ page, openDemo }) => {
    await openDemo();
    for (const id of TABS) {
        await openTab(page, id);
        await expect(page.locator(`#tab-btn-${id}`)).toHaveAttribute('aria-selected', 'true');
    }
});

test('Sprachwechsel übersetzt die Oberfläche und bleibt nach dem Neuladen', async ({ page, openDemo }) => {
    await openDemo();
    const language = page.getByRole('combobox', { name: 'Sprache' });
    await language.selectOption('en');
    await expect(page.locator('#tab-btn-blocker')).toContainText('Block');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Language' })).toHaveValue('en');

    await page.getByRole('combobox', { name: 'Language' }).selectOption('nds');
    await expect(page.locator('html')).toHaveAttribute('lang', 'nds');
    await expect(page.locator('#btn-logout')).not.toHaveText('Abmelden');
});

test('Ansicht & Barrierefreiheit wird gespeichert', async ({ page, openDemo }) => {
    await openDemo();
    await page.locator('#a11y-settings-panel summary').click();
    await page.getByLabel('Hoher Kontrast').check();
    await expect(page.locator('body')).toHaveClass(/a11y-contrast/);
    await page.getByLabel('Textgröße').selectOption('130');
    await page.reload();
    await expect(page.locator('body')).toHaveClass(/a11y-contrast/);
    await expect(page.locator('html')).toHaveAttribute('style', /font-size: 130%/);
});
