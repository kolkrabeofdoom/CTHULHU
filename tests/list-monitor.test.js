import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ListMonitorCore as Core } from '../src/features/lists/list-monitor-core.js';
const list = { uri: 'at://did:plc:mod/app.bsky.graph.list/example', name: 'Example', subscriptionKinds: ['mute', 'mute'] };
const a = { did: 'did:plc:a', handle: 'a.test', displayName: 'A', accessJwt: 'SECRET' };
const b = { did: 'did:plc:b', handle: 'b.test', displayName: 'B' };
const c = { did: 'did:plc:c', handle: 'c.test', displayName: 'C' };

test('member snapshots validate, deduplicate and omit unrelated data', () => {
    const snapshot = Core.createSnapshot(list, [b, a, a, null, { did: 'invalid' }], '2026-01-01T00:00:00Z');
    assert.deepEqual(snapshot.members.map(member => member.did), [a.did, b.did]);
    assert.deepEqual(snapshot.subscriptionKinds, ['mute']);
    assert.equal(JSON.stringify(snapshot).includes('SECRET'), false);
});

test('first record creates a baseline without a change event', () => {
    const result = Core.record(null, list, [a, b], () => [], '2026-01-01T00:00:00Z');
    assert.equal(result.baselineCreated, true);
    assert.equal(result.event, null);
    assert.equal(result.store.lists[list.uri].history.length, 0);
});

test('subsequent record reports additions, removals and contact reasons', () => {
    const first = Core.record(null, list, [a, b], () => [], '2026-01-01T00:00:00Z').store;
    const second = Core.record(first, list, [b, c], did => did === a.did ? ['Whitelist'] : did === c.did ? ['Folgt dir'] : [], '2026-01-02T00:00:00Z');
    assert.equal(second.event.added, 1);
    assert.equal(second.event.removed, 1);
    assert.equal(second.event.contacts, 2);
    assert.deepEqual(second.event.changes.map(change => [change.type, change.did]), [['added', c.did], ['removed', a.did]]);
});

test('unchanged scans update the baseline without creating noise', () => {
    const first = Core.record(null, list, [a], () => [], '2026-01-01T00:00:00Z').store;
    const second = Core.record(first, list, [a], () => [], '2026-01-02T00:00:00Z');
    assert.equal(second.event.changes.length, 0);
    assert.equal(second.store.lists[list.uri].history.length, 0);
    assert.equal(second.store.lists[list.uri].snapshot.capturedAt, '2026-01-02T00:00:00Z');
});

test('history is bounded to twenty change events', () => {
    let store = Core.record(null, list, [a], () => [], '2026-01-01T00:00:00Z').store;
    for (let day = 2; day <= 30; day++) {
        const members = day % 2 ? [a] : [b];
        store = Core.record(store, list, members, () => [], `2026-01-${String(day).padStart(2, '0')}T00:00:00Z`).store;
    }
    assert.equal(store.lists[list.uri].history.length, 20);
});

test('comparison refuses a baseline from another list', () => {
    const previous = Core.createSnapshot(list, [a]);
    const current = Core.createSnapshot({ ...list, uri: list.uri + '-other' }, [a]);
    assert.throws(() => Core.compare(previous, current));
});
