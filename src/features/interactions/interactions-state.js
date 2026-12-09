// Interaktions-Auditor: eigene Beiträge und Antworten.
import { defineStore } from '../../shared/store.js';

export const interactionsState = defineStore('interactions', () => ({
    posts: [],
    replies: []
}), { accountLists: ['replies'] });
