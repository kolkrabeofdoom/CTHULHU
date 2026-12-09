import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CSP_DIRECTIVES, DESKTOP_EXTRA, DEV_EXTRA, mergeCsp } from '../csp.config.js';

const asTauri = directives => Object.fromEntries(Object.entries(directives).map(([k, v]) => [k, v.join(' ')]));
const tauriConf = JSON.parse(fs.readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));

test('CSP erlaubt nur eigene Skripte und Schriften', () => {
    assert.deepEqual(CSP_DIRECTIVES['script-src'], ["'self'"]);
    assert.deepEqual(CSP_DIRECTIVES['font-src'], ["'self'"]);
    assert.deepEqual(CSP_DIRECTIVES['object-src'], ["'none'"]);
    assert.deepEqual(CSP_DIRECTIVES['base-uri'], ["'none'"]);
});

test('Desktop-CSP in tauri.conf.json entspricht csp.config.js', () => {
    assert.deepEqual(tauriConf.app.security.csp, asTauri(mergeCsp(CSP_DIRECTIVES, DESKTOP_EXTRA)));
    assert.deepEqual(tauriConf.app.security.devCsp, asTauri(mergeCsp(CSP_DIRECTIVES, DESKTOP_EXTRA, DEV_EXTRA)));
    assert.equal(tauriConf.app.withGlobalTauri, false);
});

test('index.html lädt nichts von Dritten', () => {
    const htmlFile = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.doesNotMatch(htmlFile, /fonts\.googleapis|fonts\.gstatic|cdn\.|unpkg|jsdelivr/);
});

test('Desktop-Rechte bleiben minimal', () => {
    const cap = JSON.parse(fs.readFileSync(new URL('../src-tauri/capabilities/default.json', import.meta.url), 'utf8'));
    const ids = cap.permissions.map(p => (typeof p === 'string' ? p : p.identifier));
    assert.deepEqual(ids.sort(), ['allow-session-clear', 'allow-session-load', 'allow-session-save', 'core:default', 'opener:allow-open-url', 'process:allow-restart', 'updater:default'].sort());
    const opener = cap.permissions.find(p => p.identifier === 'opener:allow-open-url');
    assert.deepEqual(opener.allow, [{ url: 'https://*' }]);
});
