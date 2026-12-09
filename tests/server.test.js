import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server.js';

function get(port, rawPath, host = `127.0.0.1:${port}`) {
    return new Promise((resolve, reject) => {
        // Rohpfad senden, damit ../ nicht schon vom Client aufgelöst wird
        const req = http.request({ host: '127.0.0.1', port, path: rawPath, headers: { Host: host } }, res => {
            let body = '';
            res.on('data', c => { body += c; });
            res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
        });
        req.on('error', reject);
        req.end();
    });
}

// Kleiner Nachbau eines Build-Ordners plus Geheimnis daneben
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'cthulhu-'));
const dist = path.join(sandbox, 'dist');
fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
fs.mkdirSync(path.join(dist, '.git'));
fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html>');
fs.writeFileSync(path.join(dist, 'assets', 'app.js'), 'console.log(1)');
fs.writeFileSync(path.join(dist, '.git', 'config'), 'geheim');
fs.mkdirSync(path.join(sandbox, 'dist-geheim'));
fs.writeFileSync(path.join(sandbox, 'dist-geheim', 'secret.txt'), 'APP_PASSWORT=abcd');
fs.writeFileSync(path.join(sandbox, 'package.json'), '{}');

test('Server liefert nur den Build-Ordner aus', async (t) => {
    const server = createServer({ root: dist });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const { port } = server.address();
    t.after(() => server.close());

    assert.equal((await get(port, '/')).status, 200);
    const asset = await get(port, '/assets/app.js');
    assert.equal(asset.status, 200);
    assert.equal(asset.headers['x-content-type-options'], 'nosniff');

    for (const blocked of [
        '/package.json', '/.git/config', '/assets', '/../dist-geheim/secret.txt', '/../package.json',
        '/..%2fpackage.json', '/%2e%2e/%2e%2e/etc/passwd', '/assets/app.js%00.png'
    ]) {
        assert.equal((await get(port, blocked)).status, 404, blocked);
    }
});

test('fremde Host-Header werden abgelehnt (DNS-Rebinding)', async (t) => {
    const server = createServer({ root: dist });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const { port } = server.address();
    t.after(() => server.close());
    assert.equal((await get(port, '/', 'evil.example')).status, 421);
});
