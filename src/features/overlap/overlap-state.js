// Überlappungs-Finder: gemeinsame Follower.
import { defineStore } from '../../shared/store.js';

export const overlapState = defineStore('overlap', () => ({
    followers: []
}), { accountLists: ['followers'] });
