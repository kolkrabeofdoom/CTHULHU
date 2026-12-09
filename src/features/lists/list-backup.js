// Listen-Manager: Export, Import und Wiederherstellen von Listen.
import { fetchMyLists } from './list-loading.js';
import { addListItems, apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export function exportListJSON() {
    const listUri = DOM.selectUserListsPrimary.value;
    if (!listUri || state.selectedListMembers.length === 0) {
        alert(t('lists_backup.keine_mitglieder_geladen_oder_keine'));
        return;
    }
    
    const selectedList = state.userLists.find(l => l.uri === listUri);
    const listName = selectedList ? selectedList.name : 'liste';
    
    const dataToExport = state.selectedListMembers.map(m => ({
        did: m.did,
        handle: m.handle,
        displayName: m.displayName
    }));
    
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().split('T')[0];
    
    a.href = url;
    a.download = `bluesky-list-${listName}-${date}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    log(t('lists_backup.liste_mit_mitgliedern_erfolgreich_als', { listName, count: dataToExport.length }), 'success');
}
export function exportListCSV() {
    const listUri = DOM.selectUserListsPrimary.value;
    if (!listUri || state.selectedListMembers.length === 0) {
        alert(t('lists_backup.keine_mitglieder_geladen_oder_keine'));
        return;
    }
    
    const selectedList = state.userLists.find(l => l.uri === listUri);
    const listName = selectedList ? selectedList.name : 'liste';
    
    let csvContent = 'did,handle,displayName\n';
    state.selectedListMembers.forEach(m => {
        const did = m.did || '';
        const handle = m.handle || '';
        const displayName = (m.displayName || '').replace(/"/g, '""');
        csvContent += `"${did}","${handle}","${displayName}"\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().split('T')[0];
    
    a.href = url;
    a.download = `bluesky-list-${listName}-${date}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    log(t('lists_backup.liste_mit_mitgliedern_erfolgreich_als_2', { listName, count: state.selectedListMembers.length }), 'success');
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
                did: u.did || '',
                handle: u.handle || '',
                displayName: u.displayName || u.handle || ''
            }))
            .filter(u => u.did || u.handle);
    } else if (format === 'csv') {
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
    return validEntries;
}
export async function executeImportFlow(validEntries, defaultListName) {
    if (validEntries.length === 0) {
        throw new Error(t('lists_backup.keine_gueltigen_accounts_im_backup'));
    }
    
    let resolvedCount = 0;
    let resolveFailedCount = 0;
    const entriesToProcess = [];
    const isMock = state.session && state.session.did === 'did:plc:testuser123';
    
    if (validEntries.some(e => !e.did)) {
        log(t('lists_backup.einige_eintraege_haben_keine_did'), 'system');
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
                        log(t('lists_backup.konnte_handle_nicht_aufloesen', { handle: entry.handle, error: getErrorMessage(err) }), 'warning');
                        resolveFailedCount++;
                    }
                }
            } else if (entry.did) {
                entriesToProcess.push(entry);
            }
        }
        log(t('lists_backup.handle_aufloesung_abgeschlossen_erfolgre', { resolvedCount, resolveFailedCount }), 'info');
    } else {
        entriesToProcess.push(...validEntries);
    }
    
    if (entriesToProcess.length === 0) {
        throw new Error(t('lists_backup.keine_gueltigen_eintraege_mit_aufloesbar'));
    }
    
    // Check Vampirpflock protection for imported items
    let protectedCount = 0;
    const itemsToVerifyProtection = entriesToProcess.map(e => {
        let relation = 'none';
        if (state.myFollows.has(e.did) && state.myFollowers.has(e.did)) relation = 'mutual';
        else if (state.myFollows.has(e.did)) relation = 'following';
        else if (state.myFollowers.has(e.did)) relation = 'follower';
        
        const isProtected = state.whitelist.has(e.did) || relation === 'mutual' || relation === 'following';
        if (isProtected) protectedCount++;
        return { ...e, isProtected };
    });

    if (protectedCount > 0) {
        log(t('lists_backup.vampirpflock_schutz_geschuetzte_accounts', { protectedCount }), 'warning');
    }

    // Populate Modal Options
    DOM.importExistingListSelect.innerHTML = '';
    const myOwnLists = state.userLists.filter(l => l.uri.includes(state.session.did));
    if (myOwnLists.length === 0) {
        DOM.importModeMerge.disabled = true;
        const opt = document.createElement('option');
        opt.value = "";
        opt.textContent = t('lists_backup.keine_eigenen_listen_vorhanden');
        DOM.importExistingListSelect.appendChild(opt);
        DOM.importModeNew.checked = true;
        DOM.importNewNameContainer.classList.remove('hidden');
        DOM.importExistingContainer.classList.add('hidden');
    } else {
        DOM.importModeMerge.disabled = false;
        myOwnLists.forEach(l => {
            const opt = document.createElement('option');
            opt.value = l.uri;
            opt.textContent = l.name;
            DOM.importExistingListSelect.appendChild(opt);
        });
    }
    
    DOM.importNewListName.value = defaultListName || t('lists_backup.importierte_liste');
    
    // Show Modal and wait for confirm/cancel
    const result = await new Promise((resolve) => {
        const onConfirm = () => {
            const mode = DOM.importModeNew.checked ? 'new' : 'merge';
            if (mode === 'new') {
                const newName = DOM.importNewListName.value.trim();
                if (!newName) {
                    alert(t('lists_backup.bitte_gib_einen_namen_fuer'));
                    return;
                }
                cleanup();
                resolve({ mode: 'new', name: newName });
            } else {
                const listUri = DOM.importExistingListSelect.value;
                if (!listUri) {
                    alert(t('lists_backup.bitte_waehle_eine_liste_aus'));
                    return;
                }
                cleanup();
                resolve({ mode: 'merge', uri: listUri });
            }
        };
        
        const onCancel = () => {
            cleanup();
            resolve(null);
        };
        
        const cleanup = () => {
            DOM.btnModalConfirm.removeEventListener('click', onConfirm);
            DOM.btnModalCancel.removeEventListener('click', onCancel);
            DOM.listImportModal.classList.add('hidden');
        };
        
        DOM.btnModalConfirm.addEventListener('click', onConfirm);
        DOM.btnModalCancel.addEventListener('click', onCancel);
        DOM.listImportModal.classList.remove('hidden');
    });
    
    if (!result) {
        log(t('lists_backup.import_abgebrochen_durch_den_benutzer'), 'warning');
        return;
    }
    
    let listUri = '';
    let listName = '';
    let existingDids = new Set();
    
    const isModlistPurpose = DOM.importNewListPurpose.value === 'app.bsky.graph.defs#modlist';
    let entriesToImport = [...itemsToVerifyProtection];
    if (protectedCount > 0 && isModlistPurpose) {
        if (!confirm(t('lists_backup.achtung_die_liste_enthaelt_geschuetzte', { protectedCount }))) {
            entriesToImport = itemsToVerifyProtection.filter(e => !e.isProtected);
            log(t('lists_backup.geschuetzte_profile_aus_importliste_entf'), 'info');
        }
    }
    
    if (result.mode === 'new') {
        listName = result.name;
        const purpose = DOM.importNewListPurpose.value;
        log(t('lists_backup.erstelle_neue_liste_mit_mitgliedern', { listName, count: entriesToImport.length }), 'system');
        
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            log(`[Mock] Liste "${listName}" erfolgreich erstellt.`, 'success');
            alert(`[Mock] Liste "${listName}" wurde erfolgreich mit ${entriesToImport.length} Mitgliedern erstellt!`);
            fetchMyLists();
            return;
        } else {
            const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.list',
                    record: {
                        $type: 'app.bsky.graph.list',
                        name: listName,
                        purpose: purpose,
                        description: t('lists_backup.importiert_mit_c_t_h'),
                        createdAt: new Date().toISOString()
                    }
                })
            });
            listUri = createListRes.uri;
            log(t('lists_backup.neue_liste_erstellt_fuege_mitglieder', { listUri }), 'info');
        }
    } else {
        listUri = result.uri;
        const foundList = state.userLists.find(l => l.uri === listUri);
        listName = foundList ? foundList.name : t('lists_backup.bestehende_liste');
        const isList2Mod = foundList && foundList.purpose === 'app.bsky.graph.defs#modlist';
        
        if (protectedCount > 0 && isList2Mod) {
            if (!confirm(t('lists_backup.achtung_du_importierst_in_eine', { protectedCount }))) {
                entriesToImport = itemsToVerifyProtection.filter(e => !e.isProtected);
                log(t('lists_backup.geschuetzte_profile_aus_importliste_entf'), 'info');
            }
        }
        
        log(t('lists_backup.fuehre_backup_import_mit_bestehender', { listName }), 'system');
        
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            log(`[Mock] ${entriesToImport.length} Konten mit Liste "${listName}" zusammengeführt.`, 'success');
            alert(`[Mock] ${entriesToImport.length} Konten wurden erfolgreich mit der Liste "${listName}" zusammengeführt!`);
            return;
        }
        
        log(t('lists_backup.lese_bestehende_mitglieder_ein_um'), 'info');
        try {
            let cursor = '';
            do {
                let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(listUri)}&limit=100`;
                if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
                const getRes = await apiFetch(url);
                if (getRes.items) {
                    getRes.items.forEach(it => existingDids.add(it.subject.did));
                }
                cursor = getRes.cursor;
            } while (cursor);
        } catch (getErr) {
            log(t('lists_backup.konnte_bestehende_mitglieder_nicht_laden', { error: getErrorMessage(getErr) }), 'warning');
        }
    }
    
    const toAdd = entriesToImport.filter(e => !existingDids.has(e.did));
    if (toAdd.length === 0) {
        log(t('lists_backup.alle_konten_aus_dem_backup'), 'info');
        alert(t('lists_backup.alle_konten_aus_dem_backup'));
        return;
    }
    
    log(t('lists_backup.fuege_konten_zu_hinzu', { count: toAdd.length, listName }), 'info');
    
    const successCount = await addListItems(listUri, toAdd, { continueOnError: true });
    
    log(t('lists_backup.import_erfolgreich_beendet_von_konten', { successCount, count: toAdd.length }), 'success');
    alert(t('lists_backup.konten_wurden_erfolgreich_der_liste', { successCount, listName }));
    fetchMyLists();
}
export async function handleListImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (evt) => {
        try {
            const content = evt.target.result;
            let format = 'txt';
            if (file.name.endsWith('.json')) format = 'json';
            else if (file.name.endsWith('.csv')) format = 'csv';
            
            const validEntries = parseListContent(content, format);
            log(t('lists_backup.backup_geladen_eintraege_gefunden', { count: validEntries.length }), 'info');
            
            const defaultListName = file.name.split('.')[0].replace(/-/g, ' ');
            await executeImportFlow(validEntries, defaultListName);
            
        } catch (err) {
            alert(t('lists_backup.fehler_beim_importieren', { error: err.message }));
            log(t('lists_backup.fehler_beim_listen_backup_import', { error: err.message }), 'error');
        } finally {
            DOM.inputListsImportFile.value = '';
        }
    };
    reader.readAsText(file);
}
