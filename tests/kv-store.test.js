import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKvStore, isLargeKey, memoryBackend } from '../src/shared/kv-store-core.js';

// Minimaler localStorage-Ersatz mit der Web-Storage-Schnittstelle.
function fakeStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        get length() { return map.size; },
        key: i => [...map.keys()][i] ?? null,
        getItem: key => map.has(key) ? map.get(key) : null,
        setItem: (key, value) => { map.set(key, String(value)); },
        removeItem: key => { map.delete(key); },
        map
    };
}

const JOB = 'cthulhu_safety_v1_job_bsky%7Cdid%3Aplc%3Ame';
const HISTORY = 'cthulhu_action_history_did:plc:me';
const MONITOR = 'cthulhu_list_monitor_v1_x';

test('nur große Einträge gehören in die neue Ablage', async () => {
    for (const key of [JOB, HISTORY, MONITOR]) assert.equal(isLargeKey(key), true, key);
    for (const key of ['cthulhu_language_v1', 'cthulhu_safety_v1_rules_x', 'unblocker_saved_profiles', 'cthulhu_whitelist_x']) assert.equal(isLargeKey(key), false, key);
    const kv = createKvStore({ backend: memoryBackend() });
    await assert.rejects(kv.get('cthulhu_language_v1'), /gehört nicht/);
});

test('migrate zieht alte Einträge um und lässt kleine im localStorage', async () => {
    const legacy = fakeStorage({ [JOB]: '{"id":1}', [HISTORY]: '[]', cthulhu_language_v1: 'en' });
    const backend = memoryBackend();
    const kv = createKvStore({ backend, legacy });
    assert.equal(await kv.migrate(), 2);
    assert.equal(backend.map.get(JOB), '{"id":1}');
    assert.equal(legacy.getItem(JOB), null, 'alte Kopie ist weg und gibt Platz frei');
    assert.equal(legacy.getItem('cthulhu_language_v1'), 'en');
    assert.equal(await kv.migrate(), 0, 'ein zweiter Lauf ändert nichts');
});

test('bei doppeltem Eintrag gewinnt die neue Ablage', async () => {
    const legacy = fakeStorage({ [HISTORY]: '["alt"]' });
    const backend = memoryBackend();
    backend.map.set(HISTORY, '["neu"]');
    const kv = createKvStore({ backend, legacy });
    await kv.migrate();
    assert.equal(await kv.get(HISTORY), '["neu"]');
    assert.equal(legacy.getItem(HISTORY), null);
});

test('get holt einen alten Eintrag auch ohne vorherigen Umzug', async () => {
    const legacy = fakeStorage({ [MONITOR]: '{"lists":{}}' });
    const kv = createKvStore({ backend: memoryBackend(), legacy });
    assert.deepEqual(await kv.getJSON(MONITOR, null), { lists: {} });
    assert.equal(legacy.getItem(MONITOR), null);
    assert.equal(await kv.getJSON('cthulhu_action_history_other', 'leer'), 'leer');
});

test('scheitert das Schreiben, bleibt der alte Eintrag erhalten', async () => {
    const legacy = fakeStorage({ [JOB]: '{"id":1}' });
    const backend = memoryBackend();
    backend.set = async () => { throw new Error('Datenträger voll'); };
    const kv = createKvStore({ backend, legacy });
    await assert.rejects(kv.migrate(), /Datenträger voll/);
    assert.equal(legacy.getItem(JOB), '{"id":1}');
});

test('set, remove und setMany melden Änderungen und prüfen die Werte', async () => {
    const changed = [];
    const legacy = fakeStorage({ [JOB]: 'alt' });
    const kv = createKvStore({ backend: memoryBackend(), legacy, notify: key => changed.push(key) });
    await kv.setJSON(HISTORY, [{ id: 1 }]);
    assert.deepEqual(await kv.getJSON(HISTORY), [{ id: 1 }]);
    await kv.remove(JOB);
    assert.equal(legacy.getItem(JOB), null, 'remove löscht auch eine alte Kopie');
    await kv.setMany([[MONITOR, '{}'], [HISTORY, null]]);
    assert.deepEqual((await kv.entries()).map(([key]) => key), [MONITOR]);
    assert.deepEqual(changed, [HISTORY, JOB, MONITOR, HISTORY]);
    await assert.rejects(kv.set(HISTORY, { kein: 'Text' }), /Text/);
});

test('große Werte jenseits der localStorage-Grenze sind kein Problem', async () => {
    const kv = createKvStore({ backend: memoryBackend() });
    const big = 'x'.repeat(8 * 1024 * 1024);
    await kv.set(HISTORY, big);
    assert.equal((await kv.get(HISTORY)).length, big.length);
});

test('zeitgesteuerte Stummschaltungen liegen in der großen Ablage', () => {
    assert.equal(isLargeKey('cthulhu_timed_mutes_v1_bsky%7Cdid%3Aplc%3Ame'), true);
});

test('ein Schreibzugriff während des Umzugs wird nicht von der alten Kopie überschrieben', async () => {
    const legacy = fakeStorage({ [HISTORY]: '["alt"]' });
    const backend = memoryBackend();
    const kv = createKvStore({ backend, legacy });
    const migration = kv.migrate();
    const write = kv.set(HISTORY, '["neu"]');
    await Promise.all([migration, write]);
    assert.equal(backend.map.get(HISTORY), '["neu"]');
    assert.equal(await kv.get(HISTORY), '["neu"]');
    assert.equal(legacy.getItem(HISTORY), null);
});

test('get zieht keinen alten Wert über einen inzwischen geschriebenen', async () => {
    const legacy = fakeStorage({ [MONITOR]: '"alt"' });
    const backend = memoryBackend();
    const kv = createKvStore({ backend, legacy });
    const read = kv.get(MONITOR);
    const write = kv.set(MONITOR, '"neu"');
    const [value] = await Promise.all([read, write]);
    assert.equal(value, '"neu"');
    assert.equal(backend.map.get(MONITOR), '"neu"');
    assert.equal(legacy.getItem(MONITOR), null);
});

test('ein gescheiterter Umzug blockiert spätere Zugriffe nicht', async () => {
    const legacy = fakeStorage({ [JOB]: '{"id":1}' });
    const backend = memoryBackend();
    const set = backend.set;
    backend.set = async () => { throw new Error('Datenträger voll'); };
    const kv = createKvStore({ backend, legacy });
    await assert.rejects(kv.migrate(), /Datenträger voll/);
    backend.set = set;
    await kv.set(HISTORY, '[]');
    assert.equal(await kv.get(HISTORY), '[]');
});
