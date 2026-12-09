const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createServer } = require('../server.js');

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

test('Server liefert nur eingebundene Dateien aus', async (t) => {
    const server = createServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const { port } = server.address();
    t.after(() => server.close());

    assert.equal((await get(port, '/')).status, 200);
    assert.equal((await get(port, '/app.js')).status, 200);
    assert.equal((await get(port, '/html-safe.js')).headers['x-content-type-options'], 'nosniff');

    for (const blocked of [
        '/server.js', '/package.json', '/.git/config', '/tests/server.test.js', '/README.md',
        '/test-zugang.js', '/../cthulhu-geheim/secret.txt', '/..%2f..%2fetc/passwd', '/%2e%2e/%2e%2e/etc/passwd',
        '/app.js%00.png'
    ]) {
        assert.equal((await get(port, blocked)).status, 404, blocked);
    }
});

test('fremde Host-Header werden abgelehnt (DNS-Rebinding)', async (t) => {
    const server = createServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const { port } = server.address();
    t.after(() => server.close());
    assert.equal((await get(port, '/', 'evil.example')).status, 421);
});
