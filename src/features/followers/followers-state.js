// Follower-Abgleich: geladene Konten, Modus und Folge-Warteschlange.
import { defineStore } from '../../shared/store.js';

export const followersState = defineStore('followers', () => ({
    targetFollowers: [],
    targetCursor: '',
    targetDid: '',
    isFetching: false,
    queue: [],
    runTotal: 0,
    isProcessing: false,
    isPaused: false,
    mode: 'copy',
    currentAction: null
}), { accountLists: ['targetFollowers'] });
