/*
 * Sicheres HTML für Template-Strings.
 *
 *   el.innerHTML = html`<div title="${name}">${name}</div>`;
 *
 * Jede eingesetzte Variable wird escaped. Ergebnisse anderer html`...`-Aufrufe
 * bleiben erhalten, Arrays werden elementweise eingesetzt. Fremde Profildaten
 * (Anzeigename, Bio, Antworttext) können damit kein Markup mehr einschleusen.
 */
(function (root) {
    'use strict';

    class SafeHtml {
        constructor(value) { this.value = value; }
        toString() { return this.value; }
    }

    const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

    function escapeHtml(value) {
        if (value === null || value === undefined || value === false) return '';
        return String(value).replace(/[&<>"'`]/g, ch => ESCAPES[ch]);
    }

    function render(value) {
        if (value instanceof SafeHtml) return value.value;
        if (Array.isArray(value)) return value.map(render).join('');
        return escapeHtml(value);
    }

    function html(strings, ...values) {
        let out = strings[0];
        for (let i = 0; i < values.length; i++) {
            out += render(values[i]) + strings[i + 1];
        }
        return new SafeHtml(out);
    }

    // Für bereits geprüftes, statisches Markup. Nie für Daten aus dem Netz.
    html.trusted = value => new SafeHtml(String(value));

    // Nur http(s), blob: und Bild-data-URLs als Quellen zulassen.
    function safeUrl(value) {
        if (!value) return '';
        const url = String(value).trim();
        if (/^https?:\/\//i.test(url) || /^blob:/i.test(url) || /^data:image\/(png|jpe?g|gif|webp);/i.test(url)) {
            return url;
        }
        return '';
    }

    const api = { html, escapeHtml, safeUrl, SafeHtml };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
