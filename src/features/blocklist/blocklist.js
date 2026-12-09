// Block-Entferner: Verdrahtung der Bedienelemente.
import { addActionToHistory } from '../history/history.js';
import { finishUnblockingFlow, processQueue, processRestoreQueue, selectBlocksByTimeframe, startMutingFlow, startUnblockingFlow } from './blocklist-actions.js';
import { exportBlocksCSV, exportBlocksJSON, handleBlockImport } from './blocklist-backup.js';
import { fetchAllBlocks } from './blocklist-loading.js';
import { renderBlocklist, setActionButtonsDisabled, updateStats } from './blocklist-view.js';
import { generateBlocklistChart } from './chart.js';
import { blocklistState } from './blocklist-state.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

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
        log(t('bl_wiring.simulationsmodus_dry_run_aktiviert_schre'), 'warning');
    } else {
        log(t('bl_wiring.simulationsmodus_deaktiviert_aktionen_we'), 'info');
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
    log(t('bl_wiring.alle_angezeigten_konten_markiert_markier', { count }), 'info');
});
DOM.btnSelect24h.addEventListener('click', () => selectBlocksByTimeframe(24));
DOM.btnSelect48h.addEventListener('click', () => selectBlocksByTimeframe(48));
DOM.btnSelectPhantoms.addEventListener('click', () => {
    let count = 0;
    state.blockedUsers.forEach(user => {
        const isPhantom = !blocklistState.repoRkeys.has(user.rkey);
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
    log(t('bl_wiring.es_wurden_phantom_blocks_ausgewaehlt', { count }), 'info');
});
DOM.btnSelectCustom.addEventListener('click', () => {
    const value = parseInt(DOM.inputCustomTime.value, 10);
    const unit = DOM.selectCustomUnit.value;
    if (isNaN(value) || value <= 0) {
        alert(t('bl_wiring.bitte_gib_eine_gueltige_zahl'));
        return;
    }
    const hours = unit === 'h' ? value : value * 24;
    selectBlocksByTimeframe(hours);
});

DOM.btnDeselectAll.addEventListener('click', () => {
    state.blockedUsers.forEach(user => {
        user.selected = false;
    });
    updateStats();
    renderBlocklist();
    log(t('bl_wiring.auswahl_vollstaendig_aufgehoben'), 'info');
});
// --- UNBLOCK EXECUTION ---

DOM.btnUnblockSelected.addEventListener('click', () => {
    const listToUnblock = state.blockedUsers.filter(u => u.selected && u.status !== 'unblocked');
    if (listToUnblock.length === 0) {
        alert(t('bl_wiring.bitte_waehle_mindestens_ein_konto'));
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
        alert(t('bl_wiring.bitte_waehle_mindestens_ein_konto'));
        return;
    }
    
    startMutingFlow(listToMute);
});

// Pause Execution
DOM.btnPause.addEventListener('click', () => {
    if (!blocklistState.isProcessing || blocklistState.isPaused) return;
    
    blocklistState.isPaused = true;
    log(t('bl_wiring.ausfuehrung_pausiert_aktuelle_api_aufruf'), 'warning');
    
    DOM.btnPause.classList.add('hidden');
    DOM.btnResume.classList.remove('hidden');
});
// Resume Execution
DOM.btnResume.addEventListener('click', () => {
    if (!blocklistState.isProcessing || !blocklistState.isPaused) return;
    
    blocklistState.isPaused = false;
    log(t('bl_wiring.ausfuehrung_fortgesetzt'), 'system');
    
    DOM.btnPause.classList.remove('hidden');
    DOM.btnResume.classList.add('hidden');
    
    // Spawn workers again
    if (blocklistState.activeWorker) {
        blocklistState.activeWorker();
    } else {
        processQueue();
    }
});
// Cancel/Abort Execution
DOM.btnCancel.addEventListener('click', () => {
    const isRestore = (blocklistState.activeWorker === processRestoreQueue);
    const confirmMsg = isRestore 
        ? t('bl_wiring.moechtest_du_den_import_vorgang')
        : t('bl_wiring.moechtest_du_den_gesamten_unblock');
        
    const confirmCancel = confirm(confirmMsg);
    if (!confirmCancel) return;
    
    if (isRestore) {
        log(t('bl_wiring.import_vorgang_abgebrochen'), 'warning');
        if (state.abortController) {
            state.abortController.abort();
        }
        blocklistState.queue = [];
        blocklistState.isProcessing = false;
        DOM.progressContainer.classList.add('hidden');
        DOM.executionControls.classList.add('hidden');
        setActionButtonsDisabled(false);
        
        // Log action in history
        if (blocklistState.restoreStats.successfullyBlocked.length > 0) {
            const targets = blocklistState.restoreStats.successfullyBlocked.map(u => ({
                did: u.did,
                handle: u.handle,
                rkey: u.rkey
            }));
            const handlesStr = targets.map(t => '@' + t.handle).join(', ');
            addActionToHistory('block', t('bl_wiring.blockliste_importiert_abgebrochen_blocki', { handlesStr }), targets);
        }
        
        fetchAllBlocks();
    } else {
        log(t('bl_wiring.unblock_vorgang_abgebrochen'), 'warning');
        if (state.abortController) {
            state.abortController.abort();
        }
        blocklistState.queue = [];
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
    DOM.logTerminal.innerHTML = html`<div class="log-entry system">${t('bl_wiring.protokoll_geleert')}</div>`;
});

// JSON Backup Import
DOM.btnImportJson.addEventListener('click', () => {
    DOM.inputImportFile.click();
});

// Rescan Blocklist Handlers
DOM.btnRescan.addEventListener('click', () => {
    if (blocklistState.isProcessing) return;
    fetchAllBlocks();
});
DOM.btnRescanFinished.addEventListener('click', () => {
    if (blocklistState.isProcessing) return;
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
        alert(t('bl_wiring.keine_inaktiven_oder_geloeschten_account'));
        return;
    }
    
    const confirmMessage = t('bl_wiring.es_wurden_inaktive_oder_geloeschte', { count: listToClean.length, count2: listToClean.length });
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
DOM.btnExportJson.addEventListener('click', exportBlocksJSON);
DOM.btnExportCsv.addEventListener('click', exportBlocksCSV);
DOM.inputImportFile.addEventListener('change', handleBlockImport);
