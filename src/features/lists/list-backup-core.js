// Listen-Backup: Einlesen von JSON-, CSV- und Textdateien, ohne DOM und Netz
// (in Node testbar).
import { t } from '../../shared/i18n.js';

// Nur echte DIDs: ein Anzeigename wie "did:plc:x y" oder ein Fragment darf nie
// als Konto übernommen werden.
const DID_PATTERN = /^did:(plc|web):[a-zA-Z0-9._:%-]+$/;

export function isValidDid(value) {
    return typeof value === 'string' && DID_PATTERN.test(value);
}

/**
 * Zerlegt CSV-Text in Zeilen und Zellen. Beachtet Anführungszeichen, "" als
 * maskiertes Anführungszeichen sowie Kommas, Semikolons und Zeilenumbrüche
 * innerhalb von Anführungszeichen. Leere Zeilen fallen weg.
 */
export function parseCsv(text) {
    const rows = [];
    let row = [];
    let current = '';
    let inQuotes = false;
    let src = String(text || '');
    if (src.charCodeAt(0) === 0xFEFF) src = src.slice(1); // Byte-Order-Mark
    const endCell = () => { row.push(current.trim()); current = ''; };
    const endRow = () => {
        endCell();
        if (row.some(cell => cell !== '')) rows.push(row);
        row = [];
    };
    for (let c = 0; c < src.length; c++) {
        const char = src[c];
        if (inQuotes) {
            if (char === '"') {
                if (src[c + 1] === '"') {
                    current += '"';
                    c++;
                } else {
                    inQuotes = false;
                }
            } else {
                current += char;
            }
        } else if (char === '"') {
            inQuotes = true;
        } else if (char === ',' || char === ';') {
            endCell();
        } else if (char === '\r' || char === '\n') {
            if (char === '\r' && src[c + 1] === '\n') c++;
            endRow();
        } else {
            current += char;
        }
    }
    endRow();
    return rows;
}

function parseCsvEntries(content) {
    const rows = parseCsv(content);
    if (rows.length === 0) return [];
    const header = rows[0].map(cell => cell.toLowerCase());
    const hasHeader = header.includes('did') || header.includes('handle');
    // Spalten anhand der Kopfzeile; ohne Kopfzeile zählt nur Spalte 0
    const col = hasHeader
        ? { did: header.indexOf('did'), handle: header.indexOf('handle'), displayName: header.findIndex(h => h === 'displayname' || h === 'display name' || h === 'name') }
        : null;
    const entries = [];
    for (const parts of hasHeader ? rows.slice(1) : rows) {
        let did = '';
        let handle = '';
        let displayName = '';
        if (col) {
            did = col.did >= 0 ? parts[col.did] || '' : '';
            handle = col.handle >= 0 ? (parts[col.handle] || '').replace(/^@/, '') : '';
            displayName = col.displayName >= 0 ? parts[col.displayName] || '' : '';
        } else if (parts[0].startsWith('did:')) {
            did = parts[0];
        } else {
            handle = parts[0].replace(/^@/, '');
        }
        if (!did && !handle) continue;
        entries.push({
            did,
            handle: handle || did,
            displayName: displayName || handle || did
        });
    }
    return entries;
}

export function parseListContent(content, format) {
    let validEntries = [];
    if (format === 'json') {
        const imported = JSON.parse(content);
        if (!Array.isArray(imported)) {
            throw new Error(t('lists_backup.ungueltiges_dateiformat_backup_muss_ein'));
        }
        validEntries = imported
            .filter(u => u && typeof u === 'object')
            .map(u => ({
                did: typeof u.did === 'string' ? u.did : '',
                handle: typeof u.handle === 'string' ? u.handle : '',
                displayName: u.displayName || u.handle || ''
            }))
            .filter(u => u.did || u.handle);
    } else if (format === 'csv') {
        validEntries = parseCsvEntries(content);
    } else {
        const lines = content.split(/\r?\n/);
        for (let line of lines) {
            line = line.trim();
            if (!line) continue;

            let did = '';
            let handle = '';
            if (line.startsWith('did:')) {
                did = line;
            } else {
                handle = line.replace(/^@/, '');
            }

            validEntries.push({
                did: did,
                handle: handle || did,
                displayName: handle || did
            });
        }
    }
    return validEntries;
}

/** Eine Zelle für den CSV-Export: Zeilenumbrüche werden zu Leerzeichen, " maskiert. */
export function csvCell(value) {
    return `"${String(value || '').replace(/[\r\n]+/g, ' ').replace(/"/g, '""')}"`;
}
