// Geister-Auditor: geprüfte Follower.
import { defineStore } from '../../shared/store.js';

export const ghostsState = defineStore('ghosts', () => ({
    followers: [],
    auditPartial: false
}), { accountLists: ['followers'] });
