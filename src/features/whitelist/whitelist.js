// Whitelist und Smart-Whitelist.
import { renderBlocklist, updateStats } from '../blocklist/blocklist-view.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { resolveHandleOrDid } from '../../shared/identity.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { saveWhitelist } from '../../shared/whitelist-store.js';

// --- 2. WHITELIST LOGIC ---
export function initWhitelistTab() {
    DOM.addWhitelistForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const actor = DOM.inputWhitelistActor.value.trim();
        if (actor) {
            addToWhitelist(actor);
        }
    });
    
    DOM.btnGenerateSmartWhitelist.addEventListener('click', generateSmartWhitelist);
    
    // Backup export & import listeners
    DOM.btnExportWhitelistJson.addEventListener('click', exportWhitelistJson);
    DOM.btnExportWhitelistCsv.addEventListener('click', exportWhitelistCsv);
    DOM.btnImportWhitelist.addEventListener('click', () => DOM.inputWhitelistImport.click());
    DOM.inputWhitelistImport.addEventListener('change', importWhitelistFile);
}
function exportWhitelistJson() {
    if (state.whitelist.size === 0) {
        alert('Deine Whitelist ist aktuell leer.');
        return;
    }
    const dataToExport = Array.from(state.whitelist);
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const handle = state.session ? state.session.handle : 'bluesky';
    a.href = url;
    a.download = `bluesky-whitelist-${handle}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    log(`Whitelist mit ${dataToExport.length} Konten erfolgreich als JSON exportiert.`, 'success');
}
function exportWhitelistCsv() {
    if (state.whitelist.size === 0) {
        alert('Deine Whitelist ist aktuell leer.');
        return;
    }
    const csvContent = 'did\n' + Array.from(state.whitelist).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const handle = state.session ? state.session.handle : 'bluesky';
    a.href = url;
    a.download = `bluesky-whitelist-${handle}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    log(`Whitelist mit ${state.whitelist.size} Konten erfolgreich als CSV exportiert.`, 'success');
}
function importWhitelistFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (event) => {
        try {
            const content = event.target.result.trim();
            let importedDids = [];
            
            if (file.name.endsWith('.json')) {
                const parsed = JSON.parse(content);
                if (Array.isArray(parsed)) {
                    importedDids = parsed.filter(item => typeof item === 'string' && item.startsWith('did:'));
                } else {
                    throw new Error('Ungültiges Format: Das JSON muss ein Array von DIDs sein.');
                }
            } else if (file.name.endsWith('.csv')) {
                const lines = content.split('\n');
                importedDids = lines
                    .map(line => line.trim())
                    .filter(line => line.startsWith('did:'));
            }
            
            if (importedDids.length === 0) {
                alert('Keine gültigen DIDs im importierten Backup gefunden.');
                return;
            }
            
            let addedCount = 0;
            importedDids.forEach(did => {
                if (!state.whitelist.has(did)) {
                    state.whitelist.add(did);
                    addedCount++;
                }
            });
            
            if (addedCount > 0) {
                saveWhitelist();
                renderWhitelist();
                renderBlocklist();
                log(`${addedCount} neue Konten erfolgreich in die Whitelist importiert. Whitelist enthält nun ${state.whitelist.size} Konten.`, 'success');
                alert(`${addedCount} Konten erfolgreich importiert.`);
            } else {
                alert('Alle DIDs aus der Datei befinden sich bereits auf der Whitelist.');
            }
        } catch (err) {
            log(`Fehler beim Importieren der Whitelist: ${err.message}`, 'error');
            alert(`Importfehler: ${err.message}`);
        }
        DOM.inputWhitelistImport.value = '';
    };
    reader.readAsText(file);
}
async function addToWhitelist(actor) {
    if (!state.session) return;
    
    try {
        const isMock = state.session.did === 'did:plc:testuser123';
        let did = actor;
        let handle = actor;
        
        if (isMock) {
            if (!actor.startsWith('did:')) {
                did = 'did:plc:' + actor.split('.')[0];
            }
        } else {
            did = await resolveHandleOrDid(actor);
            const profile = await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.actor.getProfile?actor=${did}`);
            handle = profile.handle;
        }
        
        state.whitelist.add(did);
        saveWhitelist();
        
        log(`Account @${handle} zur Whitelist hinzugefügt.`, 'success');
        DOM.inputWhitelistActor.value = '';
        renderWhitelist();
        renderBlocklist();
        
    } catch (err) {
        log(`Fehler beim Hinzufügen zur Whitelist: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    }
}
function removeFromWhitelist(did) {
    if (!state.session) return;
    
    state.whitelist.delete(did);
    saveWhitelist();
    log(`Account von Whitelist entfernt.`, 'info');
    renderWhitelist();
    renderBlocklist();
}
export function renderWhitelist() {
    DOM.whitelistItemsList.innerHTML = '';
    
    if (!state.whitelist || state.whitelist.size === 0) {
        DOM.whitelistEmptyState.classList.remove('hidden');
        DOM.whitelistItemsList.classList.add('hidden');
        return;
    }
    
    DOM.whitelistEmptyState.classList.add('hidden');
    DOM.whitelistItemsList.classList.remove('hidden');
    
    state.whitelist.forEach(did => {
        const item = document.createElement('div');
        item.className = 'whitelist-item fade-in';
        
        let handle = did;
        const user = state.blockedUsers.find(u => u.did === did) || 
                     state.overlapFollowers.find(u => u.did === did) || 
                     state.ghostFollowers.find(u => u.did === did) ||
                     state.selectedListMembers.find(u => u.did === did);
                     
        if (user) handle = user.handle;
        else if (did === 'did:plc:protected1') handle = 'protected-user.bsky.social';
        
        item.innerHTML = html`
            <div class="whitelist-item-details">
                <span class="whitelist-item-handle">@${handle}</span>
                <span class="whitelist-item-did">${did}</span>
            </div>
            <button type="button" class="btn btn-small btn-danger-action btn-remove-whitelist" data-did="${did}">Schutz aufheben</button>
        `;
        
        item.querySelector('.btn-remove-whitelist').addEventListener('click', () => {
            removeFromWhitelist(did);
        });
        
        DOM.whitelistItemsList.appendChild(item);
    });
}
export function toggleWhitelist(did, handle) {
    if (state.whitelist.has(did)) {
        removeFromWhitelist(did);
    } else {
        state.whitelist.add(did);
        saveWhitelist();
        // Geschützte Konten dürfen nicht ausgewählt bleiben
        const user = state.blockedUsers.find(u => u.did === did);
        if (user) user.selected = false;
        log(`Account @${handle} geschützt (Whitelist).`, 'success');
        renderWhitelist();
        updateStats();
        renderBlocklist();
    }
}
async function generateSmartWhitelist() {
    DOM.btnGenerateSmartWhitelist.disabled = true;
    DOM.btnGenerateSmartWhitelist.querySelector('.spinner').classList.remove('hidden');
    log('Analysiere deine Interaktionen & "Beste Freunde" für die Smart Whitelist...', 'system');
    
    try {
        const isMock = state.session.did === 'did:plc:testuser123';
        const suggestedDids = new Set();
        
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            suggestedDids.add('did:plc:protected1');
            suggestedDids.add('did:plc:regular3');
            suggestedDids.add('did:plc:target2');
        } else {
            const interactionScores = new Map();
            
            try {
                log('Rufe deine letzten Benachrichtigungen ab...', 'info');
                const notifUrl = `${state.session.serverUrl}/xrpc/app.bsky.notification.listNotifications?limit=80`;
                const notifData = await apiFetch(notifUrl);
                const notifications = notifData.notifications || [];
                
                notifications.forEach(n => {
                    if (n.author && n.author.did !== state.session.did) {
                        let score = 1;
                        if (n.reason === 'reply') score = 3;
                        else if (n.reason === 'mention') score = 4;
                        
                        interactionScores.set(n.author.did, (interactionScores.get(n.author.did) || 0) + score);
                    }
                });
            } catch (notifErr) {
                log(`Warnung: Benachrichtigungen konnten nicht analysiert werden (${getErrorMessage(notifErr)})`, 'warning');
            }
            
            try {
                log('Scanne deine eigenen Beiträge auf Gesprächspartner...', 'info');
                const feedRes = await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.feed.getAuthorFeed?actor=${state.session.did}&limit=30`);
                const feed = feedRes.feed || [];
                
                feed.forEach(item => {
                    if (item.reply) {
                        if (item.reply.parent && item.reply.parent.author) {
                            const did = item.reply.parent.author.did;
                            if (did !== state.session.did) {
                                interactionScores.set(did, (interactionScores.get(did) || 0) + 5);
                            }
                        }
                        if (item.reply.root && item.reply.root.author) {
                            const did = item.reply.root.author.did;
                            if (did !== state.session.did) {
                                interactionScores.set(did, (interactionScores.get(did) || 0) + 2);
                            }
                        }
                    }
                });
            } catch (feedErr) {
                log(`Warnung: Eigener Feed konnte nicht analysiert werden (${getErrorMessage(feedErr)})`, 'warning');
            }
            
            interactionScores.forEach((score, did) => {
                if (score >= 2) {
                    suggestedDids.add(did);
                }
            });
        }
        
        log(`Smart Whitelist: ${suggestedDids.size} aktive Gesprächspartner identifiziert.`, 'info');
        
        let addedCount = 0;
        suggestedDids.forEach(did => {
            if (!state.whitelist.has(did) && did !== state.session.did) {
                state.whitelist.add(did);
                addedCount++;
            }
        });
        
        if (addedCount > 0) {
            saveWhitelist();
            log(`${addedCount} neue aktive Kontakte („Beste Freunde“) erfolgreich geschützt!`, 'success');
            renderWhitelist();
            renderBlocklist();
            alert(`Smart Whitelist: ${addedCount} neue aktive Gesprächspartner wurden erfolgreich geschützt!`);
        } else {
            log('Keine neuen Gesprächspartner gefunden, die nicht bereits auf der Whitelist sind.', 'info');
            alert('Smart Whitelist: Deine aktiven Kontakte sind bereits alle geschützt.');
        }
        
    } catch (err) {
        log(`Fehler bei Smart Whitelist Erstellung: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    } finally {
        DOM.btnGenerateSmartWhitelist.disabled = false;
        DOM.btnGenerateSmartWhitelist.querySelector('.spinner').classList.add('hidden');
    }
}