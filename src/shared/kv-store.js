// Große lokale Daten in IndexedDB (siehe kv-store-core.js).
import { createKvStore, memoryBackend } from './kv-store-core.js';

const DB_NAME = 'cthulhu';
const STORE = 'kv';
const CHANNEL = 'cthulhu-kv';

let dbPromise = null;
function openDb() {
    dbPromise ||= new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('IndexedDB ist blockiert. Bitte andere Tabs der App schließen.'));
    });
    return dbPromise;
}

// Eine Transaktion; `fill` legt die Anfragen an, das Ergebnis kommt nach dem Abschluss.
async function transaction(mode, fill) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        let result;
        const collect = fill(store, value => { result = value; });
        tx.oncomplete = () => resolve(result ?? collect);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB-Transaktion abgebrochen'));
    });
}

function idbBackend() {
    return {
        get: key => transaction('readonly', (store, done) => { const r = store.get(key); r.onsuccess = () => done(r.result); }),
        set: (key, value) => transaction('readwrite', store => { store.put(value, key); }),
        delete: key => transaction('readwrite', store => { store.delete(key); }),
        entries: () => transaction('readonly', (store, done) => {
            const keys = store.getAllKeys(), values = store.getAll();
            values.onsuccess = () => done(keys.result.map((key, i) => [key, values.result[i]]));
        }),
        // Eine Transaktion für alle Einträge: entweder alles oder nichts.
        setMany: pairs => transaction('readwrite', store => {
            for (const [key, value] of pairs) { if (value === null) store.delete(key); else store.put(value, key); }
        })
    };
}

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
const listeners = new Set();
channel?.addEventListener('message', event => { for (const listener of listeners) listener(event.data); });

const hasIndexedDb = typeof indexedDB !== 'undefined';

export const kv = createKvStore({
    backend: hasIndexedDb ? idbBackend() : memoryBackend(),
    legacy: typeof localStorage !== 'undefined' ? localStorage : null,
    notify: key => channel?.postMessage(key)
});

/** Meldet Änderungen aus anderen Tabs (wie das storage-Ereignis beim localStorage). */
export function onKvChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Beim Start einmal aufrufen: zieht alte große Einträge aus dem localStorage um. */
export const kvReady = hasIndexedDb
    ? kv.migrate().catch(error => { console.warn('Umzug lokaler Daten nach IndexedDB fehlgeschlagen:', error); return 0; })
    : Promise.resolve(0);
