// Prüft, ob jede per getElementById angesprochene ID in index.html existiert
// oder zur Laufzeit von einem Modul erzeugt wird. Bricht mit Fehlercode ab, wenn nicht.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = (function walk(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const full = path.join(dir, e.name);
        return e.isDirectory() ? walk(full) : full.endsWith('.js') ? [full] : [];
    });
})(path.join(root, 'src'));

const known = new Set();
for (const m of fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/\bid="([^"]+)"/g)) known.add(m[1]);
const sources = files.map(f => [f, fs.readFileSync(f, 'utf8')]);
// IDs, die Module selbst vergeben (element.id = '...' oder id="..." in Templates)
for (const [, src] of sources) {
    for (const m of src.matchAll(/\.id\s*=\s*'([^']+)'/g)) known.add(m[1]);
    for (const m of src.matchAll(/\bid="([^"$]+)"/g)) known.add(m[1]);
}

const missing = [];
let count = 0;
for (const [file, src] of sources) {
    for (const m of src.matchAll(/getElementById\('([^']+)'\)/g)) {
        count++;
        if (!known.has(m[1])) missing.push(`${path.relative(root, file)}: ${m[1]}`);
    }
}

if (missing.length) {
    console.error('Fehlende IDs:');
    missing.forEach(id => console.error(' -', id));
    process.exit(1);
}
console.log(`OK: alle ${count} getElementById-Aufrufe finden ihr Element.`);
