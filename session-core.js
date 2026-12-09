/*
 * Sitzungs-Client für XRPC-Anfragen.
 *
 * - hängt den Access-Token nur an Anfragen zum eigenen PDS (gleicher Origin)
 * - erneuert abgelaufene Tokens einmalig über com.atproto.server.refreshSession
 * - bündelt parallele Erneuerungen zu einer einzigen Anfrage
 *
 * Reine Logik ohne DOM, damit sie in Node getestet werden kann.
 */
(function (root) {
    'use strict';

    function originOf(url) {
        try { return new URL(url).origin; } catch (_) { return null; }
    }

    function createSessionClient({ fetchImpl, getSession, onTokens }) {
        let pendingRefresh = null;

        function belongsToSession(url) {
            const session = getSession();
            if (!session || !session.serverUrl) return false;
            const target = originOf(url);
            return target !== null && target === originOf(session.serverUrl);
        }

        function send(url, init) {
            const headers = new Headers(init.headers || {});
            const session = getSession();
            if (session && session.accessJwt && belongsToSession(url)) {
                headers.set('Authorization', 'Bearer ' + session.accessJwt);
            } else {
                headers.delete('Authorization');
            }
            return fetchImpl(url, { ...init, headers });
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
                return Promise.reject(new Error('Sitzung abgelaufen. Bitte neu anmelden.'));
            }
            pendingRefresh = (async () => {
                const response = await fetchImpl(session.serverUrl + '/xrpc/com.atproto.server.refreshSession', {
                    method: 'POST',
                    headers: { Authorization: 'Bearer ' + session.refreshJwt }
                });
                if (!response.ok) throw new Error('Sitzung abgelaufen. Bitte neu anmelden.');
                const data = await response.json();
                if (!data || !data.accessJwt) throw new Error('Sitzungserneuerung lieferte keinen Token.');
                onTokens({ accessJwt: data.accessJwt, refreshJwt: data.refreshJwt || session.refreshJwt });
            })();
            pendingRefresh.then(() => { pendingRefresh = null; }, () => { pendingRefresh = null; });
            return pendingRefresh;
        }

        async function request(url, init = {}) {
            const response = await send(url, init);
            if (!belongsToSession(url) || !(await isExpired(response))) return response;
            const session = getSession();
            if (!session || !session.refreshJwt) return response;
            await refresh();
            return send(url, init);
        }

        return { request, refresh, belongsToSession };
    }

    const api = { createSessionClient };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.SessionCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
