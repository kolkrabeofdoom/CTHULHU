/*
 * Sitzungs-Client für XRPC-Anfragen.
 *
 * - hängt den Access-Token nur an Anfragen zum eigenen PDS (gleicher Origin)
 * - erneuert abgelaufene Tokens einmalig über com.atproto.server.refreshSession
 * - bündelt parallele Erneuerungen zu einer einzigen Anfrage
 * - wartet bei Ratenlimits (HTTP 429) bis zur Freigabe und wiederholt (rateGate)
 * - timeoutMs gilt je Versuch, damit Wartezeiten nicht als Zeitüberschreitung enden
 * - rateCost: Punkte der Anfrage für die Vorab-Bremse (Bündel aus applyWrites)
 *
 * Reine Logik ohne DOM, damit sie in Node getestet werden kann.
 */

import { anySignal } from './rate-limit-core.js';
import { t } from './i18n.js';

function originOf(url) {
    try { return new URL(url).origin; } catch (_) { return null; }
}

export function createSessionClient({ fetchImpl, getSession, onTokens, rateGate = null }) {
    let pendingRefresh = null;

    function belongsToSession(url) {
        const session = getSession();
        if (!session || !session.serverUrl) return false;
        const target = originOf(url);
        return target !== null && target === originOf(session.serverUrl);
    }

    function send(url, { timeoutMs, rateCost, ...init }) {
        const headers = new Headers(init.headers || {});
        const session = getSession();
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

    function refresh() {
        if (pendingRefresh) return pendingRefresh;
        const session = getSession();
        if (!session || !session.refreshJwt) {
            return Promise.reject(new Error(t('session.sitzung_abgelaufen_bitte_neu_anmelden')));
        }
        pendingRefresh = (async () => {
            const response = await fetchImpl(session.serverUrl + '/xrpc/com.atproto.server.refreshSession', {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + session.refreshJwt }
            });
            if (!response.ok) throw new Error(t('session.sitzung_abgelaufen_bitte_neu_anmelden'));
            const data = await response.json();
            if (!data || !data.accessJwt) throw new Error(t('session.sitzungserneuerung_lieferte_keinen_token'));
            onTokens({ accessJwt: data.accessJwt, refreshJwt: data.refreshJwt || session.refreshJwt });
        })();
        pendingRefresh.then(() => { pendingRefresh = null; }, () => { pendingRefresh = null; });
        return pendingRefresh;
    }

    async function attempt(url, init) {
        const response = await send(url, init);
        if (!belongsToSession(url) || !(await isExpired(response))) return response;
        const session = getSession();
        if (!session || !session.refreshJwt) return response;
        await refresh();
        return send(url, init);
    }

    async function request(url, init = {}) {
        const isWrite = (init.method || 'GET').toUpperCase() !== 'GET';
        for (let tries = 0; ; tries++) {
            if (rateGate && isWrite) await rateGate.beforeWrite(url, init.signal, init.rateCost || 1);
            const response = await attempt(url, init);
            if (!rateGate) return response;
            rateGate.observe(url, response);
            if (response.status !== 429) return response;
            await rateGate.afterLimited(url, response, tries, init.signal);
        }
    }

    return { request, refresh, belongsToSession };
}


export const SessionCore = { createSessionClient };
