import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionClient } from '../src/shared/session-core.js';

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

test('nach einer Wartezeit geht die Anfrage nicht mit den Tokens eines anderen Kontos raus', async () => {
    let current = { did: 'did:plc:a', serverUrl: 'https://pds.example', accessJwt: 'token-a', refreshJwt: 'ra' };
    const calls = [];
    let release;
    const rateGate = {
        beforeWrite: () => new Promise(resolve => { release = resolve; }),
        observe() {},
        afterLimited: async () => {}
    };
    const client = createSessionClient({
        fetchImpl: async (url, init) => { calls.push(new Headers(init.headers).get('Authorization')); return jsonResponse(200, {}); },
        getSession: () => current,
        onTokens: () => {},
        rateGate
    });
    const pending = client.request('https://pds.example/xrpc/com.atproto.repo.createRecord', { method: 'POST', body: '{}' });
    await new Promise(resolve => setImmediate(resolve));
    current = { did: 'did:plc:b', serverUrl: 'https://pds.example', accessJwt: 'token-b', refreshJwt: 'rb' };
    release();
    await assert.rejects(pending, error => error.name === 'AbortError');
    assert.deepEqual(calls, [], 'nichts gesendet');

    // Abgemeldet (keine Sitzung) zählt ebenso als Wechsel.
    current = { did: 'did:plc:a', serverUrl: 'https://pds.example', accessJwt: 'token-a', refreshJwt: 'ra' };
    const second = client.request('https://pds.example/xrpc/com.atproto.repo.createRecord', { method: 'POST', body: '{}' });
    await new Promise(resolve => setImmediate(resolve));
    current = null;
    release();
    await assert.rejects(second, error => error.name === 'AbortError');
    assert.deepEqual(calls, []);
});

test('Erneuerung schreibt keine Tokens in eine inzwischen andere Sitzung', async () => {
    let current = { did: 'did:plc:a', serverUrl: 'https://pds.example', accessJwt: 'alt', refreshJwt: 'ra' };
    let answer;
    const written = [];
    const refreshSignals = [];
    const client = createSessionClient({
        fetchImpl: (url, init) => {
            refreshSignals.push(init.signal);
            return new Promise(resolve => { answer = resolve; });
        },
        getSession: () => current,
        onTokens: tokens => written.push(tokens)
    });
    const first = client.refresh();
    assert.ok(refreshSignals[0] instanceof AbortSignal, 'Erneuerung hat eine Zeitgrenze');
    const answerA = answer;
    current = { did: 'did:plc:b', serverUrl: 'https://pds.example', accessJwt: 'b', refreshJwt: 'rb' };
    // Neue Sitzung: eigene Erneuerung statt der laufenden des alten Kontos.
    const second = client.refresh();
    assert.equal(refreshSignals.length, 2);
    answerA(jsonResponse(200, { accessJwt: 'neu-a', refreshJwt: 'ra2' }));
    await assert.rejects(first, error => error.name === 'AbortError');
    answer(jsonResponse(200, { accessJwt: 'neu-b', refreshJwt: 'rb2' }));
    await second;
    assert.deepEqual(written, [{ accessJwt: 'neu-b', refreshJwt: 'rb2' }]);
});

test('gescheiterte Erneuerung trägt den HTTP-Status', async () => {
    const rejected = setup(() => jsonResponse(400, { error: 'ExpiredToken' }));
    await assert.rejects(rejected.client.refresh(), error => error.status === 400);
    const unavailable = setup(() => jsonResponse(503, {}));
    await assert.rejects(unavailable.client.refresh(), error => error.status === 503);
    const offline = setup(() => { throw new TypeError('Failed to fetch'); });
    await assert.rejects(offline.client.refresh(), error => error.status === undefined);
});
