/*
 * Ablage für große lokale Daten.
 *
 * Der localStorage des Browsers fasst nur rund 5 Millionen Zeichen, geteilt
 * für alles. Schutzcenter-Aufträge, Verlauf und Listenmonitor wachsen mit der
 * Kontogröße und sprengen das bei großen Konten. Diese Einträge liegen deshalb
 * in IndexedDB; kleine Einstellungen bleiben im localStorage.
 *
 * Werte bleiben JSON-Texte unter denselben Schlüsseln wie bisher. So bleiben
 * Sicherungsformat und Übernahme unverändert, und alte Daten lassen sich
 * einfach umziehen.
 *
 * Ohne DOM: `backend` ist austauschbar (IndexedDB im Browser, Map im Test).
 */

/** Schlüssel, die in IndexedDB statt im localStorage liegen. */
export const LARGE_PREFIXES = ['cthulhu_safety_v1_job_', 'cthulhu_action_history_', 'cthulhu_list_monitor_v1_', 'cthulhu_timed_mutes_v1_'];

export function isLargeKey(key) {
    return typeof key === 'string' && LARGE_PREFIXES.some(prefix => key.startsWith(prefix));
}

/**
 * @param {object} options
 * @param {{ get(key): Promise<string|undefined>, set(key, value): Promise<void>, delete(key): Promise<void>,
 *           entries(): Promise<[string, string][]>, setMany(pairs: [string, string|null][]): Promise<void> }} options.backend
 * @param {Storage} [options.legacy] bisheriger Speicher (localStorage), aus dem alte Einträge umziehen.
 * @param {(key: string) => void} [options.notify] meldet Änderungen, etwa an andere Tabs.
 */
export function createKvStore({ backend, legacy = null, notify = () => {} }) {
    function assertKey(key) {
        if (!isLargeKey(key)) throw new Error(`Schlüssel gehört nicht in die große Ablage: ${key}`);
    }
    function legacyValue(key) {
        try { return legacy ? legacy.getItem(key) : null; } catch (_) { return null; }
    }

    // Jeder Zugriff wartet erst auf einen laufenden Umzug, damit dieser keinen
    // inzwischen geschriebenen Wert mit der alten Kopie überschreibt.
    // Ein gescheiterter Umzug blockiert die Ablage nicht.
    let ready = Promise.resolve();
    const whenReady = () => ready.catch(() => {});

    // Schreibzähler je Schlüssel: zeigt, ob seit dem Lesen jemand geschrieben hat.
    const writes = new Map();
    const stamp = key => writes.get(key) || 0;
    function touch(key) { writes.set(key, stamp(key) + 1); }

    function dropLegacy(key) {
        try { legacy.removeItem(key); } catch (_) { /* bleibt als Kopie liegen, wird beim nächsten Start bereinigt */ }
    }

    // Zieht einen alten Eintrag um. Erst schreiben, dann im alten Speicher löschen:
    // Bricht etwas ab, liegt der Wert noch an der alten Stelle.
    // seen: Schreibzähler vor dem Lesen. Wurde seitdem geschrieben, ist die alte Kopie
    // überholt und wird nur entfernt. Gibt zurück, ob umgezogen wurde.
    async function moveFromLegacy(key, value, seen) {
        // Ohne await zwischen Prüfung und Schreibauftrag: spätere Schreibaufträge landen danach.
        if (stamp(key) !== seen) { dropLegacy(key); return false; }
        await backend.set(key, value);
        dropLegacy(key);
        return true;
    }

    return {
        /** @returns {Promise<string|null>} */
        async get(key) {
            assertKey(key);
            await whenReady();
            const seen = stamp(key);
            const value = await backend.get(key);
            if (value !== undefined && value !== null) return value;
            const old = legacyValue(key);
            if (old === null) return null;
            if (await moveFromLegacy(key, old, seen)) return old;
            return (await backend.get(key)) ?? null;
        },
        async getJSON(key, fallback) {
            const value = await this.get(key);
            return value === null ? fallback : JSON.parse(value);
        },
        async set(key, value) {
            assertKey(key);
            if (typeof value !== 'string') throw new TypeError('Wert muss ein Text sein');
            await whenReady();
            touch(key);
            await backend.set(key, value);
            notify(key);
        },
        setJSON(key, value) {
            return this.set(key, JSON.stringify(value));
        },
        async remove(key) {
            assertKey(key);
            await whenReady();
            touch(key);
            await backend.delete(key);
            try { legacy?.removeItem(key); } catch (_) { /* nichts zu tun */ }
            notify(key);
        },
        /** Alle Einträge der großen Ablage als [Schlüssel, Text]. */
        async entries() {
            await whenReady();
            return (await backend.entries()).filter(([key]) => isLargeKey(key));
        },
        /** Schreibt mehrere Einträge in einem Zug; `null` löscht. Alles oder nichts, soweit das Backend es kann. */
        async setMany(pairs) {
            for (const [key, value] of pairs) {
                assertKey(key);
                if (value !== null && typeof value !== 'string') throw new TypeError('Wert muss ein Text sein');
            }
            await whenReady();
            for (const [key] of pairs) touch(key);
            await backend.setMany(pairs);
            for (const [key] of pairs) notify(key);
        },
        /**
         * Zieht alle großen Einträge aus dem alten Speicher um. Gibt die Zahl der
         * umgezogenen Einträge zurück. Steht ein Schlüssel schon in der neuen
         * Ablage, gewinnt die neue Ablage und die alte Kopie wird entfernt.
         * Alle anderen Zugriffe warten, bis der Umzug fertig ist.
         */
        migrate() {
            const run = async () => {
                if (!legacy) return 0;
                const keys = [];
                for (let i = 0; i < legacy.length; i++) {
                    const key = legacy.key(i);
                    if (isLargeKey(key)) keys.push(key);
                }
                let moved = 0;
                for (const key of keys) {
                    const old = legacyValue(key);
                    if (old === null) continue;
                    const seen = stamp(key);
                    const current = await backend.get(key);
                    if (current === undefined || current === null) { if (await moveFromLegacy(key, old, seen)) moved++; }
                    else dropLegacy(key);
                }
                return moved;
            };
            // Hinter einen eventuell laufenden Umzug einreihen.
            const migration = whenReady().then(run);
            ready = migration;
            return migration;
        }
    };
}

/** Speicher im Arbeitsspeicher, für Tests und als Notlösung ohne IndexedDB. */
export function memoryBackend() {
    const map = new Map();
    return {
        async get(key) { return map.get(key); },
        async set(key, value) { map.set(key, value); },
        async delete(key) { map.delete(key); },
        async entries() { return [...map.entries()]; },
        async setMany(pairs) { for (const [key, value] of pairs) { if (value === null) map.delete(key); else map.set(key, value); } },
        map
    };
}
