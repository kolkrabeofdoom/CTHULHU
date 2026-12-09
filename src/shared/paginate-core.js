/*
 * Seitenweises Laden über den Cursor der Bluesky-API.
 *
 * Lange Listen (Blocks, Follower, Listenmitglieder, Repo-Einträge) liefert der
 * Server in Seiten zu höchstens 100 Einträgen. Jede Antwort trägt einen
 * `cursor`, mit dem die nächste Seite abgerufen wird; fehlt er, ist die Liste
 * vollständig. Dieser Helfer kapselt die Schleife einmal:
 *
 * - `maxPages` begrenzt die Zahl der Seiten. Bricht die Schleife deshalb ab,
 *   obwohl noch ein Cursor da war, meldet das Ergebnis `truncated: true`.
 * - Ein Cursor, der zum zweiten Mal kommt, würde endlos dieselbe Seite laden.
 *   Dann wird ein Fehler geworfen, statt eine halbe Liste als ganz auszugeben.
 * - `signal` bricht zwischen zwei Seiten ab.
 * - `onPage` sieht jede Seite (für Fortschrittsanzeigen) und kann mit `false`
 *   vorzeitig anhalten.
 *
 * Ohne DOM und ohne Netz, damit die Logik in Node testbar bleibt.
 */

/**
 * @param {(cursor: string) => Promise<object>} fetchPage lädt eine Seite; der Cursor ist bei der ersten Seite leer.
 * @param {object} [options]
 * @param {number} [options.maxPages] höchstens so viele Seiten laden.
 * @param {(data: object, page: number) => (void|boolean|Promise<void|boolean>)} [options.onPage] je Seite; `false` hält an.
 * @param {AbortSignal} [options.signal] bricht vor der nächsten Seite ab.
 * @param {() => Error} [options.repeatedCursorError] Fehler bei wiederholtem Cursor.
 * @returns {Promise<{ pages: number, truncated: boolean, cursor: string }>}
 */
export async function paginate(fetchPage, options = {}) {
    const { maxPages = Infinity, onPage, signal, repeatedCursorError } = options;
    const seen = new Set();
    let cursor = '';
    let pages = 0;
    do {
        signal?.throwIfAborted();
        const data = (await fetchPage(cursor)) || {};
        pages++;
        cursor = data.cursor || '';
        const keepGoing = onPage ? await onPage(data, pages) : undefined;
        if (keepGoing === false) return { pages, truncated: Boolean(cursor), cursor };
        if (cursor && seen.has(cursor)) {
            throw repeatedCursorError ? repeatedCursorError() : new Error('Der Server lieferte wiederholt dieselbe Seite.');
        }
        seen.add(cursor);
        if (cursor && pages >= maxPages) return { pages, truncated: true, cursor };
    } while (cursor);
    return { pages, truncated: false, cursor: '' };
}

/**
 * Lädt alle Seiten und sammelt die Einträge aus `data[field]`.
 *
 * @param {(cursor: string) => Promise<object>} fetchPage
 * @param {string} field Name des Arrays in der Antwort, z. B. 'followers' oder 'items'.
 * @param {object} [options] wie bei paginate, dazu:
 * @param {(item: object) => string} [options.uniqueBy] entfernt Doppelte anhand dieses Schlüssels.
 * @returns {Promise<{ items: object[], pages: number, truncated: boolean, first: object|null }>}
 *   `first` ist die erste Antwort, etwa für Listen-Metadaten.
 */
export async function collectPages(fetchPage, field, options = {}) {
    const { uniqueBy, onPage, ...rest } = options;
    const items = [];
    const keys = new Set();
    let first = null;
    const result = await paginate(fetchPage, {
        ...rest,
        onPage: (data, page) => {
            if (!first) first = data;
            for (const item of data[field] || []) {
                if (uniqueBy) {
                    const key = uniqueBy(item);
                    if (keys.has(key)) continue;
                    keys.add(key);
                }
                items.push(item);
            }
            return onPage ? onPage(data, page) : undefined;
        }
    });
    return { items, first, ...result };
}

/** Hängt den Cursor an eine Abfrage-URL an, die schon Parameter hat. */
export function withCursor(url, cursor) {
    return cursor ? `${url}&cursor=${encodeURIComponent(cursor)}` : url;
}
