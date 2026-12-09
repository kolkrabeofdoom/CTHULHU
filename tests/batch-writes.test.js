import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BATCH, chunk, createWrite, deleteWrite, writeCost } from '../src/shared/batch-writes-core.js';

test('Schreibzugriffe haben das Format von applyWrites', () => {
    assert.deepEqual(createWrite('app.bsky.graph.block', { subject: 'did:plc:x' }, 'cth-1'),
        { $type: 'com.atproto.repo.applyWrites#create', collection: 'app.bsky.graph.block', rkey: 'cth-1', value: { subject: 'did:plc:x' } });
    assert.equal('rkey' in createWrite('app.bsky.graph.listitem', {}), false, 'ohne rkey vergibt der Server die Kennung');
    assert.deepEqual(deleteWrite('app.bsky.graph.follow', 'abc'),
        { $type: 'com.atproto.repo.applyWrites#delete', collection: 'app.bsky.graph.follow', rkey: 'abc' });
});

test('Kosten folgen dem Punktesystem: Erstellen 3, Löschen 1', () => {
    assert.equal(writeCost([createWrite('c', {}), createWrite('c', {}), deleteWrite('c', 'k')]), 7);
    assert.equal(writeCost([]), 0);
});

test('Bündel bleiben innerhalb der Grenze von applyWrites', () => {
    assert.ok(MAX_BATCH <= 200);
    assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
    assert.deepEqual(chunk([]), []);
    assert.deepEqual(chunk(Array(120).fill(0)).map(part => part.length), [50, 50, 20]);
});
