/*
 * Übersetzungen: Sprachwahl, Nachschlagen, Platzhalter und Mehrzahl.
 *
 * Wörterbücher sind flache Objekte { schlüssel: text }. Ein Text darf
 * Platzhalter wie {name} enthalten oder für die Mehrzahl ein Objekt
 * { one: '…', other: '…' } sein. Fehlt ein Text in der gewählten Sprache,
 * gilt der deutsche (Plattdeutsch fällt so auf Hochdeutsch zurück).
 *
 * Reine Logik ohne DOM, damit sie in Node getestet werden kann.
 */

export const BASE_LANGUAGE = 'de';

export const LANGUAGES = Object.freeze([
    { code: 'de', label: 'Deutsch', locale: 'de-DE' },
    { code: 'en', label: 'English', locale: 'en-GB' },
    // Für Zahlen, Datum und Mehrzahl gelten die deutschen Regeln.
    { code: 'nds', label: 'Plattdüütsk (Ostwestfaolsk)', locale: 'de-DE' }
]);

const byCode = new Map(LANGUAGES.map(language => [language.code, language]));

export function isLanguage(code) {
    return byCode.has(code);
}

export function localeOf(code) {
    return (byCode.get(code) || byCode.get(BASE_LANGUAGE)).locale;
}

// Gespeicherte Wahl zuerst, sonst die Browsersprache; Deutsch für deutschsprachige
// Browser, Englisch für alle anderen.
export function pickLanguage(stored, browserLanguages = []) {
    if (isLanguage(stored)) return stored;
    for (const tag of browserLanguages) {
        const primary = String(tag || '').toLowerCase().split('-')[0];
        if (primary === 'nds') return 'nds';
        if (primary === 'de' || primary === 'gsw') return 'de';
        if (primary) return 'en';
    }
    return BASE_LANGUAGE;
}

export function placeholders(text) {
    const values = typeof text === 'object' && text !== null ? Object.values(text) : [text];
    const names = new Set();
    for (const value of values) for (const match of String(value).matchAll(/\{(\w+)\}/g)) names.add(match[1]);
    return [...names].sort();
}

export function createTranslator(dictionaries, code) {
    const language = isLanguage(code) ? code : BASE_LANGUAGE;
    const locale = localeOf(language);
    const plural = new Intl.PluralRules(locale);
    const number = new Intl.NumberFormat(locale);

    function lookup(key) {
        const own = dictionaries[language]?.[key];
        if (own !== undefined) return own;
        return dictionaries[BASE_LANGUAGE]?.[key];
    }

    function t(key, vars = {}) {
        let text = lookup(key);
        if (text === undefined) return key;
        if (typeof text === 'object') text = text[plural.select(Number(vars.count) || 0)] ?? text.other;
        return String(text).replace(/\{(\w+)\}/g, (whole, name) => {
            if (!(name in vars)) return whole;
            const value = vars[name];
            return typeof value === 'number' ? number.format(value) : String(value);
        });
    }

    t.language = language;
    t.locale = locale;
    return t;
}

export const I18nCore = { BASE_LANGUAGE, LANGUAGES, isLanguage, localeOf, pickLanguage, placeholders, createTranslator };
