// Whitelist und Smart-Whitelist.
import { renderBlocklist, updateStats } from '../blocklist/blocklist-view.js';
import { ghostsState } from '../ghosts/ghosts-state.js';
import { listsState } from '../lists/lists-state.js';
import { overlapState } from '../overlap/overlap-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { resolveHandleOrDid } from '../../shared/identity.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { saveWhitelist } from '../../shared/whitelist-store.js';
import { t } from '../../shared/i18n.js';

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
        alert(t('whitelist.deine_whitelist_ist_aktuell_leer'));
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
    log(t('whitelist.whitelist_mit_konten_erfolgreich_als', { count: dataToExport.length }), 'success');
}
function exportWhitelistCsv() {
    if (state.whitelist.size === 0) {
        alert(t('whitelist.deine_whitelist_ist_aktuell_leer'));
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
    log(t('whitelist.whitelist_mit_konten_erfolgreich_als_2', { size: state.whitelist.size }), 'success');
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
                    throw new Error(t('whitelist.ungueltiges_format_das_json_muss'));
                }
            } else if (file.name.endsWith('.csv')) {
                const lines = content.split('\n');
                importedDids = lines
                    .map(line => line.trim())
                    .filter(line => line.startsWith('did:'));
            }
            
            if (importedDids.length === 0) {
                alert(t('whitelist.keine_gueltigen_dids_im_importierten'));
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
                log(t('whitelist.neue_konten_erfolgreich_in_die', { addedCount, size: state.whitelist.size }), 'success');
                alert(t('whitelist.konten_erfolgreich_importiert', { addedCount }));
            } else {
                alert(t('whitelist.alle_dids_aus_der_datei'));
            }
        } catch (err) {
            log(t('whitelist.fehler_beim_importieren_der_whitelist', { error: err.message }), 'error');
            alert(t('whitelist.importfehler', { error: err.message }));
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
        
        log(t('whitelist.account_zur_whitelist_hinzugefuegt', { handle }), 'success');
        DOM.inputWhitelistActor.value = '';
        renderWhitelist();
        renderBlocklist();
        
    } catch (err) {
        log(t('whitelist.fehler_beim_hinzufuegen_zur_whitelist', { error: getErrorMessage(err) }), 'error');
        alert(t('whitelist.fehler', { error: getErrorMessage(err) }));
    }
}
function removeFromWhitelist(did) {
    if (!state.session) return;
    
    state.whitelist.delete(did);
    saveWhitelist();
    log(t('whitelist.account_von_whitelist_entfernt'), 'info');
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
                     overlapState.followers.find(u => u.did === did) || 
                     ghostsState.followers.find(u => u.did === did) ||
                     listsState.members.find(u => u.did === did);
                     
        if (user) handle = user.handle;
        else if (did === 'did:plc:protected1') handle = 'protected-user.bsky.social';
        
        item.innerHTML = html`
            <div class="whitelist-item-details">
                <span class="whitelist-item-handle">@${handle}</span>
                <span class="whitelist-item-did">${did}</span>
            </div>
            <button type="button" class="btn btn-small btn-danger-action btn-remove-whitelist" data-did="${did}">${t('whitelist.schutz_aufheben')}</button>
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
        log(t('whitelist.account_geschuetzt_whitelist', { handle }), 'success');
        renderWhitelist();
        updateStats();
        renderBlocklist();
    }
}
async function generateSmartWhitelist() {
    DOM.btnGenerateSmartWhitelist.disabled = true;
    DOM.btnGenerateSmartWhitelist.querySelector('.spinner').classList.remove('hidden');
    log(t('whitelist.analysiere_deine_interaktionen_beste_fre'), 'system');
    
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
                log(t('whitelist.rufe_deine_letzten_benachrichtigungen_ab'), 'info');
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
                log(t('whitelist.warnung_benachrichtigungen_konnten_nicht', { error: getErrorMessage(notifErr) }), 'warning');
            }
            
            try {
                log(t('whitelist.scanne_deine_eigenen_beitraege_auf'), 'info');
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
                log(t('whitelist.warnung_eigener_feed_konnte_nicht', { error: getErrorMessage(feedErr) }), 'warning');
            }
            
            interactionScores.forEach((score, did) => {
                if (score >= 2) {
                    suggestedDids.add(did);
                }
            });
        }
        
        log(t('whitelist.smart_whitelist_aktive_gespraechspartner', { size: suggestedDids.size }), 'info');
        
        let addedCount = 0;
        suggestedDids.forEach(did => {
            if (!state.whitelist.has(did) && did !== state.session.did) {
                state.whitelist.add(did);
                addedCount++;
            }
        });
        
        if (addedCount > 0) {
            saveWhitelist();
            log(t('whitelist.neue_aktive_kontakte_beste_freunde', { addedCount }), 'success');
            renderWhitelist();
            renderBlocklist();
            alert(t('whitelist.smart_whitelist_neue_aktive_gespraechspa', { addedCount }));
        } else {
            log(t('whitelist.keine_neuen_gespraechspartner_gefunden_d'), 'info');
            alert(t('whitelist.smart_whitelist_deine_aktiven_kontakte'));
        }
        
    } catch (err) {
        log(t('whitelist.fehler_bei_smart_whitelist_erstellung', { error: getErrorMessage(err) }), 'error');
        alert(t('whitelist.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnGenerateSmartWhitelist.disabled = false;
        DOM.btnGenerateSmartWhitelist.querySelector('.spinner').classList.add('hidden');
    }
}