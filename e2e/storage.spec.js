// Große lokale Daten liegen in IndexedDB; alte Einträge ziehen beim Start um.
import { test, expect } from './fixtures.js';

const SCOPE = encodeURIComponent('https://bsky.social|did:plc:testuser123');
const JOB_KEY = 'cthulhu_safety_v1_job_' + SCOPE;

async function idbGet(page, key) {
    return page.evaluate(async k => {
        const { kv } = await import('/src/shared/kv-store.js');
        return kv.get(k);
    }, key);
}

test('ein Auftrag aus dem alten Speicher zieht um und wird wieder angeboten', async ({ page, openDemo }) => {
    const job = { version: 1, id: 'alt-1', owner: 'did:plc:testuser123', server: 'https://bsky.social', action: 'unblock', simulation: true,
        status: 'paused', createdAt: '2026-06-01T00:00:00.000Z', items: [{ did: 'did:plc:phantom2', handle: 'phantom-spammer.bsky.social', status: 'pending', key: 'cth-1', phase: 'initial' }] };
    await page.addInitScript(([key, value]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(key, value); sessionStorage.setItem('seeded', '1'); } }, [JOB_KEY, JSON.stringify(job)]);
    await openDemo();
    await expect(page.getByText('Unterbrochene Aktion gefunden', { exact: false })).toBeVisible();
    await expect.poll(() => page.evaluate(k => localStorage.getItem(k), JOB_KEY)).toBeNull();
    expect(JSON.parse(await idbGet(page, JOB_KEY)).id).toBe('alt-1');
});

test('neue Aufträge landen in IndexedDB statt im localStorage', async ({ page, openDemo }) => {
    await openDemo();
    await page.locator('#btn-select-phantoms').click();
    await page.locator('#btn-unblock-selected').click();
    const dialog = page.locator('dialog.safety-dialog[open]');
    await dialog.getByRole('button', { name: 'Ausführen' }).click();
    await expect.poll(async () => JSON.parse(await idbGet(page, JOB_KEY) || 'null')?.status, { timeout: 15_000 }).toBe('complete');
    expect(await page.evaluate(k => localStorage.getItem(k), JOB_KEY)).toBeNull();
});

test('Daten jenseits der localStorage-Grenze lassen sich speichern', async ({ page, openDemo }) => {
    await openDemo();
    const length = await page.evaluate(async () => {
        const { kv } = await import('/src/shared/kv-store.js');
        const big = 'x'.repeat(12 * 1024 * 1024); // mehr als doppelt so viel, wie der localStorage fasst
        await kv.set('cthulhu_list_monitor_v1_test', big);
        const back = await kv.get('cthulhu_list_monitor_v1_test');
        await kv.remove('cthulhu_list_monitor_v1_test');
        return back.length;
    });
    expect(length).toBe(12 * 1024 * 1024);
});
