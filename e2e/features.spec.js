// Die Arbeitsbereiche im Demo-Modus: laden, auswählen, Aktion über das Schutzcenter.
import { test, expect, openTab, lastLogs } from './fixtures.js';

test.describe('Block-Entferner', () => {
    test('Phantom-Blocks auswählen und über die Vorschau entblocken', async ({ page, openDemo }) => {
        await openDemo();
        const cards = page.locator('#block-list-grid .block-item');
        await expect(cards.first()).toBeVisible();

        await page.locator('#btn-select-phantoms').click();
        await expect.poll(() => lastLogs(page, 1)).toMatch(/Phantom-Blocks ausgewählt/);
        const selected = Number(await page.locator('#stat-selected').textContent());
        expect(selected).toBeGreaterThan(0);

        await page.locator('#btn-unblock-selected').click();
        const dialog = page.locator('dialog.safety-dialog[open]');
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('h2')).toContainText('Aktionsvorschau');
        await dialog.getByRole('button', { name: 'Ausführen' }).click();
        await expect(dialog).toBeHidden();

        await expect.poll(() => page.locator('#stat-success').textContent(), { timeout: 15_000 }).toBe(String(selected));
    });

    test('geschützte Konten werden nicht ausgewählt', async ({ page, openDemo }) => {
        await openDemo();
        const protectedCard = page.locator('#block-list-grid .block-item', { hasText: 'protected-user.bsky.social' });
        await expect(protectedCard).toContainText('Geschützt');
        await page.locator('#btn-select-phantoms').click();
        await expect(protectedCard.locator('input[type="checkbox"]')).not.toBeChecked();
    });

    test('Simulationsmodus lässt sich ein- und ausschalten', async ({ page, openDemo }) => {
        await openDemo();
        // Das Kontrollkästchen ist versteckt; geklickt wird der sichtbare Schieber.
        const toggle = page.locator('.dry-run-wrapper .switch-slider');
        await toggle.click();
        await expect(page.locator('#chk-dry-run')).toBeChecked();
        await expect.poll(() => lastLogs(page, 1)).toMatch(/Simulationsmodus.*aktiviert/);
        await toggle.click();
        await expect(page.locator('#chk-dry-run')).not.toBeChecked();
        await expect.poll(() => lastLogs(page, 1)).toMatch(/Simulationsmodus deaktiviert/);
    });
});

test('Blocker lädt Follower-Kandidaten mit Kennzeichen', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'blocker');
    await page.locator('#blocker-followers-identifier').fill('someone.bsky.social');
    await page.locator('#btn-blocker-followers-load').click();
    await expect(page.locator('#tab-blocker .follower-stats').first()).toBeVisible();
    await expect(page.locator('#tab-blocker .block-status-badge', { hasText: 'Bereits blockiert' }).first()).toBeVisible();
    await expect(page.locator('#stat-blocker-loaded')).not.toHaveText('0');
});

test('Follower-Abgleich lädt Follower eines Ziel-Accounts', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'followers');
    await page.locator('#target-identifier').fill('someone.bsky.social');
    await page.locator('#btn-load-target').click();
    await expect(page.locator('#stat-target-loaded')).not.toHaveText('0');
});

test('Überlappungs-Finder berechnet die Schnittmenge', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'overlap');
    await page.locator('#overlap-target-1').fill('a.bsky.social');
    await page.locator('#overlap-target-2').fill('b.bsky.social');
    await page.locator('#btn-load-overlap').click();
    await expect(page.locator('#tab-overlap .block-status-badge', { hasText: 'Folgt @a & @b' }).first()).toBeVisible();
    await expect(page.locator('#stat-overlap-loaded')).not.toHaveText('0');
});

test('Geister-Auditor findet verdächtige Konten', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'ghosts');
    await page.locator('#btn-analyze-ghosts').click();
    await expect.poll(() => page.locator('#stat-ghosts-bots').textContent(), { timeout: 15_000 }).not.toBe('0');
});

test('Interaktions-Auditor lädt Antworten auf einen Beitrag', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'interactions');
    const posts = page.locator('#select-user-posts');
    await expect(posts.locator('option')).not.toHaveCount(1);
    await posts.selectOption({ index: 1 });
    await page.locator('#btn-load-replies').click();
    await expect(page.locator('#tab-interactions .block-status-badge', { hasText: 'Spam-Verdacht' })).toBeVisible();
});

test('Timeline-Filter analysiert den Feed', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'timeline');
    await page.locator('#btn-analyze-feed').click();
    await expect(page.locator('#tab-timeline .tl-post-count').first()).toBeVisible();
    await expect.poll(() => lastLogs(page, 1)).toMatch(/Timeline-Analyse abgeschlossen/);
});

test('Listen-Manager zeigt die eigenen Listen', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'lists');
    const select = page.locator('#select-user-lists-primary');
    await expect(select.locator('option', { hasText: 'Meine Kontakte' })).toHaveCount(1);
    await select.selectOption({ label: '👥 Meine Kontakte' });
    await page.locator('#btn-load-list-members').click();
    await expect(page.locator('#list-members-title')).toContainText('Meine Kontakte');
    await expect(page.locator('#stat-lists-members-count')).not.toHaveText('0');
});

test('Whitelist zeigt geschützte Konten und hebt den Schutz auf', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'history');
    const items = page.locator('#whitelist-items-list .btn-remove-whitelist');
    await expect(items.first()).toHaveText('Schutz aufheben');
    const before = await items.count();
    await items.first().click();
    await expect(items).toHaveCount(before - 1);
    await expect.poll(() => lastLogs(page, 1)).toMatch(/von Whitelist entfernt/);
});

test('Abmelden leert die Daten aller Arbeitsbereiche', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'blocker');
    await page.locator('#blocker-followers-identifier').fill('someone.bsky.social');
    await page.locator('#btn-blocker-followers-load').click();
    await expect(page.locator('#stat-blocker-loaded')).not.toHaveText('0');
    await openTab(page, 'timeline');
    await page.locator('#btn-analyze-feed').click();
    await expect(page.locator('#tab-timeline .tl-post-count').first()).toBeVisible();

    await page.locator('#btn-logout').click();
    await expect(page.locator('#login-section')).toBeVisible();

    // Zustand und Ansichten der Bereiche sind leer, nichts bleibt für das nächste Konto stehen.
    const leftovers = await page.evaluate(async () => {
        const { blockerState } = await import('/src/features/blocker/blocker-state.js');
        const { timelineState } = await import('/src/features/timeline/timeline-state.js');
        return { candidates: blockerState.candidates.length, actors: timelineState.actors.length };
    });
    expect(leftovers).toEqual({ candidates: 0, actors: 0 });
    await expect(page.locator('#stat-blocker-loaded')).toHaveText('0');
    await expect(page.locator('#tab-timeline .tl-post-count')).toHaveCount(0);
});

test('Listen-Manager importiert eine CSV-Sicherung als neue Liste', async ({ page, openDemo }) => {
    await openDemo();
    await openTab(page, 'lists');
    const csv = 'did,handle,displayName\n"did:plc:import1","import-one.bsky.social","did:plc:falsch"\n"did:plc:import2","import-two.bsky.social","Zwei"\n';
    await page.locator('#input-lists-import-file').setInputFiles({ name: 'meine-liste.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await expect(page.locator('#list-import-modal')).toBeVisible();
    await page.locator('#btn-modal-confirm').click();
    await expect.poll(() => lastLogs(page, 10)).toMatch(/Erstelle neue Liste "meine liste" mit 2 Mitgliedern/);
    expect(await lastLogs(page, 10)).not.toMatch(/Fehler beim (Listen-Backup-)?Import/);
});
