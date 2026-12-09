const test = require('node:test');
const assert = require('node:assert/strict');
const { createSessionClient } = require('../session-core.js');

function jsonResponse(status, body) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function setup(handler, session = { serverUrl: 'https://pds.example', accessJwt: 'alt', refreshJwt: 'r1' }) {
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
        const auth = new Headers(init.headers || {}).get('Authorization');
        calls.push({ url, auth });
        return handler(url, auth, calls);
    };
    const client = createSessionClient({ fetchImpl, getSession: () => session, onTokens: t => Object.assign(session, t) });
    return { client, calls, session };
}

test('Token geht nur an den eigenen PDS', async () => {
    const { client, calls } = setup(() => jsonResponse(200, {}));
    await client.request('https://pds.example/xrpc/app.bsky.actor.getProfile?actor=x');
    await client.request('https://evil.example/liste.txt', { headers: { Authorization: 'Bearer geklaut' } });
    await client.request('https://pds.example.evil.example/xrpc/x');
    assert.equal(calls[0].auth, 'Bearer alt');
    assert.equal(calls[1].auth, null);
    assert.equal(calls[2].auth, null);
});

test('abgelaufener Token wird erneuert und die Anfrage wiederholt', async () => {
    const { client, calls, session } = setup((url, auth) => {
        if (url.endsWith('refreshSession')) return jsonResponse(200, { accessJwt: 'neu', refreshJwt: 'r2' });
        if (auth === 'Bearer alt') return jsonResponse(400, { error: 'ExpiredToken', message: 'Token has expired' });
        return jsonResponse(200, { ok: true });
    });
    const res = await client.request('https://pds.example/xrpc/app.bsky.graph.getBlocks');
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(session.accessJwt, 'neu');
    assert.equal(session.refreshJwt, 'r2');
    assert.equal(calls.find(c => c.url.endsWith('refreshSession')).auth, 'Bearer r1');
    assert.equal(calls.length, 3);
});

test('parallele Anfragen lösen nur eine Erneuerung aus', async () => {
    const { client, calls } = setup((url, auth) => {
        if (url.endsWith('refreshSession')) return jsonResponse(200, { accessJwt: 'neu', refreshJwt: 'r2' });
        if (auth === 'Bearer alt') return jsonResponse(401, { error: 'InvalidToken' });
        return jsonResponse(200, {});
    });
    await Promise.all([1, 2, 3].map(i => client.request('https://pds.example/xrpc/a?i=' + i)));
    assert.equal(calls.filter(c => c.url.endsWith('refreshSession')).length, 1);
});

test('andere 400-Fehler lösen keine Erneuerung aus', async () => {
    const { client, calls } = setup(() => jsonResponse(400, { error: 'InvalidRequest' }));
    const res = await client.request('https://pds.example/xrpc/a');
    assert.equal(res.status, 400);
    assert.equal(calls.length, 1);
});

test('gescheiterte Erneuerung meldet klar, dass neu angemeldet werden muss', async () => {
    const { client } = setup((url) => url.endsWith('refreshSession')
        ? jsonResponse(400, { error: 'ExpiredToken' })
        : jsonResponse(400, { error: 'ExpiredToken' }));
    await assert.rejects(client.request('https://pds.example/xrpc/a'), /neu anmelden/);
});
