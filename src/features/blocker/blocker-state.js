// Blocker: Kandidaten, Quelle und Block-Warteschlange.
import { defineStore } from '../../shared/store.js';

export const blockerState = defineStore('blocker', () => ({
    candidates: [],
    cursor: '',
    isFetching: false,
    source: '',
    sourceTargetDid: '',
    sourceTarget: '',
    queue: [],
    runTotal: 0,
    isProcessing: false,
    isPaused: false
}), { accountLists: ['candidates'] });
