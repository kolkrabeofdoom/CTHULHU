// Seitenweises Laden über apiFetch: dünne Hülle um paginate-core.js.
import { apiFetch } from './api.js';
import { t } from './i18n.js';
import { collectPages, paginate, withCursor } from './paginate-core.js';

const withDefaults = options => ({
    repeatedCursorError: () => new Error(t('paginate.wiederholte_seite')),
    ...options
});

/**
 * Ruft eine XRPC-URL Seite für Seite ab. `url` enthält bereits Parameter
 * (`?limit=100…`); der Cursor wird angehängt.
 */
export function fetchPages(url, options = {}) {
    return paginate(cursor => apiFetch(withCursor(url, cursor)), withDefaults(options));
}

/** Wie fetchPages, sammelt aber die Einträge aus `data[field]`. */
export function fetchAllPages(url, field, options = {}) {
    return collectPages(cursor => apiFetch(withCursor(url, cursor)), field, withDefaults(options));
}
