import { defineConfig } from 'vite';
import { CSP_DIRECTIVES, DEV_EXTRA, cspToString, mergeCsp } from './csp.config.js';

// Tauri setzt TAURI_ENV_PLATFORM, wenn es Vite startet. Dann kommt die CSP aus
// tauri.conf.json und das Meta-Tag entfällt (zwei Richtlinien würden sich überlagern).
const isTauri = Boolean(process.env.TAURI_ENV_PLATFORM);

function cspMeta() {
    return {
        name: 'cthulhu-csp',
        transformIndexHtml: {
            order: 'pre',
            handler(html, ctx) {
                if (isTauri) return html;
                const policy = ctx.server ? mergeCsp(CSP_DIRECTIVES, DEV_EXTRA) : CSP_DIRECTIVES;
                return html.replace('<meta charset="UTF-8">',
                    `<meta charset="UTF-8">\n    <meta http-equiv="Content-Security-Policy" content="${cspToString(policy)}">`);
            }
        }
    };
}

export default defineConfig({
    base: './',
    plugins: [cspMeta()],
    clearScreen: false,
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    envPrefix: ['VITE_', 'TAURI_ENV_'],
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        target: isTauri ? 'chrome110' : 'es2022',
        sourcemap: false
    }
});
