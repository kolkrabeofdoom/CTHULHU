import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GhostAnalysis } from '../src/features/ghosts/ghost-analysis.js';
const { analyze, validate, defaults } = GhostAnalysis;
const profile = { avatar: '' };
const complete = { postsCount: 20, followsCount: 100, followersCount: 50, description: 'Bio' };
test('unknown profile counts are never treated as zero', () => {
    const result = analyze(profile, {});
    assert.equal(result.flagged, false); assert(result.notes.some(n => n.includes('unvollständig')));
    assert.equal(result.incomplete, true);
});
test('incomplete flag is language-independent and covers unknown activity time', () => {
    const now = Date.parse('2026-09-08T12:00:00Z');
    assert.equal(analyze(profile, complete, defaults, false, false, now).incomplete, false);
    assert.equal(analyze(profile, { ...complete, lastPostDate: 'invalid' }, defaults, true, false, now).incomplete, true);
    assert.equal(analyze(profile, { ...complete, lastPostDate: new Date(now - 86400000).toISOString() }, defaults, true, false, now).incomplete, false);
});
test('zero posts alone do not imply inactivity or automation', () => {
    const result = analyze(profile, { ...complete, postsCount: 0 }, defaults, true);
    assert.equal(result.flagged, false); assert(result.notes.some(n => n.includes('kein Nachweis')));
});
test('sparse profile criterion explains its inputs and can be disabled', () => {
    const data = { ...complete, postsCount: 0, description: '' };
    assert.equal(analyze(profile, data).findings[0].code, 'sparse');
    assert.equal(analyze(profile, data, { ...defaults, sparseProfile: false }).flagged, false);
});
test('ratio requires both thresholds, with explicit zero denominator handling', () => {
    assert.equal(analyze(profile, { ...complete, followsCount: 500, followersCount: 0 }).flagged, false);
    const data = { ...complete, followsCount: 501, followersCount: 0 };
    assert(analyze(profile, data).findings[0].text.includes('Nenner mindestens 1'));
    assert.equal(analyze(profile, data, { ...defaults, minRatio: 502 }).flagged, false);
});
test('reviewed status suppresses flagging without hiding evidence', () => {
    const result = analyze(profile, { ...complete, followsCount: 2000, followersCount: 10 }, defaults, false, true);
    assert.equal(result.flagged, false); assert.equal(result.findings.length, 1); assert.equal(result.reviewed, true);
});
test('activity uses a strict boundary and does not infer inactivity from failed or future dates', () => {
    const now = Date.parse('2026-09-08T12:00:00Z');
    for (const lastPostDate of [null, 'invalid', new Date(now + 1).toISOString(), new Date(now - 90 * 86400000).toISOString()]) {
        assert.equal(analyze(profile, { ...complete, lastPostDate }, defaults, true, false, now).flagged, false);
    }
    const old = { ...complete, lastPostDate: new Date(now - 91 * 86400000).toISOString() };
    assert.equal(analyze(profile, old, defaults, true, false, now).findings[0].code, 'activity');
    assert.equal(analyze(profile, old, defaults, false, false, now).flagged, false);
});
test('invalid and unbounded thresholds are rejected', () => {
    for (const minRatio of [NaN, Infinity, 0, -1, 10001]) assert.throws(() => validate({ ...defaults, minRatio }));
});
