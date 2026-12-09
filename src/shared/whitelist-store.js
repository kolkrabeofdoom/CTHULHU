// Ablage der Whitelist im Browser-Speicher, je Konto (DID).
import { state } from './state.js';

const keyFor = did => 'unblocker_whitelist_' + did;

export function loadWhitelist(did) {
    try {
        return new Set(JSON.parse(localStorage.getItem(keyFor(did)) || '[]'));
    } catch (_) {
        return new Set();
    }
}

export function readStoredWhitelist(did) {
    const raw = localStorage.getItem(keyFor(did));
    return raw ? new Set(JSON.parse(raw)) : null;
}

export function saveWhitelist() {
    if (!state.session) return;
    localStorage.setItem(keyFor(state.session.did), JSON.stringify(Array.from(state.whitelist)));
}
