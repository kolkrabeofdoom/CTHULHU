/*
 * Zustand je Arbeitsbereich.
 *
 * Jedes Modul legt seinen eigenen Zustand mit defineStore() an, statt in ein
 * gemeinsames Objekt zu schreiben. Die Ablage hier kennt alle Bereiche nur,
 * um zwei Dinge zentral zu erledigen:
 *
 * - resetStores(): beim Abmelden jeden Bereich auf den Anfangszustand setzen,
 *   damit nichts vom vorigen Konto stehen bleibt.
 * - accountLists(): alle angezeigten Kontolisten, deren Kartenstatus das
 *   Schutzcenter nach einer Massenaktion aktualisiert.
 *
 * Ohne DOM, damit die Logik in Node testbar bleibt.
 */

const stores = new Map();
const resetListeners = new Set();

/**
 * @template T
 * @param {string} name eindeutiger Name des Bereichs
 * @param {() => T} initial liefert einen frischen Anfangszustand
 * @param {{ accountLists?: string[] }} [options] Felder mit Kontolisten ({ did, status, selected })
 * @returns {T} das Zustandsobjekt; es bleibt dasselbe Objekt, auch nach resetStores()
 */
export function defineStore(name, initial, options = {}) {
    if (stores.has(name)) throw new Error(`Store "${name}" ist bereits definiert.`);
    const store = initial();
    stores.set(name, { store, initial, accountLists: options.accountLists || [] });
    return store;
}

/** Setzt alle Bereiche auf ihren Anfangszustand zurück (gleiche Objekte, neue Werte). */
export function resetStores() {
    for (const { store, initial } of stores.values()) {
        for (const key of Object.keys(store)) delete store[key];
        Object.assign(store, initial());
    }
    for (const listener of resetListeners) listener();
}

/** Wird nach jedem resetStores() aufgerufen, etwa um Ansichten neu zu zeichnen. */
export function onStoresReset(listener) {
    resetListeners.add(listener);
    return () => resetListeners.delete(listener);
}

/** Alle registrierten Kontolisten als Arrays. */
export function accountLists() {
    const lists = [];
    for (const { store, accountLists: fields } of stores.values()) {
        for (const field of fields) if (Array.isArray(store[field])) lists.push(store[field]);
    }
    return lists;
}

/** Nur für Tests: alle Bereiche vergessen. */
export function clearStoresForTests() {
    stores.clear();
    resetListeners.clear();
}
