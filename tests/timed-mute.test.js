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

const done = (did, changes) => ({ did, handle: did, status: 'done', ...(changes ? { changes } : {}) });
test('re-muting for longer: the newest timed job wins and drops the older schedule', () => {
    let store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'complete', items: [done('did:plc:a', ['mute'])] }));
    const longer = job({ id: 'job-2', expiresAt: '2026-09-20T12:00:00Z' });
    store = Core.prepare(store, longer, now);
    // Schon stummgeschaltet: der neue Auftrag schaltet nicht erneut stumm, sein Ablauf gilt trotzdem.
    store = Core.sync(store, { ...longer, status: 'complete', items: [done('did:plc:a')] });
    assert.deepEqual(store.entries.map(entry => [entry.jobId, entry.status, entry.expiresAt]), [['job-2', 'armed', '2026-09-20T12:00:00.000Z']]);
});
test('a timed job over a mute from elsewhere does not schedule an unmute', () => {
    let store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'complete', items: [done('did:plc:a')] }));
    assert.equal(store.entries.length, 0);
});
test('permanent convert removes existing schedules for its accounts', () => {
    let store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'complete', items: [done('did:plc:a', ['mute'])] }));
    store = Core.sync(store, job({ id: 'convert', action: 'convert', expiresAt: undefined, status: 'running', items: [done('did:plc:a', ['unblock'])] }));
    assert.equal(store.entries.length, 0);
});
test('cancel after a sent mute arms the timer instead of making the mute permanent', () => {
    let store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'cancelled', items: [{ did: 'did:plc:a', status: 'error', changes: ['mute'] }] }));
    assert.equal(store.entries[0].status, 'armed');
    store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'cancelled', items: [{ did: 'did:plc:a', status: 'error' }] }));
    assert.equal(store.entries.length, 0);
});
test('armed timers stay armed on later syncs', () => {
    let store = Core.prepare(null, job(), now);
    store = Core.sync(store, job({ status: 'running', items: [done('did:plc:a', ['mute'])] }));
    store = Core.sync(store, job({ status: 'complete', items: [done('did:plc:a', ['mute'])] }));
    assert.equal(store.entries[0].status, 'armed');
});
test('failed unmutes back off from 1 minute doubling to 1 hour, then fail permanently', () => {
    const armed = { version: 1, entries: [{ id: 'x', did: 'did:plc:a', status: 'armed', expiresAt: '2026-09-08T11:00:00Z' }] };
    let store = Core.fail(armed, 'x', 'HTTP 500', now);
    assert.equal(store.entries[0].retryAt, new Date(now + 60000).toISOString());
    assert.deepEqual(Core.due(store, now), [], 'no immediate retry');
    assert.equal(Core.nextRun(store), now + 60000);
    assert.equal(Core.due(store, now, { manual: true }).length, 1, 'manual check ignores the wait');
    store = Core.fail(store, 'x', 'HTTP 500', now);
    assert.equal(store.entries[0].retryAt, new Date(now + 120000).toISOString());
    for (let i = 2; i < 7; i++) store = Core.fail(store, 'x', 'HTTP 500', now);
    assert.equal(store.entries[0].retryAt, new Date(now + 3600000).toISOString());
    for (let i = 7; i < Core.MAX_ATTEMPTS; i++) store = Core.fail(store, 'x', 'HTTP 500', now);
    assert.equal(store.entries[0].status, 'failed');
    assert.equal(store.entries[0].attempts, Core.MAX_ATTEMPTS);
    assert.deepEqual(Core.due(store, now + 86400000), []);
    assert.equal(Core.nextRun(store), null);
    assert.equal(Core.due(store, now, { manual: true }).length, 1);
    assert.equal(Core.remove(store, 'x').entries.length, 0);
});
test('nextRun uses the earliest expiry of armed timers', () => {
    const store = { version: 1, entries: [
        { id: 'a', status: 'armed', expiresAt: '2026-09-10T12:00:00Z' },
        { id: 'b', status: 'pending', expiresAt: '2026-09-09T12:00:00Z' },
        { id: 'c', status: 'armed', expiresAt: '2026-09-09T13:00:00Z' }
    ] };
    assert.equal(Core.nextRun(store), Date.parse('2026-09-09T13:00:00Z'));
});
