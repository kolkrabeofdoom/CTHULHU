import { defineConfig } from 'vite';

// Im Entwicklungsmodus braucht Vite eine WebSocket-Verbindung für Hot Reload.
// Die CSP in index.html erlaubt das bewusst nicht; dieses Plugin ergänzt es nur für `vite dev`.
const devCspForHmr = {
    name: 'cthulhu-dev-csp',
    apply: 'serve',
    transformIndexHtml(html) {
        return html.replace(/connect-src ([^;"]+)/, 'connect-src $1 ws://localhost:* ws://127.0.0.1:*');
    }
};

export default defineConfig({
    base: './',
    plugins: [devCspForHmr],
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        target: 'es2022',
        sourcemap: false
    }
});
