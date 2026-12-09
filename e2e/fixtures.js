// Gemeinsame Hilfen: Demo-Modus öffnen und Fehler im Browser einsammeln.
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
    // Jede Seite sammelt Konsolenfehler und unbehandelte Ausnahmen. Am Ende des
    // Tests muss die Liste leer sein, sonst schlägt der Test fehl.
    pageErrors: [async ({ page }, use) => {
        const errors = [];
        page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
        page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()} ${message.location().url}`); });
        await use(errors);
        expect(errors, 'Fehler im Browser').toEqual([]);
    }, { auto: true }],

    // Öffnet die App im Demo-Modus, optional in einer festen Sprache.
    openDemo: async ({ page }, use) => {
        await use(async ({ language } = {}) => {
            if (language) await page.addInitScript(lang => localStorage.setItem('cthulhu_language_v1', lang), language);
            page.on('dialog', dialog => dialog.accept());
            await page.goto('/?test');
            await expect(page.locator('#user-handle')).toContainText('testuser.bsky.social');
        });
    }
});

export { expect };

/** Wechselt über die Tab-Leiste in einen Arbeitsbereich. */
export async function openTab(page, id) {
    await page.locator(`#tab-btn-${id}`).click();
    await expect(page.locator(`#tab-${id}`)).toBeVisible();
}

/** Letzte Einträge im Aktivitätsprotokoll. */
export async function lastLogs(page, count = 5) {
    const entries = await page.locator('.log-entry').allTextContents();
    return entries.slice(-count).join('\n');
}
