import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.CTHULHU_PORT) || 3000;
// Bewusst nur lokal erreichbar. Wer CTHULHU im LAN anbieten will, muss das ausdrücklich setzen.
const HOST = process.env.CTHULHU_HOST || '127.0.0.1';
const PROJECT_DIR = path.dirname(fileURLToPath(import.meta.url));
// Ausgeliefert wird ausschließlich der Vite-Build. Quelltexte, Tests, .git und
// Konfiguration liegen außerhalb von dist/ und sind damit nie erreichbar.
const DEFAULT_ROOT = path.join(PROJECT_DIR, 'dist');

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.map': 'application/json; charset=utf-8',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
};

const SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin'
};

function resolveRequest(rawUrl, root) {
    let pathname;
    try {
        pathname = decodeURIComponent(new URL(rawUrl, 'http://localhost').pathname);
    } catch (_) {
        return null;
    }
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (relative.includes('\0')) return null;
    // keine versteckten Dateien/Ordner und kein Verlassen des Wurzelordners
    if (relative.split(/[\\/]/).some(part => part === '..' || part.startsWith('.'))) return null;
    const absolute = path.resolve(root, relative);
    const check = path.relative(root, absolute);
    if (!check || check.startsWith('..') || path.isAbsolute(check)) return null;
    return absolute;
}

function isAllowedHost(hostHeader, port) {
    if (!hostHeader) return false;
    const allowed = new Set([`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`]);
    if (HOST !== '127.0.0.1' && HOST !== 'localhost') return true; // ausdrücklich freigegeben
    return allowed.has(hostHeader.toLowerCase());
}

function createServer({ root = DEFAULT_ROOT } = {}) {

    return http.createServer((req, res) => {
        const send = (status, body, type = 'text/plain; charset=utf-8') => {
            res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, 'Cache-Control': 'no-store' });
            res.end(body);
        };

        if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, '405 Methode nicht erlaubt.');
        if (!isAllowedHost(req.headers.host, req.socket.localPort)) return send(421, '421 Unbekannter Host.');

        const filePath = resolveRequest(req.url, root);
        if (!filePath) return send(404, '404 Not Found: Datei nicht gefunden.');

        fs.stat(filePath, (statError, stats) => {
            if (statError || !stats.isFile()) return send(404, '404 Not Found: Datei nicht gefunden.');
            fs.readFile(filePath, (error, content) => {
                if (error) return send(500, '500 Internal Server Error.');
                send(200, req.method === 'HEAD' ? undefined : content, MIME_TYPES[path.extname(filePath)] || 'application/octet-stream');
            });
        });
    });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
    if (!fs.existsSync(path.join(DEFAULT_ROOT, 'index.html'))) {
        console.error('Kein Build gefunden. Bitte zuerst "npm install" und "npm run build" ausführen (oder run.bat starten).');
        process.exit(1);
    }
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

export { createServer, resolveRequest };
