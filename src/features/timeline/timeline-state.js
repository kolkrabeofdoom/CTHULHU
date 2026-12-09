// Timeline-Filter: analysierte Konten.
import { defineStore } from '../../shared/store.js';

export const timelineState = defineStore('timeline', () => ({
    actors: []
}), { accountLists: ['actors'] });
