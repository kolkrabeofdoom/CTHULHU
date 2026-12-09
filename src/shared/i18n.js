// Übersetzung der Oberfläche im Browser.
//
// Im HTML trägt jedes übersetzbare Element data-i18n="schlüssel" (Text) oder
// data-i18n-attr="placeholder:schlüssel;title:schlüssel" (Attribute). Der
// deutsche Text steht weiterhin im HTML und ist zugleich das Wörterbuch für de.
// translatePage() läuft einmal beim Start, bevor die Module die Oberfläche
// verändern; ein Sprachwechsel lädt die Seite deshalb neu.
import { createTranslator, LANGUAGES, pickLanguage } from './i18n-core.js';
import de from '../i18n/de.js';
import en from '../i18n/en.js';
import nds from '../i18n/nds.js';

const STORAGE_KEY = 'cthulhu_language_v1';

function storedLanguage() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (_) { return null; }
}

// Außerhalb des Browsers (Tests in Node) gilt immer Deutsch.
const inBrowser = typeof window !== 'undefined' && typeof navigator !== 'undefined';
export const language = inBrowser ? pickLanguage(storedLanguage(), navigator.languages || [navigator.language]) : 'de';
export const t = createTranslator({ de, en, nds }, language);
export { LANGUAGES };

// Text ersetzen, Leerraum am Rand behalten (wichtig für Inline-Elemente).
function setText(element, text) {
    const current = element.textContent;
    const lead = /^\s/.test(current) ? ' ' : '';
    const trail = /\s$/.test(current) ? ' ' : '';
    element.textContent = lead + text + trail;
}

export function translatePage(root = document) {
    for (const element of root.querySelectorAll('[data-i18n]')) setText(element, t(element.dataset.i18n));
    for (const element of root.querySelectorAll('[data-i18n-attr]')) {
        for (const pair of element.dataset.i18nAttr.split(';')) {
            const [attribute, key] = pair.split(':');
            if (attribute && key) element.setAttribute(attribute, t(key));
        }
    }
    document.documentElement.lang = language;
}

export function setLanguage(code) {
    try { localStorage.setItem(STORAGE_KEY, code); } catch (_) { /* Wahl gilt dann nur bis zum Neuladen. */ }
    window.location.reload();
}
