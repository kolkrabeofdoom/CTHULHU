import test from 'node:test';
import assert from 'node:assert/strict';
import { collect, parse, plan, restore } from '../src/features/backup/backup-core.js';

class MemoryStorage {
    constructor(init = {}, { failOn } = {}) { this.map = new Map(Object.entries(init)); this.failOn = failOn; }
    get length() { return this.map.size; }
    key(i) { return [...this.map.keys()][i] ?? null; }
    getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
    setItem(k, v) { if (k === this.failOn) throw new Error('QuotaExceededError'); this.map.set(k, String(v)); }
    removeItem(k) { this.map.delete(k); }
}

test('Sicherung enthält nur CTHULHU-Daten und keine Passwörter', () => {
    const storage = new MemoryStorage({
        'unblocker_whitelist_did:plc:a': '["did:plc:x"]',
        'cthulhu_action_history_did:plc:a': '[]',
        'unblocker_saved_profiles': JSON.stringify([{ handle: 'a', password: 'geheim-1234' }]),
        'fremde_app': 'nicht mitnehmen'
    });
    const backup = collect(storage, new Date('2026-12-09T08:00:00Z'));
    assert.equal(backup.createdAt, '2026-12-09T08:00:00.000Z');
    assert.deepEqual(Object.keys(backup.entries).sort(), ['cthulhu_action_history_did:plc:a', 'unblocker_saved_profiles', 'unblocker_whitelist_did:plc:a']);
    assert.doesNotMatch(JSON.stringify(backup), /geheim/);
});

test('Import prüft Format, filtert fremde Schlüssel und entfernt Passwörter', () => {
    assert.throws(() => parse('kein json'), /kein gültiges JSON/);
    assert.throws(() => parse('{"format":"anders"}'), /keine C.T.H.U.L.H.U.-Sicherung/);
    assert.throws(() => parse('{"format":"cthulhu-backup","version":99,"entries":{}}'), /neueren Version/);
    const { entries, skipped } = parse(JSON.stringify({
        format: 'cthulhu-backup', version: 1,
        entries: {
            'unblocker_whitelist_did:plc:a': '["did:plc:x"]',
            'unblocker_saved_profiles': JSON.stringify([{ handle: 'a', password: 'alt' }]),
            '__proto__': 'x', 'evil_key': 'x', 'cthulhu_zahl': 5
        }
    }));
    assert.deepEqual(Object.keys(entries).sort(), ['unblocker_saved_profiles', 'unblocker_whitelist_did:plc:a']);
    assert.deepEqual(skipped.sort(), ['cthulhu_zahl', 'evil_key']);
    assert.doesNotMatch(entries.unblocker_saved_profiles, /password/);
});

test('Plan zeigt neue, geänderte und gleiche Einträge', () => {
    const storage = new MemoryStorage({ cthulhu_a: '1', cthulhu_b: '2' });
    assert.deepEqual(plan(storage, { cthulhu_a: '1', cthulhu_b: '3', cthulhu_c: '4' }),
        { added: ['cthulhu_c'], overwritten: ['cthulhu_b'], unchanged: ['cthulhu_a'] });
});

test('fehlgeschlagene Übernahme stellt den alten Stand wieder her', () => {
    const storage = new MemoryStorage({ cthulhu_a: 'alt' }, { failOn: 'cthulhu_c' });
    assert.throws(() => restore(storage, { cthulhu_a: 'neu', cthulhu_b: 'neu', cthulhu_c: 'neu' }), /wiederhergestellt/);
    assert.equal(storage.getItem('cthulhu_a'), 'alt');
    assert.equal(storage.getItem('cthulhu_b'), null);
});

test('Sicherung umfasst localStorage und große Ablage, Übernahme verteilt die Einträge', async () => {
    const { collectAll, restoreAll } = await import('../src/features/backup/backup-core.js');
    const { createKvStore, memoryBackend } = await import('../src/shared/kv-store-core.js');
    const storage = new MemoryStorage({ 'unblocker_whitelist_did:plc:a': '["did:plc:x"]' });
    const backend = memoryBackend();
    const kv = createKvStore({ backend });
    await kv.set('cthulhu_action_history_did:plc:a', '[{"id":1}]');
    const backup = await collectAll(storage, kv);
    assert.deepEqual(Object.keys(backup.entries).sort(), ['cthulhu_action_history_did:plc:a', 'unblocker_whitelist_did:plc:a']);

    const target = new MemoryStorage();
    const targetKv = createKvStore({ backend: memoryBackend() });
    assert.equal(await restoreAll(target, targetKv, backup.entries), 2);
    assert.equal(target.getItem('cthulhu_action_history_did:plc:a'), null, 'große Einträge landen nicht im localStorage');
    assert.equal(await targetKv.get('cthulhu_action_history_did:plc:a'), '[{"id":1}]');
    assert.equal(target.getItem('unblocker_whitelist_did:plc:a'), '["did:plc:x"]');
});

test('scheitert der localStorage, wird auch die große Ablage zurückgesetzt', async () => {
    const { restoreAll } = await import('../src/features/backup/backup-core.js');
    const { createKvStore, memoryBackend } = await import('../src/shared/kv-store-core.js');
    const storage = new MemoryStorage({}, { failOn: 'unblocker_whitelist_did:plc:a' });
    const kv = createKvStore({ backend: memoryBackend() });
    await kv.set('cthulhu_action_history_did:plc:a', 'vorher');
    await assert.rejects(restoreAll(storage, kv, { 'cthulhu_action_history_did:plc:a': 'neu', 'unblocker_whitelist_did:plc:a': '[]' }), /abgebrochen/);
    assert.equal(await kv.get('cthulhu_action_history_did:plc:a'), 'vorher');
});
