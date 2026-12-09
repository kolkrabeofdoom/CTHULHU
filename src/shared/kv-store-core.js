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
export const LARGE_PREFIXES = ['cthulhu_safety_v1_job_', 'cthulhu_action_history_', 'cthulhu_list_monitor_v1_'];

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

    // Zieht einen alten Eintrag um. Erst schreiben, dann im alten Speicher löschen:
    // Bricht etwas ab, liegt der Wert noch an der alten Stelle.
    async function moveFromLegacy(key, value) {
        await backend.set(key, value);
        try { legacy.removeItem(key); } catch (_) { /* bleibt als Kopie liegen, wird beim nächsten Start bereinigt */ }
    }

    return {
        /** @returns {Promise<string|null>} */
        async get(key) {
            assertKey(key);
            const value = await backend.get(key);
            if (value !== undefined && value !== null) return value;
            const old = legacyValue(key);
            if (old === null) return null;
            await moveFromLegacy(key, old);
            return old;
        },
        async getJSON(key, fallback) {
            const value = await this.get(key);
            return value === null ? fallback : JSON.parse(value);
        },
        async set(key, value) {
            assertKey(key);
            if (typeof value !== 'string') throw new TypeError('Wert muss ein Text sein');
            await backend.set(key, value);
            notify(key);
        },
        setJSON(key, value) {
            return this.set(key, JSON.stringify(value));
        },
        async remove(key) {
            assertKey(key);
            await backend.delete(key);
            try { legacy?.removeItem(key); } catch (_) { /* nichts zu tun */ }
            notify(key);
        },
        /** Alle Einträge der großen Ablage als [Schlüssel, Text]. */
        async entries() {
            return (await backend.entries()).filter(([key]) => isLargeKey(key));
        },
        /** Schreibt mehrere Einträge in einem Zug; `null` löscht. Alles oder nichts, soweit das Backend es kann. */
        async setMany(pairs) {
            for (const [key, value] of pairs) {
                assertKey(key);
                if (value !== null && typeof value !== 'string') throw new TypeError('Wert muss ein Text sein');
            }
            await backend.setMany(pairs);
            for (const [key] of pairs) notify(key);
        },
        /**
         * Zieht alle großen Einträge aus dem alten Speicher um. Gibt die Zahl der
         * umgezogenen Einträge zurück. Steht ein Schlüssel schon in der neuen
         * Ablage, gewinnt die neue Ablage und die alte Kopie wird entfernt.
         */
        async migrate() {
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
                const current = await backend.get(key);
                if (current === undefined || current === null) { await moveFromLegacy(key, old); moved++; }
                else { try { legacy.removeItem(key); } catch (_) { /* egal */ } }
            }
            return moved;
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
