// Große lokale Daten in IndexedDB (siehe kv-store-core.js).
import { createKvStore, memoryBackend } from './kv-store-core.js';

const DB_NAME = 'cthulhu';
const STORE = 'kv';
const CHANNEL = 'cthulhu-kv';

// Geöffnete Verbindung. Scheitert das Öffnen oder wird die Verbindung geschlossen,
// wird sie vergessen, damit der nächste Zugriff neu öffnet.
let dbPromise = null;
function openDb() {
    if (dbPromise) return dbPromise;
    const opening = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => {
            const db = request.result;
            const forget = () => { if (dbPromise === opening) dbPromise = null; };
            // Vom Browser geschlossen (z. B. Speicher gelöscht).
            db.onclose = forget;
            // Ein anderer Tab will eine neue Version: Verbindung freigeben.
            db.onversionchange = () => { db.close(); forget(); };
            resolve(db);
        };
        request.onerror = () => reject(request.error || new Error('IndexedDB konnte nicht geöffnet werden.'));
        request.onblocked = () => reject(new Error('IndexedDB ist blockiert. Bitte andere Tabs der App schließen.'));
    });
    dbPromise = opening;
    opening.catch(() => { if (dbPromise === opening) dbPromise = null; });
    return opening;
}

// Eine Transaktion; `fill` legt die Anfragen an, das Ergebnis kommt nach dem Abschluss.
async function transaction(mode, fill) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        let tx;
        try {
            tx = db.transaction(STORE, mode);
        } catch (error) {
            // Verbindung wird gerade geschlossen: beim nächsten Zugriff neu öffnen.
            dbPromise = null;
            reject(error);
            return;
        }
        const store = tx.objectStore(STORE);
        let result;
        const collect = fill(store, value => { result = value; });
        // tx.error ist bei onerror noch null: den Fehler der auslösenden Anfrage nehmen.
        let failure = null;
        tx.oncomplete = () => resolve(result ?? collect);
        tx.onerror = event => {
            failure = event?.target?.error || tx.error || new Error('IndexedDB-Fehler');
            reject(failure);
        };
        tx.onabort = event => reject(failure || tx.error || event?.target?.error || new Error('IndexedDB-Transaktion abgebrochen'));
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
