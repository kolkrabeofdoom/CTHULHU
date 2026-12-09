/*
 * Sitzungs-Client für XRPC-Anfragen.
 *
 * - hängt den Access-Token nur an Anfragen zum eigenen PDS (gleicher Origin)
 * - erneuert abgelaufene Tokens einmalig über com.atproto.server.refreshSession
 * - bündelt parallele Erneuerungen derselben Sitzung zu einer einzigen Anfrage
 * - wartet bei Ratenlimits (HTTP 429) bis zur Freigabe und wiederholt (rateGate)
 * - timeoutMs gilt je Versuch, damit Wartezeiten nicht als Zeitüberschreitung enden
 * - rateCost: Punkte der Anfrage für die Vorab-Bremse (Bündel aus applyWrites)
 * - jede Anfrage gehört dem Konto, mit dem sie begann: Ist nach einer Wartezeit
 *   ein anderes Konto (oder keins) angemeldet, wird sie verworfen statt mit
 *   fremden Tokens gesendet
 *
 * Reine Logik ohne DOM, damit sie in Node getestet werden kann.
 */

import { anySignal } from './rate-limit-core.js';
import { t } from './i18n.js';

const REFRESH_TIMEOUT_MS = 30000;

function originOf(url) {
    try { return new URL(url).origin; } catch (_) { return null; }
}

// Gleiches Konto auf demselben Server; die Tokens dürfen sich inzwischen erneuert haben.
function sameAccount(a, b) {
    if (!a || !b) return !a && !b;
    return a.did === b.did && a.serverUrl === b.serverUrl;
}

// Verhält sich wie ein Abbruch über AbortController (name „AbortError“).
export function accountChangedError() {
    const error = new Error(t('session.konto_gewechselt_anfrage_verworfen'));
    error.name = 'AbortError';
    return error;
}

// Fehler der Sitzungserneuerung; status fehlt bei Netzfehlern.
function refreshError(message, status = null) {
    const error = new Error(message);
    error.status = status;
    return error;
}

export function createSessionClient({ fetchImpl, getSession, onTokens, rateGate = null }) {
    let pendingRefresh = null;

    function belongsToSession(url) {
        const session = getSession();
        if (!session || !session.serverUrl) return false;
        const target = originOf(url);
        return target !== null && target === originOf(session.serverUrl);
    }

    // owner: Sitzung beim Start der Anfrage; vor jedem Senden erneut geprüft.
    function send(url, { timeoutMs, rateCost, ...init }, owner) {
        const session = getSession();
        if (!sameAccount(owner, session)) throw accountChangedError();
        const headers = new Headers(init.headers || {});
        if (session && session.accessJwt && belongsToSession(url)) {
            headers.set('Authorization', 'Bearer ' + session.accessJwt);
        } else {
            headers.delete('Authorization');
        }
        const signal = timeoutMs ? anySignal([init.signal, AbortSignal.timeout(timeoutMs)]) : init.signal;
        return fetchImpl(url, { ...init, headers, ...(signal ? { signal } : {}) });
    }

    async function isExpired(response) {
        if (response.status === 401) return true;
        if (response.status !== 400) return false;
        try {
            const body = await response.clone().json();
            return body && body.error === 'ExpiredToken';
        } catch (_) {
            return false;
        }
    }

    // Gleiche Sitzung mit demselben Refresh-Token wie beim Start der Erneuerung?
    function isSameRefresh(started, session) {
        return sameAccount(started, session) && session.refreshJwt === started.refreshJwt;
    }

    function refresh() {
        const session = getSession();
        if (!session || !session.refreshJwt) {
            return Promise.reject(refreshError(t('session.sitzung_abgelaufen_bitte_neu_anmelden')));
        }
        if (pendingRefresh && isSameRefresh(pendingRefresh.started, session)) return pendingRefresh.promise;
        const started = { did: session.did, serverUrl: session.serverUrl, refreshJwt: session.refreshJwt };
        const entry = { started };
        entry.promise = (async () => {
            const response = await fetchImpl(started.serverUrl + '/xrpc/com.atproto.server.refreshSession', {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + started.refreshJwt },
                signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS)
            });
            if (!response.ok) throw refreshError(t('session.sitzung_abgelaufen_bitte_neu_anmelden'), response.status);
            const data = await response.json();
            if (!data || !data.accessJwt) throw refreshError(t('session.sitzungserneuerung_lieferte_keinen_token'), response.status);
            // Inzwischen abgemeldet oder Konto gewechselt: Tokens nicht in die fremde Sitzung schreiben.
            if (!isSameRefresh(started, getSession())) throw accountChangedError();
            onTokens({ accessJwt: data.accessJwt, refreshJwt: data.refreshJwt || started.refreshJwt }, started);
        })();
        pendingRefresh = entry;
        const clear = () => { if (pendingRefresh === entry) pendingRefresh = null; };
        entry.promise.then(clear, clear);
        return entry.promise;
    }

    async function attempt(url, init, owner) {
        const response = await send(url, init, owner);
        if (!belongsToSession(url) || !(await isExpired(response))) return response;
        const session = getSession();
        if (!session || !session.refreshJwt) return response;
        await refresh();
        return send(url, init, owner);
    }

    async function request(url, init = {}) {
        const isWrite = (init.method || 'GET').toUpperCase() !== 'GET';
        const owner = getSession();
        for (let tries = 0; ; tries++) {
            if (rateGate && isWrite) await rateGate.beforeWrite(url, init.signal, init.rateCost || 1);
            const response = await attempt(url, init, owner);
            if (!rateGate) return response;
            rateGate.observe(url, response);
            if (response.status !== 429) return response;
            await rateGate.afterLimited(url, response, tries, init.signal);
        }
    }

    return { request, refresh, belongsToSession };
}


export const SessionCore = { createSessionClient };
