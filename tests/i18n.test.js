import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTranslator, pickLanguage, placeholders, LANGUAGES } from '../src/shared/i18n-core.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import nds from '../src/i18n/nds.js';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const dictionaries = { de, en, nds };

function decode(text) {
    return text.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

test('jede Sprache hat genau die Schlüssel von Deutsch, mit denselben Platzhaltern', () => {
    for (const { code } of LANGUAGES) {
        const dict = dictionaries[code];
        assert.deepEqual(Object.keys(dict).filter(k => !(k in de)), [], `${code}: überzählige Schlüssel`);
        assert.deepEqual(Object.keys(de).filter(k => !(k in dict)), [], `${code}: fehlende Schlüssel`);
        for (const key of Object.keys(de)) {
            assert.deepEqual(placeholders(dict[key]), placeholders(de[key]), `${code}: Platzhalter in ${key}`);
            assert.ok(String(dict[key]).trim(), `${code}: leerer Text in ${key}`);
        }
    }
});

test('jeder Schlüssel in index.html existiert, und der deutsche Text stimmt mit dem HTML überein', () => {
    const keys = new Set();
    for (const match of html.matchAll(/<([a-z0-9]+)[^>]*\sdata-i18n="([^"]+)"[^>]*>([^<]*)<\/\1>/g)) {
        const [, , key, text] = match;
        keys.add(key);
        assert.ok(key in de, `Schlüssel fehlt in de.js: ${key}`);
        assert.equal(decode(text).split(/\s+/).join(' ').trim(), de[key], `HTML und de.js weichen ab: ${key}`);
    }
    for (const match of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
        for (const pair of match[1].split(';')) {
            const key = pair.split(':')[1];
            keys.add(key);
            assert.ok(key in de, `Schlüssel fehlt in de.js: ${key}`);
        }
    }
    assert.equal((html.match(/\sdata-i18n="/g) || []).length, [...html.matchAll(/<([a-z0-9]+)[^>]*\sdata-i18n="([^"]+)"[^>]*>([^<]*)<\/\1>/g)].length,
        'data-i18n nur an Elementen, die ausschließlich Text enthalten');
    const unused = Object.keys(de).filter(k => k.startsWith('ui.') && !keys.has(k));
    assert.deepEqual(unused, [], 'ui.-Schlüssel ohne Verwendung im HTML');
});

test('alle im Code verwendeten t()-Schlüssel existieren', () => {
    const files = [];
    const walk = dir => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const path = `${dir}/${entry.name}`;
            if (entry.isDirectory()) walk(path);
            else if (entry.name.endsWith('.js')) files.push(path);
        }
    };
    walk(new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
    for (const file of files) {
        for (const match of fs.readFileSync(file, 'utf8').matchAll(/\bt\(\s*'([^']+)'/g)) {
            assert.ok(match[1] in de, `${file}: unbekannter Schlüssel ${match[1]}`);
        }
    }
});

test('Übersetzer: Rückfall auf Deutsch, Platzhalter und Mehrzahl', () => {
    const dicts = { de: { a: 'Hallo {name}', b: 'nur deutsch', n: { one: '{count} Konto', other: '{count} Konten' } }, en: { a: 'Hello {name}', n: { one: '{count} account', other: '{count} accounts' } }, nds: {} };
    const en = createTranslator(dicts, 'en'), nds = createTranslator(dicts, 'nds');
    assert.equal(en('a', { name: 'Kolkrabe' }), 'Hello Kolkrabe');
    assert.equal(en('b'), 'nur deutsch');
    assert.equal(nds('a', { name: 'Kolkrabe' }), 'Hallo Kolkrabe');
    assert.equal(en('fehlt'), 'fehlt');
    assert.equal(en('n', { count: 1 }), '1 account');
    assert.equal(en('n', { count: 1500 }), '1,500 accounts');
    assert.equal(createTranslator(dicts, 'de')('n', { count: 1500 }), '1.500 Konten');
    assert.equal(en('a'), 'Hello {name}', 'fehlende Werte bleiben sichtbar');
    assert.equal(createTranslator(dicts, 'xx').language, 'de');
});

test('Sprachwahl: gespeichert vor Browser, Deutsch für deutschsprachige, sonst Englisch', () => {
    assert.equal(pickLanguage('nds', ['en-US']), 'nds');
    assert.equal(pickLanguage(null, ['de-AT', 'en']), 'de');
    assert.equal(pickLanguage(null, ['nds-DE']), 'nds');
    assert.equal(pickLanguage('klingonisch', ['fr-FR']), 'en');
    assert.equal(pickLanguage(null, []), 'de');
});

test('keine Übersetzung enthält ein wörtliches \\n statt eines Zeilenumbruchs', () => {
    for (const [code, dict] of Object.entries(dictionaries)) {
        const bad = Object.keys(dict).filter(k => dict[k].includes('\\n'));
        assert.deepEqual(bad, [], `${code}: doppelt maskierte Zeilenumbrüche`);
    }
});
