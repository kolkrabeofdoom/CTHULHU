// XRPC-Zugriff: Sitzungs-Client, apiFetch und kleine Helfer.
import { SessionCore } from './session-core.js';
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
// Gemeinsamer Sitzungs-Client: Token nur an den eigenen PDS, automatische Erneuerung
const sessionClient = SessionCore.createSessionClient({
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