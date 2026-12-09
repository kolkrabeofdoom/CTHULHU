import { test } from 'node:test';
import assert from 'node:assert/strict';
import { A11yCore as Core } from '../src/features/a11y/a11y-core.js';

test('accessibility preferences use safe defaults and the system motion preference', () => {
    assert.deepEqual(Core.normalize(null, true), { ...Core.DEFAULTS, reduceMotion: true });
});

test('accessibility preferences accept only known values', () => {
    assert.deepEqual(Core.normalize({ calm: true, highContrast: 1, reduceMotion: false, compact: true, textScale: 999 }), {
        version: 1, calm: true, highContrast: false, reduceMotion: false, compact: true, textScale: 100
    });
    assert.equal(Core.normalize({ textScale: '115' }).textScale, 115);
});

test('tab keyboard navigation wraps and supports Home and End', () => {
    assert.equal(Core.nextTabIndex(4, 3, 'ArrowRight'), 0);
    assert.equal(Core.nextTabIndex(4, 0, 'ArrowLeft'), 3);
    assert.equal(Core.nextTabIndex(4, 2, 'Home'), 0);
    assert.equal(Core.nextTabIndex(4, 1, 'End'), 3);
    assert.equal(Core.nextTabIndex(0, 0, 'ArrowRight'), -1);
});
