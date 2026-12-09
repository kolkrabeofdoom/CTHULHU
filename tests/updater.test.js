import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUpdater, progressTracker } from '../src/features/updater/updater-core.js';

function setup({ update = null, fail = null, confirmed = true, installError = null } = {}) {
    const views = [], calls = [];
    const fakeUpdate = update && {
        version: update, body: 'Neu: alles',
        async downloadAndInstall(onEvent) {
            calls.push('install');
            onEvent({ event: 'Started', data: { contentLength: 200 } });
            onEvent({ event: 'Progress', data: { chunkLength: 50 } });
            if (installError) throw new Error(installError);
            onEvent({ event: 'Progress', data: { chunkLength: 150 } });
            onEvent({ event: 'Finished' });
        }
    };
    const updater = createUpdater({
        check: async () => { if (fail) throw new Error(fail); return fakeUpdate; },
        relaunch: async () => { calls.push('relaunch'); },
        show: view => views.push(view),
        confirmInstall: () => confirmed
    });
    return { updater, views, calls };
}

test('ohne Update bleibt der stille Check unsichtbar, auf Nachfrage wird „aktuell“ gemeldet', async () => {
    const { updater, views } = setup();
    assert.equal(await updater.check(), null);
    assert.deepEqual(views, []);
    await updater.check({ quiet: false });
    assert.deepEqual(views, [{ state: 'current' }]);
});

test('Netzfehler stören beim Start nicht, auf Nachfrage schon', async () => {
    const { updater, views } = setup({ fail: 'offline' });
    await updater.check();
    assert.deepEqual(views, []);
    await updater.check({ quiet: false });
    assert.deepEqual(views, [{ state: 'error', error: 'offline' }]);
});

test('Update wird angeboten, mit Fortschritt installiert und die App neu gestartet', async () => {
    const { updater, views, calls } = setup({ update: '3.1.0' });
    assert.equal(await updater.check(), '3.1.0');
    assert.deepEqual(views[0], { state: 'available', version: '3.1.0', notes: 'Neu: alles' });
    assert.equal(await updater.install(), true);
    assert.deepEqual(views.filter(v => v.state === 'downloading').map(v => v.percent), [0, 0, 25, 100, 100]);
    assert.equal(views.at(-1).state, 'restarting');
    assert.deepEqual(calls, ['install', 'relaunch']);
});

test('ohne Bestätigung wird nichts installiert', async () => {
    const { updater, calls } = setup({ update: '3.1.0', confirmed: false });
    await updater.check();
    assert.equal(await updater.install(), false);
    assert.deepEqual(calls, []);
});

test('scheitert die Installation, gibt es keinen Neustart, aber einen Hinweis', async () => {
    const { updater, views, calls } = setup({ update: '3.1.0', installError: 'Signatur ungültig' });
    await updater.check();
    assert.equal(await updater.install(), false);
    assert.deepEqual(views.at(-1), { state: 'failed', version: '3.1.0', error: 'Signatur ungültig' });
    assert.deepEqual(calls, ['install']);
});

test('Fortschritt ohne bekannte Größe bleibt unbestimmt', () => {
    const track = progressTracker();
    assert.equal(track({ event: 'Started', data: {} }), null);
    assert.equal(track({ event: 'Progress', data: { chunkLength: 10 } }), null);
    assert.equal(track({ event: 'Finished' }), 100);
});

test('Updates werden gegen einen hinterlegten Projektschlüssel geprüft und kommen nur aus den GitHub-Releases', async () => {
    const fs = await import('node:fs');
    const config = JSON.parse(fs.readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
    const updater = config.plugins.updater;
    assert.match(Buffer.from(updater.pubkey, 'base64').toString('utf8'), /^untrusted comment: minisign public key: [0-9A-F]{16}\n\S+\n?$/);
    assert.deepEqual(updater.endpoints, ['https://github.com/kolkrabeofdoom/CTHULHU/releases/latest/download/latest.json']);
});
