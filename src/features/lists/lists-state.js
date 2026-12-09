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

// Mitglieder der primären Liste ohne die Konten, die ein Vergleich nur als
// 'added' eingeblendet hat (für Export, Klonen, Starter Packs, Vergleich).
export function realMembers() {
    return listsState.members.filter(m => m.diffStatus !== 'added');
}
