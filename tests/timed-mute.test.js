import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TimedMuteCore as Core } from '../src/features/timed-mute/timed-mute-core.js';
const now = Date.parse('2026-09-08T12:00:00Z');
const job = (overrides = {}) => ({ id: 'job-1', action: 'mute', expiresAt: '2026-09-09T12:00:00Z', status: 'paused', items: [{ did: 'did:plc:a', handle: 'a.test', status: 'pending' }], ...overrides });

test('temporary mute reserves pending timers without credentials', () => {
    const store = Core.prepare(null, { ...job(), accessJwt: 'SECRET' }, now);
    assert.equal(store.entries[0].status, 'pending');
    assert.equal(JSON.stringify(store).includes('SECRET'), false);
});

test('past and invalid expiration dates are rejected', () => {
    assert.throws(() => Core.prepare(null, job({ expiresAt: 'invalid' }), now));
    assert.throws(() => Core.prepare(null, job({ expiresAt: '2026-09-08T12:00:00Z' }), now));
});

test('only a newly applied mute arms the timer', () => {
    let store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'complete', items: [{ did: 'did:plc:a', handle: 'a.test', status: 'done' }] }));
    assert.equal(store.entries.length, 0);
    store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'complete', items: [{ did: 'did:plc:a', handle: 'a.test', status: 'done', changes: ['mute'] }] }));
    assert.equal(store.entries[0].status, 'armed');
});

test('paused uncertain mute keeps timer pending until reconciliation completes', () => {
    let store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'paused', items: [{ did: 'did:plc:a', status: 'error', changes: ['mute'] }] }));
    assert.equal(store.entries[0].status, 'pending');
});

test('completed permanent mute and unmute remove old schedules for affected accounts', () => {
    let store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'complete', items: [{ did: 'did:plc:a', status: 'done', changes: ['mute'] }] }));
    assert.equal(store.entries.length, 1);
    store = Core.sync(store, job({ id: 'permanent', expiresAt: undefined, status: 'complete', items: [{ did: 'did:plc:a', status: 'done' }] }));
    assert.equal(store.entries.length, 0);
    store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ action: 'unmute', expiresAt: undefined, status: 'complete', items: [{ did: 'did:plc:a', status: 'done' }] }));
    assert.equal(store.entries.length, 0);
});

test('due returns only armed expired timers in chronological order', () => {
    const store = { version: 1, entries: [
        { id: 'future', status: 'armed', expiresAt: '2026-09-10T12:00:00Z' },
        { id: 'pending', status: 'pending', expiresAt: '2026-09-01T12:00:00Z' },
        { id: 'due2', status: 'armed', expiresAt: '2026-09-08T11:00:00Z' },
        { id: 'due1', status: 'armed', expiresAt: '2026-09-08T10:00:00Z' }
    ] };
    assert.deepEqual(Core.due(store, now).map(entry => entry.id), ['due1', 'due2']);
});
