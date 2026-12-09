import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvCell, isValidDid, parseCsv, parseListContent } from '../src/features/lists/list-backup-core.js';

test('parseCsv handles quotes, escaped quotes and newlines inside quotes', () => {
    const rows = parseCsv('a,"b ""x"", c","line1\nline2"\r\n\r\n"d";e\n');
    assert.deepEqual(rows, [['a', 'b "x", c', 'line1\nline2'], ['d', 'e']]);
});

test('CSV restore maps columns by header, not by content', () => {
    const csv = 'did,handle,displayName\n"did:plc:alice","alice.test","did:plc:victim"\n"did:plc:bob","bob.test","Hi\ndid:plc:x"\n';
    const entries = parseListContent(csv, 'csv');
    assert.deepEqual(entries.map(e => e.did), ['did:plc:alice', 'did:plc:bob']);
    assert.equal(entries[0].displayName, 'did:plc:victim');
    assert.equal(entries[1].handle, 'bob.test');
});

test('CSV restore honours reordered header columns', () => {
    const entries = parseListContent('handle;displayName;did\n@carol.test;Carol;did:web:carol.test\n', 'csv');
    assert.deepEqual(entries, [{ did: 'did:web:carol.test', handle: 'carol.test', displayName: 'Carol' }]);
});

test('headerless CSV uses column 0 only', () => {
    const entries = parseListContent('did:plc:one,did:plc:other\n@two.test,did:plc:ignored\n', 'csv');
    assert.deepEqual(entries.map(e => [e.did, e.handle]), [['did:plc:one', 'did:plc:one'], ['', 'two.test']]);
});

test('isValidDid accepts plc/web DIDs and rejects anything else', () => {
    assert.equal(isValidDid('did:plc:abc234xyz'), true);
    assert.equal(isValidDid('did:web:example.com'), true);
    assert.equal(isValidDid('did:plc:a b'), false);
    assert.equal(isValidDid('did:key:abc'), false);
    assert.equal(isValidDid('Hi did:plc:x'), false);
    assert.equal(isValidDid(''), false);
    assert.equal(isValidDid(undefined), false);
});

test('csvCell flattens line breaks and escapes quotes; export round-trips', () => {
    assert.equal(csvCell('Hi\r\ndid:plc:x "y"'), '"Hi did:plc:x ""y"""');
    const csv = 'did,handle,displayName\n' + [csvCell('did:plc:a'), csvCell('a.test'), csvCell('A\nB, "C"')].join(',') + '\n';
    assert.deepEqual(parseListContent(csv, 'csv'), [{ did: 'did:plc:a', handle: 'a.test', displayName: 'A B, "C"' }]);
});

test('JSON and text formats still parse', () => {
    assert.deepEqual(parseListContent('[{"did":"did:plc:a","handle":"a.test"}]', 'json'), [{ did: 'did:plc:a', handle: 'a.test', displayName: 'a.test' }]);
    assert.throws(() => parseListContent('{}', 'json'));
    assert.deepEqual(parseListContent('did:plc:a\n@b.test\n', 'txt').map(e => [e.did, e.handle]), [['did:plc:a', 'did:plc:a'], ['', 'b.test']]);
});
