const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.CTHULHU_PORT) || 3000;
// Bewusst nur lokal erreichbar. Wer CTHULHU im LAN anbieten will, muss das ausdrücklich setzen.
const HOST = process.env.CTHULHU_HOST || '127.0.0.1';
const ROOT = __dirname;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

const SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin'
};

// Ausgeliefert wird nur, was index.html selbst einbindet. Tests, Skripte mit
// Zugangsdaten, .git, package.json usw. sind damit grundsätzlich unerreichbar.
function collectPublicFiles(root) {
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const files = new Set(['index.html']);
    for (const match of indexHtml.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
        const ref = match[1];
        if (!ref || /^[a-z]+:|^\/\/|^#/i.test(ref)) continue;
        const clean = ref.split(/[?#]/)[0].replace(/^\.?\//, '');
        if (clean && !clean.split('/').some(part => part === '..' || part.startsWith('.'))) files.add(clean);
    }
    return files;
}

function resolveRequest(rawUrl, publicFiles) {
    let pathname;
    try {
        pathname = decodeURIComponent(new URL(rawUrl, 'http://localhost').pathname);
    } catch (_) {
        return null;
    }
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (relative.includes('\0') || !publicFiles.has(relative)) return null;
    const absolute = path.resolve(ROOT, relative);
    const check = path.relative(ROOT, absolute);
    if (!check || check.startsWith('..') || path.isAbsolute(check)) return null;
    return absolute;
}

function isAllowedHost(hostHeader, port) {
    if (!hostHeader) return false;
    const allowed = new Set([`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`]);
    if (HOST !== '127.0.0.1' && HOST !== 'localhost') return true; // ausdrücklich freigegeben
    return allowed.has(hostHeader.toLowerCase());
}

function createServer() {
    const publicFiles = collectPublicFiles(ROOT);

    return http.createServer((req, res) => {
        const send = (status, body, type = 'text/plain; charset=utf-8') => {
            res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, 'Cache-Control': 'no-store' });
            res.end(body);
        };

        if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, '405 Methode nicht erlaubt.');
        if (!isAllowedHost(req.headers.host, req.socket.localPort)) return send(421, '421 Unbekannter Host.');

        const filePath = resolveRequest(req.url, publicFiles);
        if (!filePath) return send(404, '404 Not Found: Datei nicht gefunden.');

        fs.readFile(filePath, (error, content) => {
            if (error) {
                return error.code === 'ENOENT'
                    ? send(404, '404 Not Found: Datei nicht gefunden.')
                    : send(500, '500 Internal Server Error.');
            }
            send(200, req.method === 'HEAD' ? undefined : content, MIME_TYPES[path.extname(filePath)] || 'application/octet-stream');
        });
    });
}

if (require.main === module) {
    createServer().listen(PORT, HOST, () => {
        console.log('==================================================');
        console.log(' C.T.H.U.L.H.U. Server läuft!');
        console.log(` Adresse: http://localhost:${PORT}`);
        if (HOST !== '127.0.0.1' && HOST !== 'localhost') {
            console.log(` ACHTUNG: auf ${HOST} freigegeben und damit im Netzwerk erreichbar.`);
        }
        console.log(' Beenden mit: CTRL + C in diesem Terminal');
        console.log('==================================================');
    });
}

module.exports = { createServer, resolveRequest, collectPublicFiles };
