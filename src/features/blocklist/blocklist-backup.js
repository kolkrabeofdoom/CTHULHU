// Block-Entferner: Sicherung als JSON/CSV exportieren und einlesen.
import { startRestoringFlow } from './blocklist-actions.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

// JSON-Sicherung exportieren
export function exportBlocksJSON() {
    if (state.blockedUsers.length === 0) {
        alert(t('bl_backup.keine_blockierten_konten_zum_exportieren'));
        return;
    }
    
    const dataToExport = state.blockedUsers.map(u => ({
        did: u.did,
        handle: u.handle,
        displayName: u.displayName,
        rkey: u.rkey,
        indexedAt: u.indexedAt
    }));
    
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const handle = state.session ? state.session.handle : 'bluesky';
    const date = new Date().toISOString().split('T')[0];
    
    a.href = url;
    a.download = `bluesky-blocklist-${handle}-${date}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    log(t('bl_backup.blockliste_mit_konten_erfolgreich_export', { count: dataToExport.length }), 'success');
}
// CSV-Sicherung exportieren
export function exportBlocksCSV() {
    if (state.blockedUsers.length === 0) {
        alert(t('bl_backup.keine_blockierten_konten_zum_exportieren'));
        return;
    }
    
    let csvContent = 'did,handle,displayName,indexedAt\n';
    state.blockedUsers.forEach(u => {
        const did = u.did || '';
        const handle = u.handle || '';
        const displayName = (u.displayName || '').replace(/"/g, '""');
        const indexedAt = u.indexedAt || '';
        csvContent += `"${did}","${handle}","${displayName}","${indexedAt}"\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const handle = state.session ? state.session.handle : 'bluesky';
    const date = new Date().toISOString().split('T')[0];
    
    a.href = url;
    a.download = `bluesky-blocklist-${handle}-${date}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    log(t('bl_backup.blockliste_mit_konten_erfolgreich_als', { count: state.blockedUsers.length }), 'success');
}

export function handleBlockImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (evt) => {
        try {
            const content = evt.target.result;
            let validEntries = [];
            
            if (file.name.endsWith('.json')) {
                const imported = JSON.parse(content);
                if (!Array.isArray(imported)) {
                    throw new Error(t('bl_backup.ungueltiges_dateiformat_backup_muss_ein'));
                }
                validEntries = imported
                    .filter(u => u && typeof u === 'object')
                    .map(u => ({
                        did: u.did || '',
                        handle: u.handle || '',
                        displayName: u.displayName || u.handle || ''
                    }))
                    .filter(u => u.did || u.handle);
            } else if (file.name.endsWith('.csv')) {
                const lines = content.split(/\r?\n/);
                if (lines.length > 1) {
                    const hasHeader = lines[0].toLowerCase().includes('did') || lines[0].toLowerCase().includes('handle');
                    const startIdx = hasHeader ? 1 : 0;
                    
                    for (let i = startIdx; i < lines.length; i++) {
                        const line = lines[i].trim();
                        if (!line) continue;
                        
                        const parts = [];
                        let inQuotes = false;
                        let current = '';
                        for (let c = 0; c < line.length; c++) {
                            const char = line[c];
                            if (char === '"') {
                                if (inQuotes && line[c + 1] === '"') {
                                    current += '"';
                                    c++;
                                } else {
                                    inQuotes = !inQuotes;
                                }
                            } else if ((char === ',' || char === ';') && !inQuotes) {
                                parts.push(current.trim());
                                current = '';
                            } else {
                                current += char;
                            }
                        }
                        parts.push(current.trim());
                        
                        if (parts.length > 0) {
                            let did = '';
                            let handle = '';
                            let displayName = '';
                            
                            for (const part of parts) {
                                if (part.startsWith('did:')) {
                                    did = part;
                                } else if (part.includes('.') && !part.includes(' ') && !handle) {
                                    handle = part.replace(/^@/, '');
                                } else if (part && !displayName && part !== did && part !== handle) {
                                    displayName = part;
                                }
                            }
                            
                            if (!did && !handle) {
                                if (parts[0].startsWith('did:')) {
                                    did = parts[0];
                                    handle = parts[1] || '';
                                } else {
                                    handle = parts[0].replace(/^@/, '');
                                    did = parts[1] && parts[1].startsWith('did:') ? parts[1] : '';
                                }
                            }
                            
                            if (did || handle) {
                                validEntries.push({
                                    did: did,
                                    handle: handle || did,
                                    displayName: displayName || handle || did
                                });
                            }
                        }
                    }
                }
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
            
            if (validEntries.length === 0) {
                throw new Error(t('bl_backup.keine_gueltigen_block_eintraege_im'));
            }
            
            log(t('bl_backup.backup_geladen_eintraege_gefunden', { count: validEntries.length }), 'info');
            
            let resolvedCount = 0;
            let resolveFailedCount = 0;
            const entriesToProcess = [];
            const isMock = state.session && state.session.did === 'did:plc:testuser123';
            
            if (validEntries.some(e => !e.did)) {
                log(t('bl_backup.einige_eintraege_haben_keine_did'), 'system');
                for (const entry of validEntries) {
                    if (!entry.did && entry.handle) {
                        if (isMock) {
                            entry.did = 'did:plc:mock_' + Math.random().toString(36).substr(2, 8);
                            resolvedCount++;
                            entriesToProcess.push(entry);
                        } else {
                            try {
                                const res = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(entry.handle)}`);
                                entry.did = res.did;
                                resolvedCount++;
                                entriesToProcess.push(entry);
                            } catch (err) {
                                log(t('bl_backup.konnte_handle_nicht_aufloesen', { handle: entry.handle, error: getErrorMessage(err) }), 'warning');
                                resolveFailedCount++;
                            }
                        }
                    } else if (entry.did) {
                        entriesToProcess.push(entry);
                    }
                }
                log(t('bl_backup.handle_aufloesung_abgeschlossen_erfolgre', { resolvedCount, resolveFailedCount }), 'info');
            } else {
                entriesToProcess.push(...validEntries);
            }
            
            if (entriesToProcess.length === 0) {
                throw new Error(t('bl_backup.keine_gueltigen_block_eintraege_mit'));
            }
            
            const currentDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
            const missing = entriesToProcess.filter(u => !currentDids.has(u.did));
            
            if (missing.length === 0) {
                alert(t('bl_backup.alle_konten_aus_der_import', { count: entriesToProcess.length }));
                log(t('bl_backup.import_abgleich_abgeschlossen_keine_fehl'), 'info');
                return;
            }
            
            const confirmMsg = t('bl_backup.import_enthaelt_konten_davon_fehlen', { count: entriesToProcess.length, count2: missing.length, count3: missing.length });
            if (confirm(confirmMsg)) {
                await startRestoringFlow(missing);
            }
            
        } catch (err) {
            alert(t('bl_backup.fehler_beim_importieren', { error: err.message }));
            log(t('bl_backup.fehler_beim_backup_import', { error: err.message }), 'error');
        } finally {
            DOM.inputImportFile.value = '';
        }
    };
    reader.readAsText(file);
}
