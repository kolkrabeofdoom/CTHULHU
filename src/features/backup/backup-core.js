// Sicherung und Übernahme der lokalen Daten (Whitelist, Verlauf, Bewertungen,
// Warteschlangen, Listen-Snapshots, Ablaufzeiten, Ansicht, gespeicherte Profile).
// Reine Logik ohne DOM; `storage` ist ein Objekt mit der Web-Storage-Schnittstelle.

export const BACKUP_FORMAT = 'cthulhu-backup';
export const BACKUP_VERSION = 1;
const PREFIXES = ['unblocker_', 'cthulhu_'];
const MAX_BYTES = 25 * 1024 * 1024;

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
    if (typeof text !== 'string' || text.length > MAX_BYTES) throw new Error('Die Datei ist leer oder zu groß.');
    let data;
    try {
        data = JSON.parse(text);
    } catch (_) {
        throw new Error('Die Datei ist kein gültiges JSON.');
    }
    if (!data || data.format !== BACKUP_FORMAT) throw new Error('Das ist keine C.T.H.U.L.H.U.-Sicherung.');
    if (data.version > BACKUP_VERSION) throw new Error('Die Sicherung stammt aus einer neueren Version.');
    if (!data.entries || typeof data.entries !== 'object' || Array.isArray(data.entries)) throw new Error('Die Sicherung enthält keine Daten.');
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
        throw new Error('Übernahme abgebrochen, vorheriger Stand wiederhergestellt: ' + error.message);
    }
    return previous.size;
}
