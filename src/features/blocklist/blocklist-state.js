// Block-Entferner: Warteschlange, Zähler, Wiederherstellung.
import { defineStore } from '../../shared/store.js';

export const blocklistState = defineStore('blocklist', () => ({
    repoRkeys: new Set(),
    // false, solange der Repository-Abgleich fehlt, fehlschlug oder abgeschnitten wurde.
    repoComplete: true,
    isProcessing: false,
    isPaused: false,
    queue: [],
    runTotal: 0,
    stats: { total: 0, selected: 0, success: 0, error: 0 },
    activeWorker: null,
    currentAction: null,
    usersToRestore: [],
    restoreStats: { success: 0, error: 0, total: 0, successfullyBlocked: [] }
}));

// Phantom nur, wenn das Repository vollständig gelesen wurde und den Block nicht enthält.
export function isPhantomBlock(user) {
    return blocklistState.repoComplete && !blocklistState.repoRkeys.has(user.rkey);
}

// Zeitpunkt des Blocks: createdAt aus dem Repository, sonst der Indexzeitpunkt des Profils.
export function blockTime(user) {
    return user.blockedAt || user.indexedAt || '';
}
