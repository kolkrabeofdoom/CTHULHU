import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function sourceFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return sourceFiles(full);
        return entry.name.endsWith('.js') ? [full] : [];
    });
}

const scripts = sourceFiles(path.join(root, 'src')).filter(f => !f.endsWith(path.join('shared', 'html.js')));
const rel = f => path.relative(root, f);

test('innerHTML bekommt nur html`...`-Templates oder leere Strings', () => {
    const offenders = [];
    for (const file of scripts) {
        fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
            const m = line.match(/\.(innerHTML|outerHTML)\s*[+]?=\s*(.*)$/);
            if (m && !/^(html`|''|""|svgHtml\b|defaultOptionHtml\b)/.test(m[2].trim())) offenders.push(`${rel(file)}:${i + 1}: ${line.trim()}`);
            if (/insertAdjacentHTML|document\.write/.test(line)) offenders.push(`${rel(file)}:${i + 1}: ${line.trim()}`);
        });
    }
    assert.deepEqual(offenders, []);
});

test('keine Inline-Eventhandler (CSP: script-src self)', () => {
    const offenders = [];
    for (const file of [...scripts, path.join(root, 'index.html')]) {
        fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
            if (/<[^>]*\son[a-z]+\s*=\s*["']/i.test(line)) offenders.push(`${rel(file)}:${i + 1}`);
        });
    }
    assert.deepEqual(offenders, []);
});

test('index.html setzt eine Content-Security-Policy ohne Fremdquellen für Skripte und Schriften', () => {
    const htmlFile = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const csp = htmlFile.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
    assert.ok(csp, 'CSP fehlt');
    assert.match(csp[1], /script-src 'self';/);
    assert.match(csp[1], /font-src 'self';/);
    assert.match(csp[1], /object-src 'none'/);
    assert.doesNotMatch(htmlFile, /fonts\.googleapis|fonts\.gstatic/);
});
