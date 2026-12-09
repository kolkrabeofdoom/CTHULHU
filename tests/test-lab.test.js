import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TestLabCore as Core } from '../src/features/test-lab/test-lab-core.js';

test('unknown or malformed scenarios become idle', () => {
    assert.deepEqual(Core.normalize(null), Core.idle());
    assert.deepEqual(Core.normalize({ version: 1, kind: 'summon_kraken' }), Core.idle());
});

test('single-step failures are consumed after one trigger', () => {
    const result = Core.advance(Core.arm('rate_limit'));
    assert.match(result.error, /429/);
    assert.deepEqual(result.next, Core.idle());
    assert.equal(Core.advance(result.next).error, '');
});

test('partial failure permits one item and then triggers once', () => {
    const first = Core.advance(Core.arm('disconnect_after_one'));
    assert.equal(first.error, '');
    assert.equal(first.next.remaining, 0);
    const second = Core.advance(first.next);
    assert.match(second.error, /Verbindungsabbruch/);
    assert.deepEqual(Core.advance(second.next).next, Core.idle());
});
