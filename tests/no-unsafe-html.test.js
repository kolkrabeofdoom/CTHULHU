const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const scripts = fs.readdirSync(root).filter(f => f.endsWith('.js') && f !== 'html-safe.js');

test('innerHTML bekommt nur html`...`-Templates oder leere Strings', () => {
    const offenders = [];
    for (const file of scripts) {
        fs.readFileSync(path.join(root, file), 'utf8').split('\n').forEach((line, i) => {
            const m = line.match(/\.(innerHTML|outerHTML)\s*[+]?=\s*(.*)$/);
            if (m && !/^(html`|''|""|svgHtml\b|defaultOptionHtml\b)/.test(m[2].trim())) offenders.push(`${file}:${i + 1}: ${line.trim()}`);
            if (/insertAdjacentHTML|document\.write/.test(line)) offenders.push(`${file}:${i + 1}: ${line.trim()}`);
        });
    }
    assert.deepEqual(offenders, []);
});

test('keine Inline-Eventhandler (CSP: script-src self)', () => {
    const offenders = [];
    for (const file of [...scripts, 'index.html']) {
        fs.readFileSync(path.join(root, file), 'utf8').split('\n').forEach((line, i) => {
            if (/<[^>]*\son[a-z]+\s*=\s*["']/i.test(line)) offenders.push(`${file}:${i + 1}`);
        });
    }
    assert.deepEqual(offenders, []);
});

test('index.html setzt eine Content-Security-Policy ohne unsafe-inline für Skripte', () => {
    const htmlFile = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const csp = htmlFile.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
    assert.ok(csp, 'CSP fehlt');
    assert.match(csp[1], /script-src 'self';/);
    assert.match(csp[1], /object-src 'none'/);
});
