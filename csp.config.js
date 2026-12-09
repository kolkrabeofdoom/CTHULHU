// Content-Security-Policy – einzige Quelle für Browser- und Desktop-Version.
//
// Browser: vite.config.js schreibt daraus ein <meta>-Tag in index.html.
// Desktop: src-tauri/tauri.conf.json enthält dieselben Regeln plus den
// IPC-Kanal von Tauri; tests/csp.test.js prüft, dass beide übereinstimmen.

export const CSP_DIRECTIVES = {
    'default-src': ["'self'"],
    'script-src': ["'self'"],
    'style-src': ["'self'", "'unsafe-inline'"],
    'font-src': ["'self'"],
    'img-src': ["'self'", 'https:', 'data:', 'blob:'],
    // https: für beliebige PDS-Server und den URL-Import, localhost für eigene Test-PDS
    'connect-src': ["'self'", 'https:', 'http://localhost:*', 'http://127.0.0.1:*'],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'none'"]
};

// Zusätzlich nur in der Desktop-App: Tauris Kanal zwischen Oberfläche und Rust.
export const DESKTOP_EXTRA = { 'connect-src': ['ipc:', 'http://ipc.localhost'] };

// Zusätzlich nur im Entwicklungsmodus: WebSocket für Hot Reload.
export const DEV_EXTRA = { 'connect-src': ['ws://localhost:*', 'ws://127.0.0.1:*'] };

export function mergeCsp(...parts) {
    const out = {};
    for (const part of parts) {
        for (const [key, values] of Object.entries(part)) out[key] = [...(out[key] || []), ...values];
    }
    return out;
}

export function cspToString(directives) {
    return Object.entries(directives).map(([key, values]) => `${key} ${values.join(' ')}`).join('; ');
}
