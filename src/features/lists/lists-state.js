// Listen-Manager: Mitglieder der gewählten Liste und Massenaktionen.
import { defineStore } from '../../shared/store.js';

export const listsState = defineStore('lists', () => ({
    members: [],
    queue: [],
    runTotal: 0,
    isProcessing: false,
    isPaused: false,
    operationType: ''
}), { accountLists: ['members'] });
