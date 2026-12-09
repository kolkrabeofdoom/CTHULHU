/*
 * Ratenlimit-Steuerung für XRPC-Anfragen.
 *
 * Bluesky-Server begrenzen Schreibzugriffe (z. B. 5.000 Punkte pro Stunde,
 * ein Block kostet 3). Statt bei HTTP 429 abzubrechen, wartet C.T.H.U.L.H.U.
 * bis zur Freigabe und wiederholt die Anfrage. Ein abgelehnter Aufruf (429)
 * wurde vom Server nicht ausgeführt, die Wiederholung ist also sicher.
 *
 * - liest die Header RateLimit-Limit/-Remaining/-Reset und Retry-After
 * - bremst Schreibzugriffe vorab, wenn das Kontingent fast aufgebraucht ist
 * - wartet nur bis zu einer Obergrenze automatisch (Stundenfenster); längere
 *   Sperren (Tageslimit) beenden die Anfrage mit einer verständlichen Meldung
 * - jede Wartezeit lässt sich abbrechen (Signal der Anfrage oder cancelWait)
 *
 * Reine Logik ohne DOM, damit sie in Node getestet werden kann.
 */

export class RateLimitError extends Error {
    constructor(message, resetAt = null) {
        super(message);
        this.name = 'RateLimitError';
        this.resetAt = resetAt;
    }
}

const MINUTE = 60 * 1000;

function toNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function originOf(url) {
    try { return new URL(url).origin; } catch (_) { return ''; }
}

// RateLimit-Reset ist bei atproto ein Unix-Zeitpunkt in Sekunden, nach dem
// IETF-Entwurf dagegen eine Restdauer in Sekunden. Beides wird erkannt.
function resetToMs(value, now) {
    const number = toNumber(value);
    if (number === null || number < 0) return null;
    return number > 1e9 ? number * 1000 : now + number * 1000;
}

function retryAfterToMs(value, now) {
    if (!value) return null;
    const seconds = toNumber(value);
    if (seconds !== null) return seconds >= 0 ? now + seconds * 1000 : null;
    const date = Date.parse(value);
    return Number.isFinite(date) ? date : null;
}

export function readLimit(headers, now = Date.now()) {
    if (!headers || typeof headers.get !== 'function') return null;
    const limit = toNumber(headers.get('ratelimit-limit'));
    const remaining = toNumber(headers.get('ratelimit-remaining'));
    const resetAt = resetToMs(headers.get('ratelimit-reset'), now);
    const retryAt = retryAfterToMs(headers.get('retry-after'), now);
    if (limit === null && remaining === null && resetAt === null && retryAt === null) return null;
    return { limit, remaining, resetAt: retryAt ?? resetAt };
}

function defaultSleep(ms, signal) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(signal.reason);
        const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
        function onAbort() { clearTimeout(timer); reject(signal.reason); }
        signal?.addEventListener('abort', onAbort, { once: true });
    });
}

// Wie AbortSignal.any, aber auch für ältere WebViews.
function anySignal(signals) {
    const controller = new AbortController();
    for (const signal of signals) {
        if (!signal) continue;
        if (signal.aborted) { controller.abort(signal.reason); break; }
        signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true });
    }
    return controller.signal;
}

export function formatClock(ms) {
    const date = new Date(ms);
    return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}

export function createRateGate({
    now = () => Date.now(),
    sleep = defaultSleep,
    onWait = () => {},
    maxWaitMs = 65 * MINUTE,
    reserve = 15,
    backoffMs = [1, 2, 5, 10, 15].map(m => m * MINUTE),
    maxRetries = 5
} = {}) {
    const servers = new Map();
    let waitController = null;

    function stateFor(url) {
        const key = originOf(url);
        if (!servers.has(key)) servers.set(key, { limit: null, remaining: null, resetAt: null });
        return servers.get(key);
    }

    function observe(url, response) {
        const info = readLimit(response?.headers, now());
        if (!info) return;
        const server = stateFor(url);
        if (info.limit !== null) server.limit = info.limit;
        if (info.remaining !== null) server.remaining = info.remaining;
        if (info.resetAt !== null) server.resetAt = info.resetAt;
    }

    async function wait(url, until, reason, signal) {
        const ms = Math.max(0, until - now());
        if (ms > maxWaitMs) {
            throw new RateLimitError(
                `Ratenlimit des Servers erreicht (${reason}). Freigabe erst um ${formatClock(until)} – die Aktion ist pausiert und kann danach fortgesetzt werden.`,
                until
            );
        }
        waitController = new AbortController();
        onWait({ server: originOf(url), until, ms, reason });
        try {
            await sleep(ms, anySignal([signal, waitController.signal]));
        } catch (error) {
            throw waitController.signal.aborted
                ? new RateLimitError('Warten auf das Ratenlimit abgebrochen. Die Aktion kann später fortgesetzt werden.', until)
                : error;
        } finally {
            waitController = null;
            onWait(null);
        }
    }

    // Vor Schreibzugriffen: knappes Kontingent abwarten statt in 429 zu laufen.
    // cost: Punkte dieser Anfrage (ein Bündel aus applyWrites kostet mehr als einer).
    async function beforeWrite(url, signal, cost = 1) {
        const server = stateFor(url);
        if (server.remaining === null || server.resetAt === null) return;
        if (server.resetAt <= now()) { server.remaining = null; return; }
        if (server.remaining >= cost + reserve) return;
        await wait(url, server.resetAt, 'Kontingent fast aufgebraucht', signal);
        server.remaining = null;
    }

    // Nach HTTP 429: bis zur Freigabe warten. Gibt zurück, ob wiederholt werden soll.
    async function afterLimited(url, response, attempt, signal) {
        if (attempt >= maxRetries) {
            throw new RateLimitError('Ratenlimit des Servers wiederholt erreicht. Die Aktion ist pausiert und kann später fortgesetzt werden.');
        }
        const info = readLimit(response.headers, now());
        const server = stateFor(url);
        server.remaining = 0;
        let until = info?.resetAt;
        if (!until || until <= now()) until = now() + backoffMs[Math.min(attempt, backoffMs.length - 1)];
        server.resetAt = until;
        await wait(url, until, 'HTTP 429', signal);
        server.remaining = null;
        return true;
    }

    function cancelWait() {
        if (!waitController) return false;
        waitController.abort();
        return true;
    }

    return { observe, beforeWrite, afterLimited, cancelWait, isWaiting: () => waitController !== null, snapshot: url => ({ ...stateFor(url) }) };
}

export { anySignal };
