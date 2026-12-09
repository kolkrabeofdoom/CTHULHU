// Block-Entferner: Auswahl nach Zeitraum, Entblocken, Mute-Umwandlung, Wiederherstellen.
import { addActionToHistory } from '../history/history.js';
import { batchSafety } from '../safety/safety-ui.js';
import { fetchAllBlocks } from './blocklist-loading.js';
import { renderBlocklist, setActionButtonsDisabled, updateStats } from './blocklist-view.js';
import { blocklistState, blockTime } from './blocklist-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export function selectBlocksByTimeframe(hours) {
    const now = new Date();
    let count = 0;
    state.blockedUsers.forEach(user => {
        const isWhitelisted = state.whitelist && state.whitelist.has(user.did);
        if (isWhitelisted) {
            user.selected = false;
            return;
        }
        if (user.status === 'blocked' && blockTime(user)) {
            const blockedAt = new Date(blockTime(user));
            const diffHours = (now - blockedAt) / (1000 * 60 * 60);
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
        timeText = days === 1 ? t('bl_actions.letzten_24_stunden_1_tag') : t('bl_actions.letzten_tagen', { days });
    } else {
        timeText = hours === 1 ? t('bl_actions.letzten_stunde') : t('bl_actions.letzten_stunden', { hours });
    }
    log(t('bl_actions.es_wurden_konten_aus_den', { count, timeText }), 'info');
}

// Start the muting flow (convert blocks to mute)
export function startMutingFlow(users) {
    return batchSafety.preview('convert', users);
}

// Start the unblocking flow
export function startUnblockingFlow(users) {
    return batchSafety.preview('unblock', users);
}
// Update specific element in DOM without rebuilding the full grid

// Complete the unblocking process and restore controls
export function finishUnblockingFlow() {
    blocklistState.isProcessing = false;
    blocklistState.isPaused = false;
    blocklistState.queue = [];
    state.abortController = null;
    
    DOM.progressContainer.classList.add('hidden');
    DOM.executionControls.classList.add('hidden');
    DOM.finishedControls.classList.remove('hidden');
    
    setActionButtonsDisabled(false);
    updateStats();
    renderBlocklist();
    
    log(t('bl_actions.alle_loeschungen_wurden_erfolgreich_auf'), 'success');
    log(t('bl_actions.wichtig_falls_dein_pds_server'), 'warning');
}

// Start the block restoring flow
// Update restore stats display and progress bar
export function updateRestoreStats() {
    if (blocklistState.isProcessing) {
        const processed = blocklistState.restoreStats.success + blocklistState.restoreStats.error;
        const totalToProcess = blocklistState.restoreStats.total;
        const percentage = totalToProcess > 0 ? (processed / totalToProcess) * 100 : 0;
        
        DOM.progressBar.style.width = `${percentage}%`;
        DOM.progressText.textContent = t('bl_actions.blockiert', { processed, totalToProcess, round: Math.round(percentage) });
    }
}
// Process the block restoration (import) queue
export async function processRestoreQueue() {
    const CONCURRENCY = 4;
    const THROTTLE_DELAY = 100;
    const workers = [];
    
    const worker = async () => {
        while (blocklistState.queue.length > 0 && blocklistState.isProcessing && !blocklistState.isPaused) {
            const currentDid = blocklistState.queue.shift();
            if (!currentDid) continue;
            
            const user = blocklistState.usersToRestore.find(u => u.did === currentDid);
            if (!user) continue;
            
            log(t('bl_actions.blocke', { account: user.handle || currentDid }), 'info');
            
            try {
                await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                
                if (!blocklistState.isProcessing || blocklistState.isPaused) {
                    blocklistState.queue.unshift(currentDid);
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
                    log(t('bl_actions.erfolgreich_blockiert', { account: user.handle || currentDid }), 'success');
                }
                
                blocklistState.restoreStats.success++;
                blocklistState.restoreStats.successfullyBlocked.push({
                    did: currentDid,
                    handle: user.handle || currentDid,
                    rkey: newRkey
                });
            } catch (err) {
                blocklistState.restoreStats.error++;
                log(t('bl_actions.fehler_beim_blockieren_von', { account: user.handle || currentDid, error: getErrorMessage(err) }), 'error');
            }
            
            updateRestoreStats();
        }
    };
    
    for (let i = 0; i < Math.min(CONCURRENCY, blocklistState.queue.length); i++) {
        workers.push(worker());
    }
    
    await Promise.all(workers);
    
    if (blocklistState.queue.length === 0 && blocklistState.isProcessing && !blocklistState.isPaused) {
        log(t('bl_actions.blockliste_erfolgreich_importiert'), 'success');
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
            addActionToHistory('block', t('bl_actions.blockliste_importiert_blockiert', { handlesStr }), targets);
        }
        
        await fetchAllBlocks();
    }
}
// Start the block restoring (import) flow
export async function startRestoringFlow(usersToRestore) {
    return batchSafety.preview('block', usersToRestore);
}
