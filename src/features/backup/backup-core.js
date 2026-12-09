// Sicherung und Übernahme der lokalen Daten (Whitelist, Verlauf, Bewertungen,
// Warteschlangen, Listen-Snapshots, Ablaufzeiten, Ansicht, gespeicherte Profile).
// Reine Logik ohne DOM; `storage` ist ein Objekt mit der Web-Storage-Schnittstelle.
// Große Einträge (Aufträge, Verlauf, Listenmonitor) liegen in einer eigenen Ablage
// (`kv`, IndexedDB); collectAll und restoreAll fassen beide Speicher zusammen.
import { isLargeKey } from '../../shared/kv-store-core.js';
import { t } from '../../shared/i18n.js';

export const BACKUP_FORMAT = 'cthulhu-backup';
export const BACKUP_VERSION = 1;
const PREFIXES = ['unblocker_', 'cthulhu_'];
// Mit der großen Ablage können Sicherungen deutlich größer werden als der localStorage.
const MAX_BYTES = 200 * 1024 * 1024;

export function isBackupKey(key) {
    return typeof key === 'string' && PREFIXES.some(prefix => key.startsWith(prefix));
}

// Gespeicherte Profile dürfen nie ein Passwort enthalten, auch nicht aus alten Sicherungen.
function sanitize(key, value) {
    if (key !== 'unblocker_saved_profiles') return value;
    try {
        const profiles = JSON.parse(value);
        if (!Array.isArray(profiles)) return '[]';
        return JSON.stringify(profiles.map(profile => {
            if (!profile || typeof profile !== 'object') return profile;
            const { password, ...rest } = profile;
            return rest;
        }));
    } catch (_) {
        return '[]';
    }
}

export function collect(storage, now = new Date()) {
    const entries = {};
    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (isBackupKey(key)) entries[key] = sanitize(key, storage.getItem(key));
    }
    return { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now.toISOString(), entries };
}

export function parse(text) {
    if (typeof text !== 'string' || text.length > MAX_BYTES) throw new Error(t('backup.die_datei_ist_leer_oder'));
    let data;
    try {
        data = JSON.parse(text);
    } catch (_) {
        throw new Error(t('backup.die_datei_ist_kein_gueltiges'));
    }
    if (!data || data.format !== BACKUP_FORMAT) throw new Error(t('backup.das_ist_keine_c_t'));
    if (data.version > BACKUP_VERSION) throw new Error(t('backup.die_sicherung_stammt_aus_einer'));
    if (!data.entries || typeof data.entries !== 'object' || Array.isArray(data.entries)) throw new Error(t('backup.die_sicherung_enthaelt_keine_daten'));
    const entries = {};
    const skipped = [];
    for (const [key, value] of Object.entries(data.entries)) {
        if (isBackupKey(key) && typeof value === 'string') entries[key] = sanitize(key, value);
        else skipped.push(key);
    }
    return { entries, skipped, createdAt: typeof data.createdAt === 'string' ? data.createdAt : null };
}

export function plan(storage, entries) {
    const result = { added: [], overwritten: [], unchanged: [] };
    for (const [key, value] of Object.entries(entries)) {
        const current = storage.getItem(key);
        if (current === null) result.added.push(key);
        else if (current === value) result.unchanged.push(key);
        else result.overwritten.push(key);
    }
    return result;
}

// Schreibt alle Einträge; scheitert ein Schreibvorgang (z. B. Speicher voll),
// wird der vorherige Zustand vollständig wiederhergestellt.
export function restore(storage, entries) {
    const previous = new Map();
    try {
        for (const [key, value] of Object.entries(entries)) {
            previous.set(key, storage.getItem(key));
            storage.setItem(key, value);
        }
    } catch (error) {
        for (const [key, value] of previous) {
            try {
                if (value === null) storage.removeItem(key);
                else storage.setItem(key, value);
            } catch (_) { /* best effort */ }
        }
        throw new Error(t('backup.uebernahme_abgebrochen_vorheriger_stand_', { error: error.message }));
    }
    return previous.size;
}

/** Speicher im Arbeitsspeicher mit der Web-Storage-Schnittstelle. */
export function memoryStorage(entries = []) {
    const map = new Map(entries);
    return {
        get length() { return map.size; },
        key: i => [...map.keys()][i] ?? null,
        getItem: key => map.has(key) ? map.get(key) : null,
        setItem: (key, value) => { map.set(key, String(value)); },
        removeItem: key => { map.delete(key); }
    };
}

/** Beide Speicher als ein Web-Storage-Objekt, etwa für collect() und plan(). */
export async function combinedStorage(storage, kv) {
    const entries = [];
    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (isBackupKey(key)) entries.push([key, storage.getItem(key)]);
    }
    for (const [key, value] of await kv.entries()) entries.push([key, value]);
    return memoryStorage(entries);
}

export async function collectAll(storage, kv, now = new Date()) {
    return collect(await combinedStorage(storage, kv), now);
}

// Schreibt große Einträge in einem Zug in die eigene Ablage, kleine in den
// localStorage. Scheitert der localStorage, wird die Ablage zurückgesetzt.
export async function restoreAll(storage, kv, entries) {
    const large = Object.entries(entries).filter(([key]) => isLargeKey(key));
    const small = Object.fromEntries(Object.entries(entries).filter(([key]) => !isLargeKey(key)));
    const previous = [];
    for (const [key] of large) previous.push([key, await kv.get(key)]);
    try {
        if (large.length) await kv.setMany(large);
    } catch (error) {
        throw new Error(t('backup.uebernahme_abgebrochen_vorheriger_stand_', { error: error.message }));
    }
    try {
        restore(storage, small);
    } catch (error) {
        try { await kv.setMany(previous); } catch (_) { /* best effort */ }
        throw error;
    }
    return large.length + Object.keys(small).length;
}
