// Blocker: Block-Warteschlange mit Pause, Fortsetzen und Abbruch.
import { addActionToHistory } from '../history/history.js';
import { batchSafety } from '../safety/safety-ui.js';
import { renderBlockerCandidates, updateBlockerStats } from './blocker-view.js';
import { blockerState } from './blocker-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export function startBlockerFlow(users) {
    return batchSafety.preview('block', users);
}
export async function processBlockerQueue() {
    const CONCURRENCY = 4;
    const THROTTLE_DELAY = 100;
    const workers = [];
    
    const worker = async () => {
        while (blockerState.queue.length > 0 && blockerState.isProcessing && !blockerState.isPaused) {
            const currentDid = blockerState.queue.shift();
            if (!currentDid) continue;
            
            const user = blockerState.candidates.find(u => u.did === currentDid);
            if (!user) continue;
            
            if (user.relation === 'mutual' || user.relation === 'follower') {
                log(t('bk_actions.massen_block_ueberspringe_follower_mutua', { handle: user.handle }), 'warning');
                user.status = 'idle';
                user.selected = false;
                renderBlockerCandidates();
                updateBlockerProgress();
                updateBlockerStats();
                continue;
            }
            
            user.status = 'processing';
            renderBlockerCandidates();
            updateBlockerProgress();
            
            try {
                await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                
                if (!blockerState.isProcessing || blockerState.isPaused) {
                    blockerState.queue.unshift(currentDid);
                    user.status = 'idle';
                    renderBlockerCandidates();
                    updateBlockerProgress();
                    break;
                }
                
                if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
                    const isMock = state.session && state.session.did === 'did:plc:testuser123';
                    log(t('bk_actions.wuerde_blockieren', { mode: isMock ? '[Mock]' : '[Dry-Run]', handle: user.handle }), 'success');
                    if (isMock) {
                        await new Promise(resolve => setTimeout(resolve, 300));
                    }
                    user.status = 'blocked';
                    user.selected = false;
                } else {
                    log(t('bk_actions.blockiere', { handle: user.handle }), 'info');
                    await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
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
                    
                    user.status = 'blocked';
                    user.selected = false;
                    log(t('bk_actions.erfolgreich_blockiert', { handle: user.handle }), 'success');
                }
            } catch (err) {
                user.status = 'error';
                log(t('bk_actions.fehler_beim_blockieren_von', { handle: user.handle, error: getErrorMessage(err) }), 'error');
            }
            
            renderBlockerCandidates();
            updateBlockerProgress();
            updateBlockerStats();
        }
    };
    
    for (let i = 0; i < Math.min(CONCURRENCY, blockerState.queue.length); i++) {
        workers.push(worker());
    }
    
    await Promise.all(workers);
    
    if (blockerState.queue.length === 0 && blockerState.isProcessing && !blockerState.isPaused) {
        log(t('bk_actions.blockier_aktionen_abgeschlossen'), 'success');
        
        const blockedUsers = blockerState.candidates.filter(u => u.status === 'blocked');
        if (blockedUsers.length > 0) {
            const targets = blockedUsers.map(u => ({ did: u.did, handle: u.handle }));
            addActionToHistory('block', t('bk_actions.massen_block_accounts_blockiert', { count: blockedUsers.length }), targets);
        }
        
        blockerState.isProcessing = false;
        
        DOM.blockerProgressContainer.classList.add('hidden');
        DOM.blockerExecutionControls.classList.add('hidden');
        
        DOM.btnBlockerSingleBlock.disabled = false;
        DOM.btnBlockerFollowersLoad.disabled = false;
        DOM.btnBlockerPostLoad.disabled = false;
        
        updateBlockerStats();
        alert(t('bk_actions.massen_blockier_vorgang_abgeschlossen'));
    }
}
export function updateBlockerProgress() {
    if (blockerState.runTotal === 0) return;
    const processed = blockerState.runTotal - blockerState.queue.length;
    const pct = Math.round((processed / blockerState.runTotal) * 100);
    DOM.blockerProgressBar.style.width = `${pct}%`;
    DOM.blockerProgressText.textContent = t('bk_actions.fortschritt_verarbeitet', { processed, blockerRunTotal: blockerState.runTotal, pct });
}
export function pauseBlockerFlow() {
    if (!blockerState.isProcessing || blockerState.isPaused) return;
    blockerState.isPaused = true;
    DOM.btnBlockerPause.classList.add('hidden');
    DOM.btnBlockerResume.classList.remove('hidden');
    log(t('bk_actions.blockier_vorgang_pausiert'), 'warning');
}
export function resumeBlockerFlow() {
    if (!blockerState.isProcessing || !blockerState.isPaused) return;
    blockerState.isPaused = false;
    DOM.btnBlockerPause.classList.remove('hidden');
    DOM.btnBlockerResume.classList.add('hidden');
    log(t('bk_actions.blockier_vorgang_fortgesetzt'), 'info');
    processBlockerQueue();
}
export function cancelBlockerFlow() {
    if (!blockerState.isProcessing) return;
    blockerState.isProcessing = false;
    blockerState.isPaused = false;
    blockerState.queue = [];
    DOM.blockerProgressContainer.classList.add('hidden');
    DOM.blockerExecutionControls.classList.add('hidden');
    
    DOM.btnBlockerSingleBlock.disabled = false;
    DOM.btnBlockerFollowersLoad.disabled = false;
    DOM.btnBlockerPostLoad.disabled = false;
    
    log(t('bk_actions.blockier_vorgang_abgebrochen'), 'error');
    updateBlockerStats();
}
