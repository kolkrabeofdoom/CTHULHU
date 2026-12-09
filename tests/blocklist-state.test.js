import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocklistState, blockTime, isPhantomBlock } from '../src/features/blocklist/blocklist-state.js';

test('phantoms are only marked after a complete repository scan', () => {
    blocklistState.repoRkeys = new Set(['a']);
    blocklistState.repoComplete = false;
    assert.equal(isPhantomBlock({ rkey: 'b' }), false);
    blocklistState.repoComplete = true;
    assert.equal(isPhantomBlock({ rkey: 'b' }), true);
    assert.equal(isPhantomBlock({ rkey: 'a' }), false);
});
test('block time prefers the record createdAt over the profile index time', () => {
    assert.equal(blockTime({ indexedAt: '2026-01-01T00:00:00Z', blockedAt: '2025-06-01T00:00:00Z' }), '2025-06-01T00:00:00Z');
    assert.equal(blockTime({ indexedAt: '2026-01-01T00:00:00Z' }), '2026-01-01T00:00:00Z');
    assert.equal(blockTime({}), '');
});
