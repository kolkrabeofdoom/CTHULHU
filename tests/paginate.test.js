import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectPages, paginate, withCursor } from '../src/shared/paginate-core.js';

// Simulierter Server: liefert die Seiten nacheinander, jede mit Cursor auf die nächste.
function server(pages) {
    const calls = [];
    const fetchPage = async cursor => {
        calls.push(cursor);
        const index = cursor ? Number(cursor.slice(1)) : 0;
        return { items: pages[index], cursor: index + 1 < pages.length ? `c${index + 1}` : undefined };
    };
    return { fetchPage, calls };
}

test('lädt alle Seiten, bis kein Cursor mehr kommt', async () => {
    const { fetchPage, calls } = server([[1, 2], [3], [4, 5]]);
    const result = await collectPages(fetchPage, 'items');
    assert.deepEqual(result.items, [1, 2, 3, 4, 5]);
    assert.equal(result.pages, 3);
    assert.equal(result.truncated, false);
    assert.deepEqual(calls, ['', 'c1', 'c2'], 'erste Seite ohne Cursor, dann der gelieferte');
});

test('maxPages begrenzt und meldet eine unvollständige Liste', async () => {
    const { fetchPage, calls } = server([[1], [2], [3]]);
    const result = await collectPages(fetchPage, 'items', { maxPages: 2 });
    assert.deepEqual(result.items, [1, 2]);
    assert.equal(result.truncated, true);
    assert.equal(result.cursor, 'c2');
    assert.equal(calls.length, 2);
});

test('maxPages genau am Ende gilt als vollständig', async () => {
    const { fetchPage } = server([[1], [2]]);
    const result = await collectPages(fetchPage, 'items', { maxPages: 2 });
    assert.equal(result.truncated, false);
});

test('ein wiederholter Cursor bricht mit Fehler ab statt endlos zu laden', async () => {
    let calls = 0;
    const loop = async () => { calls++; return { items: [calls], cursor: 'immer-derselbe' }; };
    await assert.rejects(collectPages(loop, 'items'), /wiederholt dieselbe Seite/);
    assert.equal(calls, 2);
    await assert.rejects(paginate(loop, { repeatedCursorError: () => new Error('eigene Meldung') }), /eigene Meldung/);
});

test('onPage sieht jede Seite und kann mit false anhalten', async () => {
    const { fetchPage } = server([[1], [2], [3]]);
    const seen = [];
    const result = await paginate(fetchPage, { onPage: (data, page) => { seen.push([page, data.items]); return page < 2; } });
    assert.deepEqual(seen, [[1, [1]], [2, [2]]]);
    assert.equal(result.truncated, true);
});

test('uniqueBy entfernt Einträge, die auf mehreren Seiten vorkommen', async () => {
    const { fetchPage } = server([[{ did: 'a' }, { did: 'b' }], [{ did: 'b' }, { did: 'c' }]]);
    const result = await collectPages(fetchPage, 'items', { uniqueBy: item => item.did });
    assert.deepEqual(result.items.map(i => i.did), ['a', 'b', 'c']);
});

test('first liefert die erste Antwort, fehlende Felder zählen als leer', async () => {
    const pages = [{ list: { name: 'L' }, items: [1], cursor: 'x' }, { cursor: '' }];
    let i = 0;
    const result = await collectPages(async () => pages[i++], 'items');
    assert.deepEqual(result.first.list, { name: 'L' });
    assert.deepEqual(result.items, [1]);
});

test('ein abgebrochenes Signal stoppt vor der nächsten Seite', async () => {
    const controller = new AbortController();
    const { fetchPage, calls } = server([[1], [2], [3]]);
    await assert.rejects(paginate(fetchPage, { signal: controller.signal, onPage: () => controller.abort() }), { name: 'AbortError' });
    assert.equal(calls.length, 1);
});

test('withCursor hängt den Cursor kodiert an', () => {
    assert.equal(withCursor('https://x/xrpc/m?limit=100', ''), 'https://x/xrpc/m?limit=100');
    assert.equal(withCursor('https://x/xrpc/m?limit=100', 'a/b c'), 'https://x/xrpc/m?limit=100&cursor=a%2Fb%20c');
});
