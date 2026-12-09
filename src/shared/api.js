// XRPC-Zugriff: Sitzungs-Client, apiFetch und kleine Helfer.
import { SessionCore } from './session-core.js';
import { createRateGate, formatClock } from './rate-limit-core.js';
import { log } from './log.js';
import { chunk, createWrite, writeCost } from './batch-writes-core.js';
import { state } from './state.js';
import { persistRememberedSession } from './session-persistence.js';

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
            log(`Ratenlimit von ${new URL(info.server).host} erreicht (${info.reason}). Es geht automatisch um ${formatClock(info.until)} weiter (in ca. ${minutes} Min.).`, 'warning');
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

// Gemeinsamer Sitzungs-Client: Token nur an den eigenen PDS, automatische Erneuerung
const sessionClient = SessionCore.createSessionClient({
    rateGate,
    fetchImpl: (url, init) => fetch(url, init),
    getSession: () => state.session,
    onTokens: (tokens) => {
        if (!state.session) return;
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
            throw new Error(`HTTP-Fehler! Status: ${response.status}`);
        }
        throw new Error(errData.message || errData.error || `Fehler ${response.status}`);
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
            log(`Listeneinträge hinzugefügt: ${added}/${writes.length}`, 'success');
        } catch (error) {
            if (!continueOnError) throw error;
            log(`Bündel mit ${part.length} Konten konnte nicht hinzugefügt werden: ${getErrorMessage(error)}`, 'error');
        }
    }
    return added;
}
