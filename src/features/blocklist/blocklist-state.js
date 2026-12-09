// Block-Entferner: Warteschlange, Zähler, Wiederherstellung.
import { defineStore } from '../../shared/store.js';

export const blocklistState = defineStore('blocklist', () => ({
    repoRkeys: new Set(),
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
