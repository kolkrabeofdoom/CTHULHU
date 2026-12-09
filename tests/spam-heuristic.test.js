import test from 'node:test';
import assert from 'node:assert/strict';
import { isSpamText } from '../src/features/interactions/spam-heuristic.js';

test('erkennt typische Spam-Kommentare', () => {
    assert.equal(isSpamText('Earn $5000 daily! DM me on WhatsApp'), true);
    assert.equal(isSpamText('Join my Telegram'), true);
    assert.equal(isSpamText('Call +1 555 123 4567 now'), true);
    assert.equal(isSpamText('crypto giveaway'), true);
});

test('keine Treffer in längeren Wörtern oder bei bloßem +1', () => {
    assert.equal(isSpamText('I want to learn more'), false);
    assert.equal(isSpamText('Great investigation, thanks'), false);
    assert.equal(isSpamText('+1, agreed'), false);
    assert.equal(isSpamText(''), false);
    assert.equal(isSpamText(undefined), false);
});
