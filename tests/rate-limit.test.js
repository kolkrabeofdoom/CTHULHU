import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRateGate, readLimit, RateLimitError } from '../src/shared/rate-limit-core.js';
import { createSessionClient } from '../src/shared/session-core.js';

const NOW = Date.parse('2026-12-09T12:00:00Z');
const PDS = 'https://pds.example';

// Virtuelle Uhr: sleep spult die Zeit vor, statt wirklich zu warten.
function clock() {
    let now = NOW;
    const sleeps = [];
    return {
        now: () => now,
        sleep: async (ms, signal) => {
            if (signal?.aborted) throw signal.reason;
            sleeps.push(ms);
            now += ms;
        },
        sleeps
    };
}

function response(status, headers = {}) {
    return new Response(status === 204 ? null : '{}', { status, headers });
}

function setup({ replies, gateOptions = {} }) {
    const time = clock();
    const waits = [];
    const gate = createRateGate({ now: time.now, sleep: time.sleep, onWait: info => waits.push(info), ...gateOptions });
    const calls = [];
    const fetchImpl = async (url, init) => { calls.push({ url, init }); return replies.shift()(); };
    const client = createSessionClient({ fetchImpl, getSession: () => ({ serverUrl: PDS, accessJwt: 'a' }), onTokens: () => {}, rateGate: gate });
    return { client, calls, time, waits, gate };
}

const write = { method: 'POST', body: '{}' };
const url = PDS + '/xrpc/com.atproto.repo.createRecord';

test('Header werden gelesen: Unix-Zeitpunkt, Restdauer und Retry-After', () => {
    const epoch = Math.floor(NOW / 1000) + 600;
    assert.deepEqual(readLimit(new Headers({ 'ratelimit-limit': '5000', 'ratelimit-remaining': '12', 'ratelimit-reset': String(epoch) }), NOW),
        { limit: 5000, remaining: 12, resetAt: epoch * 1000 });
    assert.equal(readLimit(new Headers({ 'ratelimit-reset': '90' }), NOW).resetAt, NOW + 90000);
    assert.equal(readLimit(new Headers({ 'retry-after': '30', 'ratelimit-reset': '90' }), NOW).resetAt, NOW + 30000);
    assert.equal(readLimit(new Headers({}), NOW), null);
});

test('HTTP 429 wird bis zur Freigabe abgewartet und dann wiederholt', async () => {
    const reset = String(Math.floor(NOW / 1000) + 300);
    const { client, calls, time, waits } = setup({ replies: [
        () => response(429, { 'ratelimit-remaining': '0', 'ratelimit-reset': reset }),
        () => response(200)
    ] });
    const result = await client.request(url, write);
    assert.equal(result.status, 200);
    assert.equal(calls.length, 2);
    assert.deepEqual(time.sleeps, [300000]);
    assert.equal(waits[0].reason, 'HTTP 429');
    assert.equal(waits.at(-1), null, 'Ende des Wartens wird gemeldet');
});

test('ohne Zeitangabe wird schrittweise länger gewartet und irgendwann aufgegeben', async () => {
    const { client, calls, time } = setup({ replies: Array.from({ length: 6 }, () => () => response(429)) });
    await assert.rejects(client.request(url, write), RateLimitError);
    assert.equal(calls.length, 6);
    assert.deepEqual(time.sleeps.map(ms => ms / 60000), [1, 2, 5, 10, 15]);
});

test('Tageslimit wird nicht stundenlang abgewartet, sondern pausiert mit Uhrzeit', async () => {
    const reset = String(Math.floor(NOW / 1000) + 8 * 3600);
    const { client, calls, time } = setup({ replies: [() => response(429, { 'ratelimit-reset': reset })] });
    await assert.rejects(client.request(url, write), error => error instanceof RateLimitError && /Freigabe erst um/.test(error.message) && error.resetAt === Number(reset) * 1000);
    assert.equal(calls.length, 1);
    assert.deepEqual(time.sleeps, []);
});

test('knappes Kontingent bremst den nächsten Schreibzugriff vorab', async () => {
    const reset = String(Math.floor(NOW / 1000) + 120);
    const { client, calls, time, waits } = setup({ replies: [
        () => response(200, { 'ratelimit-remaining': '3', 'ratelimit-reset': reset }),
        () => response(200, { 'ratelimit-remaining': '4997', 'ratelimit-reset': String(Math.floor(NOW / 1000) + 3720) })
    ] });
    await client.request(url, write);
    assert.deepEqual(time.sleeps, []);
    await client.request(url, write);
    assert.deepEqual(time.sleeps, [120000]);
    assert.equal(waits[0].reason, 'Kontingent fast aufgebraucht');
    assert.equal(calls.length, 2);
});

test('Lesezugriffe werden nicht vorab gebremst', async () => {
    const reset = String(Math.floor(NOW / 1000) + 120);
    const { client, time } = setup({ replies: [
        () => response(200, { 'ratelimit-remaining': '1', 'ratelimit-reset': reset }),
        () => response(200)
    ] });
    await client.request(url, write);
    await client.request(PDS + '/xrpc/app.bsky.actor.getProfile?actor=x');
    assert.deepEqual(time.sleeps, []);
});

test('Kontingente gelten je Server getrennt', async () => {
    const reset = String(Math.floor(NOW / 1000) + 120);
    const { client, time } = setup({ replies: [
        () => response(200, { 'ratelimit-remaining': '0', 'ratelimit-reset': reset }),
        () => response(200)
    ] });
    await client.request(url, write);
    await client.request('https://anderer.example/xrpc/x', write);
    assert.deepEqual(time.sleeps, []);
});

test('Warten lässt sich abbrechen, über das Signal der Anfrage oder cancelWait', async () => {
    const reset = String(Math.floor(NOW / 1000) + 300);
    let release;
    const gate = createRateGate({
        now: () => NOW,
        sleep: (ms, signal) => new Promise((resolve, reject) => { release = resolve; signal.addEventListener('abort', () => reject(signal.reason)); })
    });
    const blocked = { headers: new Headers({ 'ratelimit-reset': reset }) };
    const pending = gate.afterLimited(url, blocked, 0);
    assert.equal(gate.isWaiting(), true);
    assert.equal(gate.cancelWait(), true);
    await assert.rejects(pending, error => error instanceof RateLimitError && /abgebrochen/.test(error.message));
    assert.equal(gate.isWaiting(), false);

    const controller = new AbortController();
    const second = gate.afterLimited(url, blocked, 0, controller.signal);
    controller.abort(new Error('Stopp'));
    await assert.rejects(second, /Stopp/);
    assert.equal(typeof release, 'function');
});

test('timeoutMs gilt je Versuch und landet nicht im fetch-Aufruf', async () => {
    const { client, calls } = setup({ replies: [() => response(200)] });
    await client.request(url, { ...write, timeoutMs: 30000 });
    assert.equal('timeoutMs' in calls[0].init, false);
    assert.ok(calls[0].init.signal instanceof AbortSignal);
});
