// XRPC-Zugriff: Sitzungs-Client, apiFetch und kleine Helfer.
import { SessionCore } from './session-core.js';
import { createRateGate, formatClock } from './rate-limit-core.js';
import { log } from './log.js';
import { chunk, createWrite, writeCost } from './batch-writes-core.js';
import { state } from './state.js';
import { persistRememberedSession } from './session-persistence.js';
import { t } from './i18n.js';

// Format error messages nicely
export function getErrorMessage(error) {
    if (error && error.message) {
        return error.message;
    }
    return String(error);
}
// Helper for making API calls with AbortController
// Ratenlimit: bei HTTP 429 bis zur Freigabe warten statt abzubrechen.
// Andere Teile der Oberfläche erfahren davon über das Ereignis „cthulhu:ratelimit“.
const rateGate = createRateGate({
    onWait(info) {
        if (info) {
            const minutes = Math.max(1, Math.round(info.ms / 60000));
            log(t('api.ratenlimit_von_erreicht_es_geht', { host: new URL(info.server).host, reason: info.reason, clock: formatClock(info.until), minutes }), 'warning');
        }
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('cthulhu:ratelimit', { detail: info }));
    }
});

export function isRateLimitWaiting() {
    return rateGate.isWaiting();
}
export function cancelRateLimitWait() {
    return rateGate.cancelWait();
}
// Bei Abmeldung: alle Wartezeiten abbrechen und gemerkte Kontingente vergessen.
export function resetRateLimits() {
    rateGate.cancelWait();
    rateGate.reset();
}

// Gemeinsamer Sitzungs-Client: Token nur an den eigenen PDS, automatische Erneuerung
const sessionClient = SessionCore.createSessionClient({
    rateGate,
    fetchImpl: (url, init) => fetch(url, init),
    getSession: () => state.session,
    onTokens: (tokens, forSession) => {
        // Nur in die Sitzung schreiben, für die erneuert wurde (nicht in ein inzwischen angemeldetes anderes Konto).
        if (!state.session || (forSession && (state.session.did !== forSession.did || state.session.refreshJwt !== forSession.refreshJwt))) return;
        Object.assign(state.session, tokens);
        // Refresh-Tokens sind einmalig gültig: den neuen sofort im Tresor ablegen.
        persistRememberedSession();
    }
});

export function refreshSessionTokens() {
    return sessionClient.refresh();
}
export function sessionFetch(url, init = {}) {
    return sessionClient.request(url, init);
}
export async function apiFetch(url, options = {}, customHeaders = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...customHeaders
    };
    
    const fetchOptions = {
        ...options,
        headers,
    };
    
    if (state.abortController) {
        fetchOptions.signal = state.abortController.signal;
    }

    const response = await sessionFetch(url, fetchOptions);
    
    if (!response.ok) {
        let errData;
        try {
            errData = await response.json();
        } catch (_) {
            throw new Error(t('api.http_fehler_status', { status: response.status }));
        }
        throw new Error(errData.message || errData.error || t('api.fehler', { status: response.status }));
    }
    
    // Some endpoints return empty body on success (like deleteRecord)
    if (response.status === 204 || response.headers.get('content-length') === '0') {
        return null;
    }
    
    try {
        return await response.json();
    } catch (_) {
        return null;
    }
}
// Parse record key (rkey) from AT-URI (at://did:plc:xxx/collection/rkey)
export function parseRkey(atUri) {
    if (!atUri) return null;
    const parts = atUri.split('/');
    return parts[parts.length - 1];
}
// Mehrere Konten in Bündeln über applyWrites zu einer Liste hinzufügen.
// continueOnError: ein fehlgeschlagenes Bündel melden und mit dem nächsten weitermachen.
// Rückgabe: Anzahl erfolgreich hinzugefügter Konten.
export async function addListItems(listUri, members, { continueOnError = false } = {}) {
    const writes = members.map(member => createWrite('app.bsky.graph.listitem', {
        $type: 'app.bsky.graph.listitem',
        subject: member.did,
        list: listUri,
        createdAt: new Date().toISOString()
    }));
    let added = 0;
    for (const part of chunk(writes)) {
        try {
            await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.applyWrites`, {
                method: 'POST',
                body: JSON.stringify({ repo: state.session.did, writes: part }),
                rateCost: writeCost(part)
            });
            added += part.length;
            log(t('api.listeneintraege_hinzugefuegt', { added, count: writes.length }), 'success');
        } catch (error) {
            if (!continueOnError) throw error;
            log(t('api.buendel_mit_konten_konnte_nicht', { count: part.length, error: getErrorMessage(error) }), 'error');
        }
    }
    return added;
}
