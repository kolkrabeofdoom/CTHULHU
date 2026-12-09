// Block-Entferner: Laden, Auswahl, Entblocken, Mute-Umwandlung, Backup.
import { generateBlocklistChart } from './chart.js';
import { addActionToHistory } from '../history/history.js';
import { batchSafety } from '../safety/safety-ui.js';
import { toggleWhitelist } from '../whitelist/whitelist.js';
import { apiFetch, getErrorMessage, parseRkey } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';

// Update global stats display
export function updateStats() {
    state.stats.total = state.blockedUsers.length;
    state.stats.selected = state.blockedUsers.filter(u => u.selected && u.status !== 'unblocked').length;
    state.stats.success = state.blockedUsers.filter(u => u.status === 'unblocked').length;
    state.stats.error = state.blockedUsers.filter(u => u.status === 'error').length;
    
    DOM.statTotal.textContent = state.stats.total;
    DOM.statSelected.textContent = state.stats.selected;
    DOM.statSuccess.textContent = state.stats.success;
    DOM.statError.textContent = state.stats.error;
    
    // Update progress bar
    if (state.isProcessing) {
        const processed = state.stats.success + state.stats.error;
        const totalToProcess = processed + state.queue.length;
        const percentage = totalToProcess > 0 ? (processed / totalToProcess) * 100 : 0;
        
        DOM.progressBar.style.width = `${percentage}%`;
        DOM.progressText.textContent = `Verarbeitet: ${processed} / ${totalToProcess} (${Math.round(percentage)}%)`;
    }
}
// Render the block list grid
export function renderBlocklist() {
    const query = DOM.searchInput.value.toLowerCase().trim();
    const showOnlyInactive = DOM.chkFilterInactive.checked;
    DOM.blockListGrid.innerHTML = '';
    
    const filtered = state.blockedUsers.filter(user => {
        const handleMatch = user.handle.toLowerCase().includes(query);
        const nameMatch = (user.displayName || '').toLowerCase().includes(query);
        if (!(handleMatch || nameMatch)) return false;
        
        if (showOnlyInactive) {
            const isInvalid = user.handle === 'handle.invalid' || !user.displayName || user.handle.toLowerCase().includes('invalid');
            return isInvalid;
        }
        return true;
    });
    
    // Sort blocklist
    const sortVal = DOM.selectSort.value;
    filtered.sort((a, b) => {
        if (sortVal === 'date-desc') {
            const dateA = a.indexedAt ? new Date(a.indexedAt) : new Date(0);
            const dateB = b.indexedAt ? new Date(b.indexedAt) : new Date(0);
            return dateB - dateA;
        } else if (sortVal === 'date-asc') {
            const dateA = a.indexedAt ? new Date(a.indexedAt) : new Date(0);
            const dateB = b.indexedAt ? new Date(b.indexedAt) : new Date(0);
            return dateA - dateB;
        } else if (sortVal === 'name-asc') {
            const nameA = (a.displayName || a.handle).toLowerCase();
            const nameB = (b.displayName || b.handle).toLowerCase();
            return nameA.localeCompare(nameB);
        } else if (sortVal === 'name-desc') {
            const nameA = (a.displayName || a.handle).toLowerCase();
            const nameB = (b.displayName || b.handle).toLowerCase();
            return nameB.localeCompare(nameA);
        }
        return 0;
    });
    
    DOM.visibleCountBadge.textContent = `${filtered.length} von ${state.blockedUsers.length} geladen`;
    
    if (filtered.length === 0) {
        DOM.blockListGrid.classList.add('hidden');
        if (state.blockedUsers.length > 0) {
            // Searched but no results
            DOM.emptyBlocks.classList.remove('hidden');
            DOM.emptyBlocks.querySelector('p').textContent = 'Keine Konten entsprechen deiner Suche.';
        } else {
            // Truly empty blocklist
            DOM.emptyBlocks.classList.remove('hidden');
            DOM.emptyBlocks.querySelector('p').textContent = 'Keine blockierten Konten gefunden!';
        }
        return;
    }
    
    DOM.emptyBlocks.classList.add('hidden');
    DOM.blockListGrid.classList.remove('hidden');
    
    filtered.forEach(user => {
        const isPhantom = !state.repoRkeys.has(user.rkey);
        const isWhitelisted = state.whitelist && state.whitelist.has(user.did);
        const card = document.createElement('div');
        card.className = `block-item fade-in ${user.status} ${isPhantom ? 'phantom' : ''} ${isWhitelisted ? 'whitelisted' : ''}`;
        card.id = `block-card-${user.did.replace(':', '_')}`;
        
        // Selection is reviewed against the action-specific policy in the shared preview.
        const isInteractive = user.status === 'blocked' && !state.isProcessing;
        const disabledAttr = isInteractive ? '' : 'disabled';
        
        let statusLabel = 'Blockiert';
        let badgeClass = 'block-status-badge';
        if (user.status === 'processing') statusLabel = 'Löst...';
        if (user.status === 'unblocked') statusLabel = 'Entfernt';
        if (user.status === 'error') statusLabel = 'Fehler';
        if (user.status === 'blocked') {
            if (isWhitelisted) {
                statusLabel = '🛡️ Geschützt';
                badgeClass = 'block-status-badge protected';
            } else if (isPhantom) {
                statusLabel = '👻 Phantom';
                badgeClass = 'block-status-badge phantom';
            }
        }
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        const blockDate = user.indexedAt ? new Date(user.indexedAt).toLocaleString('de-DE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }) : 'Unbekannt';
            
        card.innerHTML = html`
            <label class="checkbox-container">
                <input type="checkbox" ${user.selected ? 'checked' : ''} ${disabledAttr} data-did="${user.did}">
                <span class="checkmark"></span>
            </label>
            ${avatarEl}
            <div class="block-user-details">
                <div class="block-name" title="${user.displayName || user.handle}">${user.displayName || user.handle}</div>
                <div class="block-handle">
                    <a href="https://bsky.app/profile/${user.handle}" target="_blank" rel="noopener noreferrer">@${user.handle}</a>
                </div>
                <div class="block-date" style="font-size: 0.7rem; color: var(--text-muted); margin-top: 2px;">Blockiert am ${blockDate}</div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
                <button type="button" class="btn-whitelist-toggle ${isWhitelisted ? 'active' : ''}" data-did="${user.did}" title="${isWhitelisted ? 'Schutz aufheben (Whitelist)' : 'Schutz aktivieren (Whitelist)'}" ${state.isProcessing ? 'disabled' : ''}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="${isWhitelisted ? '#60a5fa' : 'none'}" stroke="${isWhitelisted ? '#60a5fa' : 'currentColor'}" stroke-width="2" style="vertical-align: middle;">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                    </svg>
                </button>
                <span class="${badgeClass}">${statusLabel}</span>
            </div>
        `;
        
        // Event listener for checkbox
        const checkbox = card.querySelector('input[type="checkbox"]');
        if (isInteractive) {
            checkbox.addEventListener('change', (e) => {
                user.selected = e.target.checked;
                updateStats();
            });
        }

        // Event listener for whitelist toggle
        const whitelistToggleBtn = card.querySelector('.btn-whitelist-toggle');
        if (whitelistToggleBtn) {
            whitelistToggleBtn.addEventListener('click', () => {
                if (state.isProcessing) return;
                toggleWhitelist(user.did, user.handle);
            });
        }
        
        DOM.blockListGrid.appendChild(card);
    });
}
// Handle action buttons disabled state
function setActionButtonsDisabled(disabled) {
    DOM.btnSelectAll.disabled = disabled;
    DOM.btnSelect24h.disabled = disabled;
    DOM.btnSelect48h.disabled = disabled;
    DOM.btnSelectPhantoms.disabled = disabled;
    DOM.btnSelectCustom.disabled = disabled;
    DOM.inputCustomTime.disabled = disabled;
    DOM.selectCustomUnit.disabled = disabled;
    DOM.btnDeselectAll.disabled = disabled;
    DOM.btnUnblockSelected.disabled = disabled;
    DOM.btnUnblockAll.disabled = disabled;
    DOM.btnMuteSelected.disabled = disabled;
    DOM.btnCleanInactives.disabled = disabled;
    DOM.searchInput.disabled = disabled;
    DOM.selectSort.disabled = disabled;
    DOM.chkFilterInactive.disabled = disabled;
    DOM.btnRescan.disabled = disabled;
    DOM.btnExportJson.disabled = disabled;
    DOM.btnExportCsv.disabled = disabled;
    DOM.btnImportJson.disabled = disabled;
    DOM.btnExportList.disabled = disabled;
    DOM.btnImportList.disabled = disabled;
    DOM.chkDryRun.disabled = disabled;
    
    // Also disable individual checkboxes in DOM
    const checkboxes = DOM.blockListGrid.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(cb => cb.disabled = disabled);
}
// Fetch all existing block rkeys in the repo to identify phantom blocks
async function fetchRepoBlockRkeys() {
    state.repoRkeys = new Set();
    let cursor = '';
    let pageCount = 1;
    
    try {
        do {
            let url = `${state.session.serverUrl}/xrpc/com.atproto.repo.listRecords?repo=${state.session.did}&collection=app.bsky.graph.block&limit=100`;
            if (cursor) {
                url += `&cursor=${encodeURIComponent(cursor)}`;
            }
            
            const data = await apiFetch(url);
            const records = data.records || [];
            
            records.forEach(r => {
                const rkey = r.uri.split('/').pop();
                state.repoRkeys.add(rkey);
            });
            
            cursor = data.cursor;
            pageCount++;
            
            if (pageCount > 150) break; // safety break
            
        } while (cursor);
        
        log(`Repository-Abgleich abgeschlossen. ${state.repoRkeys.size} aktive Block-Einträge im Repo gefunden.`, 'info');
    } catch (err) {
        log(`Warnung beim Repository-Abgleich: ${getErrorMessage(err)}. Einige Blocks könnten unvollständig gelöscht werden.`, 'warning');
    }
}
// --- FETCH BLOCKS ---
export async function fetchAllBlocks() {
    DOM.loadingBlocks.classList.remove('hidden');
    DOM.emptyBlocks.classList.add('hidden');
    DOM.blockListGrid.classList.add('hidden');
    setActionButtonsDisabled(true);
    
    state.blockedUsers = [];
    updateStats();
    
    log('Rufe blockierte Konten ab...', 'system');
    
    let cursor = '';
    let pageCount = 1;
    
    try {
        state.abortController = new AbortController();
        
        do {
            DOM.loadingCursorText.textContent = `Hole Seite ${pageCount}...`;
            let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getBlocks?limit=100`;
            if (cursor) {
                url += `&cursor=${encodeURIComponent(cursor)}`;
            }
            
            const data = await apiFetch(url);
            const blocks = data.blocks || [];
            
            log(`Seite ${pageCount}: ${blocks.length} Block(s) geladen.`, 'info');
            
            blocks.forEach(block => {
                const rkey = parseRkey(block.viewer?.blocking);
                state.blockedUsers.push({
                    did: block.did,
                    handle: block.handle,
                    displayName: block.displayName || block.handle,
                    avatar: block.avatar || '',
                    rkey: rkey,
                    indexedAt: block.indexedAt, // Save the timestamp!
                    status: 'blocked',
                    selected: false // Default to unselected
                });
            });
            
            cursor = data.cursor;
            pageCount++;
            
            // Safety break just in case
            if (pageCount > 100) {
                log('Warnung: Zu viele Block-Seiten geladen. Suche wurde abgebrochen.', 'warning');
                break;
            }
            
        } while (cursor);
        
        log(`Blockliste vollständig geladen. Gesamt: ${state.blockedUsers.length} blockierte Konten.`, 'success');
        
        DOM.loadingCursorText.textContent = `Gleiche Repository ab (Suche nach Phantom-Blocks)...`;
        await fetchRepoBlockRkeys();
        
    } catch (err) {
        log(`Fehler beim Laden der Blockliste: ${getErrorMessage(err)}`, 'error');
    } finally {
        DOM.loadingBlocks.classList.add('hidden');
        state.abortController = null;
        updateStats();
        renderBlocklist();
        if (DOM.analysisContent && !DOM.analysisContent.classList.contains('hidden')) {
            generateBlocklistChart();
        }
        setActionButtonsDisabled(false);
    }
}
// --- SEARCH & SELECTION CONTROLS ---

DOM.searchInput.addEventListener('input', () => {
    renderBlocklist();
});
DOM.selectSort.addEventListener('change', () => {
    renderBlocklist();
});
DOM.chkFilterInactive.addEventListener('change', () => {
    renderBlocklist();
});
DOM.chkDryRun.addEventListener('change', () => {
    state.isDryRun = DOM.chkDryRun.checked;
    if (state.isDryRun) {
        log('Simulationsmodus (Dry-Run) aktiviert. Schreibzugriffe werden nur simuliert.', 'warning');
    } else {
        log('Simulationsmodus deaktiviert. Aktionen werden direkt ausgeführt.', 'info');
    }
});
DOM.btnSelectAll.addEventListener('click', () => {
    // Select all visible (filtered) accounts, skipping whitelisted
    const query = DOM.searchInput.value.toLowerCase().trim();
    const showOnlyInactive = DOM.chkFilterInactive.checked;
    let count = 0;
    state.blockedUsers.forEach(user => {
        const isWhitelisted = state.whitelist && state.whitelist.has(user.did);
        if (isWhitelisted) {
            user.selected = false;
            return;
        }
        if (user.status === 'blocked') {
            const handleMatch = user.handle.toLowerCase().includes(query);
            const nameMatch = (user.displayName || '').toLowerCase().includes(query);
            if (handleMatch || nameMatch) {
                if (showOnlyInactive) {
                    const isInvalid = user.handle === 'handle.invalid' || !user.displayName || user.handle.toLowerCase().includes('invalid');
                    if (isInvalid) {
                        user.selected = true;
                        count++;
                    } else {
                        user.selected = false;
                    }
                } else {
                    user.selected = true;
                    count++;
                }
            }
        }
    });
    updateStats();
    renderBlocklist();
    log(`Alle angezeigten Konten markiert (${count} markiert, geschützte übersprungen).`, 'info');
});
DOM.btnSelect24h.addEventListener('click', () => selectBlocksByTimeframe(24));
DOM.btnSelect48h.addEventListener('click', () => selectBlocksByTimeframe(48));
DOM.btnSelectPhantoms.addEventListener('click', () => {
    let count = 0;
    state.blockedUsers.forEach(user => {
        const isPhantom = !state.repoRkeys.has(user.rkey);
        const isWhitelisted = state.whitelist && state.whitelist.has(user.did);
        if (user.status === 'blocked' && isPhantom && !isWhitelisted) {
            user.selected = true;
            count++;
        } else {
            user.selected = false;
        }
    });
    updateStats();
    renderBlocklist();
    log(`Es wurden ${count} Phantom-Blocks ausgewählt (geschützte übersprungen).`, 'info');
});
DOM.btnSelectCustom.addEventListener('click', () => {
    const value = parseInt(DOM.inputCustomTime.value, 10);
    const unit = DOM.selectCustomUnit.value;
    if (isNaN(value) || value <= 0) {
        alert('Bitte gib eine gültige Zahl ein.');
        return;
    }
    const hours = unit === 'h' ? value : value * 24;
    selectBlocksByTimeframe(hours);
});
function selectBlocksByTimeframe(hours) {
    const now = new Date();
    let count = 0;
    state.blockedUsers.forEach(user => {
        const isWhitelisted = state.whitelist && state.whitelist.has(user.did);
        if (isWhitelisted) {
            user.selected = false;
            return;
        }
        if (user.status === 'blocked' && user.indexedAt) {
            const blockTime = new Date(user.indexedAt);
            const diffHours = (now - blockTime) / (1000 * 60 * 60);
            if (diffHours <= hours) {
                user.selected = true;
                count++;
            } else {
                user.selected = false;
            }
        } else {
            user.selected = false;
        }
    });
    updateStats();
    renderBlocklist();
    
    let timeText = '';
    if (hours % 24 === 0) {
        const days = hours / 24;
        timeText = days === 1 ? 'letzten 24 Stunden (1 Tag)' : `letzten ${days} Tagen`;
    } else {
        timeText = hours === 1 ? 'letzten Stunde' : `letzten ${hours} Stunden`;
    }
    log(`Es wurden ${count} Konten aus den ${timeText} ausgewählt (geschützte übersprungen).`, 'info');
}
DOM.btnDeselectAll.addEventListener('click', () => {
    state.blockedUsers.forEach(user => {
        user.selected = false;
    });
    updateStats();
    renderBlocklist();
    log('Auswahl vollständig aufgehoben.', 'info');
});
// --- UNBLOCK EXECUTION ---

DOM.btnUnblockSelected.addEventListener('click', () => {
    const listToUnblock = state.blockedUsers.filter(u => u.selected && u.status !== 'unblocked');
    if (listToUnblock.length === 0) {
        alert('Bitte wähle mindestens ein Konto aus der Liste aus!');
        return;
    }
    startUnblockingFlow(listToUnblock);
});
DOM.btnUnblockAll.addEventListener('click', () => {
    startUnblockingFlow(state.blockedUsers.filter(u => u.status !== 'unblocked'));
});
DOM.btnMuteSelected.addEventListener('click', () => {
    const listToMute = state.blockedUsers.filter(u => u.selected && u.status !== 'unblocked');
    if (listToMute.length === 0) {
        alert('Bitte wähle mindestens ein Konto aus der Liste aus!');
        return;
    }
    
    startMutingFlow(listToMute);
});
// Start the muting flow (convert blocks to mute)
function startMutingFlow(users) {
    return batchSafety.preview('convert', users);
}

// Start the unblocking flow
function startUnblockingFlow(users) {
    return batchSafety.preview('unblock', users);
}
// Process the unblocking queue in batches (concurrency of 3-5 requests)
async function processQueue() {
    const CONCURRENCY = 4; // Number of concurrent requests
    const THROTTLE_DELAY = 100; // ms delay between requests to be rate-limit safe
    
    const workers = [];
    
    const worker = async () => {
        while (state.queue.length > 0 && state.isProcessing && !state.isPaused) {
            const currentDid = state.queue.shift();
            if (!currentDid) continue;
            
            const user = state.blockedUsers.find(u => u.did === currentDid);
            if (!user) continue;
            
            // Set individual status to processing
            user.status = 'processing';
            updateUserCardUI(user);
            updateStats();
            
            try {
                // Throttle slightly
                await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                
                if (!state.isProcessing || state.isPaused) {
                    // Push back if cancelled/paused mid-loop
                    state.queue.unshift(currentDid);
                    user.status = 'blocked';
                    updateUserCardUI(user);
                    updateStats();
                    break;
                }
                
                if (state.isDryRun) {
                    user.status = 'unblocked';
                    user.selected = false;
                    const progressText = `[${state.runTotal - state.queue.length}/${state.runTotal}]`;
                    log(`[Dry-Run] ${progressText} Würde @${user.handle} entblocken und verifizieren.`, 'success');
                } else {
                    // Check if it is a phantom block (exists on AppView/Relay but not in PDS repo)
                    const isPhantom = !state.repoRkeys.has(user.rkey);
                    if (isPhantom) {
                        log(`Phantom-Block für @${user.handle} wird materialisiert...`, 'info');
                        await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.putRecord`, {
                            method: 'POST',
                            body: JSON.stringify({
                                repo: state.session.did,
                                collection: 'app.bsky.graph.block',
                                rkey: user.rkey,
                                record: {
                                    $type: 'app.bsky.graph.block',
                                    subject: user.did,
                                    createdAt: new Date().toISOString()
                                }
                            })
                        });
                        // Wait a moment for PDS db indexing/firehose queuing
                        await new Promise(resolve => setTimeout(resolve, 200));
                    }
                    
                    // Execute unblock API call
                    await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.deleteRecord`, {
                        method: 'POST',
                        body: JSON.stringify({
                            repo: state.session.did,
                            collection: 'app.bsky.graph.block',
                            rkey: user.rkey
                        })
                    });
                    
                    // Verification check: Verify on the PDS that the record is really gone!
                    let isDeleted = false;
                    const MAX_RETRIES = 3;
                    for (let retry = 1; retry <= MAX_RETRIES; retry++) {
                        // Wait a moment before checking (250ms, 500ms, 750ms) to allow PDS database indexing
                        await new Promise(resolve => setTimeout(resolve, retry * 250));
                        
                        try {
                            // Try to get the record. If it throws an error (e.g. record not found), then it is successfully deleted.
                            await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.getRecord?repo=${state.session.did}&collection=app.bsky.graph.block&rkey=${user.rkey}`);
                            // If no error is thrown, the record still exists!
                            isDeleted = false;
                        } catch (getErr) {
                            const errStr = getErr.message.toLowerCase();
                            if (errStr.includes('not found') || errStr.includes('could not locate') || errStr.includes('fehler 400') || errStr.includes('fehler 404') || errStr.includes('does not exist')) {
                                isDeleted = true;
                                break; // Successfully verified deletion!
                            } else {
                                // Some other network error, we can log a warning and retry
                                log(`Verifizierungs-Warnung bei @${user.handle} (Versuch ${retry}): ${getErr.message}`, 'warning');
                            }
                        }
                    }
                    
                    if (!isDeleted) {
                        throw new Error('Verifizierung fehlgeschlagen: Der Block-Eintrag existiert nach dem Löschen weiterhin auf dem PDS.');
                    }
                    
                    // Success
                    user.status = 'unblocked';
                    user.selected = false; // clear selection
                    const progressText = `[${state.runTotal - state.queue.length}/${state.runTotal}]`;
                    log(`${progressText} Erfolgreich unblocked und PDS-Löschung verifiziert: @${user.handle}`, 'success');
                }
                
            } catch (err) {
                // Error
                user.status = 'error';
                const progressText = `[${state.runTotal - state.queue.length}/${state.runTotal}]`;
                log(`${progressText} Fehler bei @${user.handle}: ${getErrorMessage(err)}`, 'error');
            }
            
            updateUserCardUI(user);
            updateStats();
        }
    };
    
    // Spawn workers
    for (let i = 0; i < Math.min(CONCURRENCY, state.queue.length); i++) {
        workers.push(worker());
    }
    
    // Wait for all workers to finish
    await Promise.all(workers);
    
    // Check final status
    if (state.queue.length === 0 && state.isProcessing && !state.isPaused) {
        log('Alle unblock-Vorgänge abgeschlossen!', 'success');
        if (state.currentUnblockAction) {
            addActionToHistory('unblock', state.currentUnblockAction.description, state.currentUnblockAction.targets);
            state.currentUnblockAction = null;
        }
        finishUnblockingFlow();
    }
}
// Update specific element in DOM without rebuilding the full grid
function updateUserCardUI(user) {
    const safeId = user.did.replace(':', '_');
    const card = document.getElementById(`block-card-${safeId}`);
    if (card) {
        const isPhantom = !state.repoRkeys.has(user.rkey);
        card.className = `block-item fade-in ${user.status} ${isPhantom ? 'phantom' : ''}`;
        
        const badge = card.querySelector('.block-status-badge');
        if (badge) {
            let statusLabel = 'Blockiert';
            badge.className = 'block-status-badge';
            if (user.status === 'processing') statusLabel = 'Löst...';
            if (user.status === 'unblocked') statusLabel = 'Entfernt';
            if (user.status === 'error') statusLabel = 'Fehler';
            if (user.status === 'blocked' && isPhantom) {
                statusLabel = '👻 Phantom';
                badge.className = 'block-status-badge phantom';
            }
            badge.textContent = statusLabel;
        }
        
        const checkbox = card.querySelector('input[type="checkbox"]');
        if (checkbox) {
            checkbox.checked = user.selected;
            checkbox.disabled = !(!state.isProcessing && user.status === 'blocked');
        }
    }
}
// Complete the unblocking process and restore controls
function finishUnblockingFlow() {
    state.isProcessing = false;
    state.isPaused = false;
    state.queue = [];
    state.abortController = null;
    
    DOM.progressContainer.classList.add('hidden');
    DOM.executionControls.classList.add('hidden');
    DOM.finishedControls.classList.remove('hidden');
    
    setActionButtonsDisabled(false);
    updateStats();
    renderBlocklist();
    
    log('Alle Löschungen wurden erfolgreich auf deinem PDS-Server durchgeführt und verifiziert.', 'success');
    log('⚠️ WICHTIG: Falls dein PDS-Server (z.B. eine eigene PDS-Instanz) verzögert mit dem Bluesky-Relay synchronisiert, kann es eine Weile dauern, bis unblockierte Profile in der offiziellen App (bsky.app) als entblockt angezeigt werden.', 'warning');
}
// Pause Execution
DOM.btnPause.addEventListener('click', () => {
    if (!state.isProcessing || state.isPaused) return;
    
    state.isPaused = true;
    log('Ausführung pausiert. Aktuelle API-Aufrufe werden beendet...', 'warning');
    
    DOM.btnPause.classList.add('hidden');
    DOM.btnResume.classList.remove('hidden');
});
// Resume Execution
DOM.btnResume.addEventListener('click', () => {
    if (!state.isProcessing || !state.isPaused) return;
    
    state.isPaused = false;
    log('Ausführung fortgesetzt...', 'system');
    
    DOM.btnPause.classList.remove('hidden');
    DOM.btnResume.classList.add('hidden');
    
    // Spawn workers again
    if (state.activeWorker) {
        state.activeWorker();
    } else {
        processQueue();
    }
});
// Cancel/Abort Execution
DOM.btnCancel.addEventListener('click', () => {
    const isRestore = (state.activeWorker === processRestoreQueue);
    const confirmMsg = isRestore 
        ? 'Möchtest du den Import-Vorgang abbrechen? Bereits blockierte Profile bleiben blockiert.'
        : 'Möchtest du den gesamten Unblock-Vorgang abbrechen? Bereits aufgehobene Blocks werden nicht wiederhergestellt.';
        
    const confirmCancel = confirm(confirmMsg);
    if (!confirmCancel) return;
    
    if (isRestore) {
        log('Import-Vorgang abgebrochen.', 'warning');
        if (state.abortController) {
            state.abortController.abort();
        }
        state.queue = [];
        state.isProcessing = false;
        DOM.progressContainer.classList.add('hidden');
        DOM.executionControls.classList.add('hidden');
        setActionButtonsDisabled(false);
        
        // Log action in history
        if (state.restoreStats.successfullyBlocked.length > 0) {
            const targets = state.restoreStats.successfullyBlocked.map(u => ({
                did: u.did,
                handle: u.handle,
                rkey: u.rkey
            }));
            const handlesStr = targets.map(t => '@' + t.handle).join(', ');
            addActionToHistory('block', `Blockliste importiert (abgebrochen): Blockiert: ${handlesStr}`, targets);
        }
        
        fetchAllBlocks();
    } else {
        log('Unblock-Vorgang abgebrochen.', 'warning');
        if (state.abortController) {
            state.abortController.abort();
        }
        state.queue = [];
        state.blockedUsers.forEach(u => {
            if (u.status === 'processing') {
                u.status = 'blocked';
            }
        });
        finishUnblockingFlow();
    }
});
// Clear Logs Console
DOM.btnClearLogs.addEventListener('click', () => {
    DOM.logTerminal.innerHTML = html`<div class="log-entry system">[System] Protokoll geleert.</div>`;
});
// JSON Backup Export
DOM.btnExportJson.addEventListener('click', () => {
    if (state.blockedUsers.length === 0) {
        alert('Keine blockierten Konten zum Exportieren vorhanden.');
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
    
    log(`Blockliste mit ${dataToExport.length} Konten erfolgreich exportiert.`, 'success');
});
// CSV Backup Export
DOM.btnExportCsv.addEventListener('click', () => {
    if (state.blockedUsers.length === 0) {
        alert('Keine blockierten Konten zum Exportieren vorhanden.');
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
    
    log(`Blockliste mit ${state.blockedUsers.length} Konten erfolgreich als CSV exportiert.`, 'success');
});
// JSON Backup Import
DOM.btnImportJson.addEventListener('click', () => {
    DOM.inputImportFile.click();
});
DOM.inputImportFile.addEventListener('change', (e) => {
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
                    throw new Error('Ungültiges Dateiformat. Backup muss ein JSON-Array sein.');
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
                throw new Error('Keine gültigen Block-Einträge im Backup gefunden.');
            }
            
            log(`Backup geladen: ${validEntries.length} Einträge gefunden.`, 'info');
            
            let resolvedCount = 0;
            let resolveFailedCount = 0;
            const entriesToProcess = [];
            const isMock = state.session && state.session.did === 'did:plc:testuser123';
            
            if (validEntries.some(e => !e.did)) {
                log('Einige Einträge haben keine DID. Löse Handles auf...', 'system');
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
                                log(`Konnte Handle @${entry.handle} nicht auflösen: ${getErrorMessage(err)}`, 'warning');
                                resolveFailedCount++;
                            }
                        }
                    } else if (entry.did) {
                        entriesToProcess.push(entry);
                    }
                }
                log(`Handle-Auflösung abgeschlossen: ${resolvedCount} erfolgreich, ${resolveFailedCount} fehlgeschlagen.`, 'info');
            } else {
                entriesToProcess.push(...validEntries);
            }
            
            if (entriesToProcess.length === 0) {
                throw new Error('Keine gültigen Block-Einträge mit auflösbaren DIDs vorhanden.');
            }
            
            const currentDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
            const missing = entriesToProcess.filter(u => !currentDids.has(u.did));
            
            if (missing.length === 0) {
                alert(`Alle ${entriesToProcess.length} Konten aus der Import-Datei sind bereits blockiert! Keine Aktion erforderlich.`);
                log('Import-Abgleich abgeschlossen: Keine fehlenden Blocks gefunden.', 'info');
                return;
            }
            
            const confirmMsg = `Import enthält ${entriesToProcess.length} Konten. Davon fehlen ${missing.length} auf deinem aktuellen Account.\n\nMöchtest du diese ${missing.length} Konten jetzt blockieren?`;
            if (confirm(confirmMsg)) {
                await startRestoringFlow(missing);
            }
            
        } catch (err) {
            alert(`Fehler beim Importieren: ${err.message}`);
            log(`Fehler beim Backup-Import: ${err.message}`, 'error');
        } finally {
            DOM.inputImportFile.value = '';
        }
    };
    reader.readAsText(file);
});
// Start the block restoring flow
// Update restore stats display and progress bar
function updateRestoreStats() {
    if (state.isProcessing) {
        const processed = state.restoreStats.success + state.restoreStats.error;
        const totalToProcess = state.restoreStats.total;
        const percentage = totalToProcess > 0 ? (processed / totalToProcess) * 100 : 0;
        
        DOM.progressBar.style.width = `${percentage}%`;
        DOM.progressText.textContent = `Blockiert: ${processed} / ${totalToProcess} (${Math.round(percentage)}%)`;
    }
}
// Process the block restoration (import) queue
async function processRestoreQueue() {
    const CONCURRENCY = 4;
    const THROTTLE_DELAY = 100;
    const workers = [];
    
    const worker = async () => {
        while (state.queue.length > 0 && state.isProcessing && !state.isPaused) {
            const currentDid = state.queue.shift();
            if (!currentDid) continue;
            
            const user = state.usersToRestore.find(u => u.did === currentDid);
            if (!user) continue;
            
            log(`Blocke ${user.handle || currentDid}...`, 'info');
            
            try {
                await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                
                if (!state.isProcessing || state.isPaused) {
                    state.queue.unshift(currentDid);
                    break;
                }
                
                let newRkey = '';
                if (state.isDryRun) {
                    log(`[Dry-Run] Würde Block für ${user.handle || currentDid} erstellen.`, 'success');
                } else {
                    const resData = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                        method: 'POST',
                        body: JSON.stringify({
                            repo: state.session.did,
                            collection: 'app.bsky.graph.block',
                            record: {
                                $type: 'app.bsky.graph.block',
                                subject: currentDid,
                                createdAt: new Date().toISOString()
                            }
                        })
                    });
                    if (resData && resData.uri) {
                        newRkey = resData.uri.split('/').pop();
                    }
                    log(`Erfolgreich blockiert: ${user.handle || currentDid}`, 'success');
                }
                
                state.restoreStats.success++;
                state.restoreStats.successfullyBlocked.push({
                    did: currentDid,
                    handle: user.handle || currentDid,
                    rkey: newRkey
                });
            } catch (err) {
                state.restoreStats.error++;
                log(`Fehler beim Blockieren von ${user.handle || currentDid}: ${getErrorMessage(err)}`, 'error');
            }
            
            updateRestoreStats();
        }
    };
    
    for (let i = 0; i < Math.min(CONCURRENCY, state.queue.length); i++) {
        workers.push(worker());
    }
    
    await Promise.all(workers);
    
    if (state.queue.length === 0 && state.isProcessing && !state.isPaused) {
        log('Blockliste erfolgreich importiert!', 'success');
        state.isProcessing = false;
        DOM.progressContainer.classList.add('hidden');
        DOM.executionControls.classList.add('hidden');
        setActionButtonsDisabled(false);
        
        // Log action in history
        if (state.restoreStats.successfullyBlocked.length > 0) {
            const targets = state.restoreStats.successfullyBlocked.map(u => ({
                did: u.did,
                handle: u.handle,
                rkey: u.rkey
            }));
            const handlesStr = targets.map(t => '@' + t.handle).join(', ');
            addActionToHistory('block', `Blockliste importiert: Blockiert: ${handlesStr}`, targets);
        }
        
        await fetchAllBlocks();
    }
}
// Start the block restoring (import) flow
export async function startRestoringFlow(usersToRestore) {
    return batchSafety.preview('block', usersToRestore);
}
// Rescan Blocklist Handlers
DOM.btnRescan.addEventListener('click', () => {
    if (state.isProcessing) return;
    fetchAllBlocks();
});
DOM.btnRescanFinished.addEventListener('click', () => {
    if (state.isProcessing) return;
    DOM.finishedControls.classList.add('hidden');
    fetchAllBlocks();
});
// Inactives auto-clean handler
DOM.btnCleanInactives.addEventListener('click', () => {
    const listToClean = state.blockedUsers.filter(u => {
        const isInactive = u.handle === 'handle.invalid' || !u.displayName || u.handle.toLowerCase().includes('invalid');
        const isWhitelisted = state.whitelist.has(u.did);
        return isInactive && u.status !== 'unblocked' && !isWhitelisted;
    });
    
    if (listToClean.length === 0) {
        alert('Keine inaktiven oder gelöschten Accounts zum Bereinigen gefunden (oder alle geschützten wurden übersprungen).');
        return;
    }
    
    const confirmMessage = `Es wurden ${listToClean.length} inaktive oder gelöschte Accounts (z.B. mit 'handle.invalid') gefunden.\n\nMöchtest du diese ${listToClean.length} Blocks jetzt aufheben?`;
    if (confirm(confirmMessage)) {
        startUnblockingFlow(listToClean);
    }
});
// Collapsible Block-Analyse panel toggle
DOM.btnToggleAnalysis.addEventListener('click', () => {
    const isHidden = DOM.analysisContent.classList.toggle('hidden');
    DOM.analysisArrow.style.transform = isHidden ? 'rotate(0deg)' : 'rotate(180deg)';
    if (!isHidden) {
        generateBlocklistChart();
    }
});