// Follower-Abgleich: Folgen und Entfolgen als Warteschlange.
import { addActionToHistory } from '../history/history.js';
import { batchSafety } from '../safety/safety-ui.js';
import { recalculateRelationships, renderTargetFollowers, updateFollowerCardUI } from './follower-view.js';
import { followersState } from './followers-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export function startFollowingFlow() {
    return batchSafety.preview('follow', followersState.targetFollowers.filter(u => u.selected && !['following', 'mutual', 'blocked'].includes(u.relation) && u.status !== 'followed'));
}
export function startUnfollowingFlow() {
    return batchSafety.preview('unfollow', followersState.targetFollowers.filter(u => u.selected && u.status !== 'unfollowed'));
}
export function updateFollowProgress() {
    const processed = followersState.runTotal - followersState.queue.length;
    const percentage = followersState.runTotal > 0 ? (processed / followersState.runTotal) * 100 : 0;
    
    DOM.followProgressBar.style.width = `${percentage}%`;
    DOM.followProgressText.textContent = t('fol_actions.aktion', { processed, followRunTotal: followersState.runTotal, round: Math.round(percentage) });
}
export function setFollowButtonsDisabled(disabled) {
    DOM.btnFollowSelected.disabled = disabled;
    DOM.btnUnfollowSelected.disabled = disabled;
    DOM.btnLoadTarget.disabled = disabled;
    DOM.btnLoadMoreTarget.disabled = disabled;
    DOM.btnLoadAllTarget.disabled = disabled;
    DOM.btnReloadOwnData.disabled = disabled;
    DOM.btnAnalyzeUnfollow.disabled = disabled;
    DOM.targetIdentifierInput.disabled = disabled;
    DOM.followerSearchInput.disabled = disabled;
    DOM.selectRelationshipFilter.disabled = disabled;
    DOM.selectQualityFilter.disabled = disabled;
    DOM.btnFollowerSelectAll.disabled = disabled;
    DOM.btnFollowerDeselectAll.disabled = disabled;
    DOM.btnFollowerExportCsv.disabled = disabled;
    DOM.btnFollowerExportJson.disabled = disabled;
    DOM.btnFollowerImportCustom.disabled = disabled;
    DOM.btnFollowerAddToList.disabled = disabled;
    DOM.inputNewListName.disabled = disabled;
    
    const checkboxes = DOM.followerListGrid.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(cb => cb.disabled = disabled);
}
export async function processFollowQueue() {
    const CONCURRENCY = 4;
    const THROTTLE_DELAY = 100;
    const workers = [];
    
    const worker = async () => {
        while (followersState.queue.length > 0 && followersState.isProcessing && !followersState.isPaused) {
            const currentDid = followersState.queue.shift();
            if (!currentDid) continue;
            
            const user = followersState.targetFollowers.find(u => u.did === currentDid);
            if (!user) continue;
            
            user.status = 'processing';
            updateFollowerCardUI(user);
            updateFollowProgress();
            
            try {
                await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                
                if (!followersState.isProcessing || followersState.isPaused) {
                    followersState.queue.unshift(currentDid);
                    user.status = 'idle';
                    updateFollowerCardUI(user);
                    updateFollowProgress();
                    break;
                }
                
                if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
                    const isMock = state.session && state.session.did === 'did:plc:testuser123';
                    log(t('fol_actions.wuerde_folgen', { mode: isMock ? '[Mock]' : '[Dry-Run]', handle: user.handle }), 'success');
                    if (isMock) {
                        await new Promise(resolve => setTimeout(resolve, 300));
                    }
                    user.status = 'followed';
                    user.selected = false;
                    state.myFollows.add(user.did);
                } else {
                    log(t('fol_actions.folge', { handle: user.handle }), 'info');
                    await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                        method: 'POST',
                        body: JSON.stringify({
                            repo: state.session.did,
                            collection: 'app.bsky.graph.follow',
                            record: {
                                $type: 'app.bsky.graph.follow',
                                subject: currentDid,
                                createdAt: new Date().toISOString()
                            }
                        })
                    });
                    
                    user.status = 'followed';
                    user.selected = false;
                    state.myFollows.add(user.did); // Add to local follows set
                    log(t('fol_actions.erfolgreich_gefolgt', { handle: user.handle }), 'success');
                }
            } catch (err) {
                user.status = 'error';
                log(t('fol_actions.fehler_beim_folgen_von', { handle: user.handle, error: getErrorMessage(err) }), 'error');
            }
            
            updateFollowerCardUI(user);
            updateFollowProgress();
        }
    };
    
    for (let i = 0; i < Math.min(CONCURRENCY, followersState.queue.length); i++) {
        workers.push(worker());
    }
    
    await Promise.all(workers);
    
    if (followersState.queue.length === 0 && followersState.isProcessing && !followersState.isPaused) {
        log(t('fol_actions.abonnement_aktionen_abgeschlossen'), 'success');
        if (followersState.currentAction) {
            addActionToHistory(followersState.currentAction.type, followersState.currentAction.description, followersState.currentAction.targets);
            followersState.currentAction = null;
        }
        finishFollowingFlow();
    }
}
export async function processUnfollowQueue() {
    const CONCURRENCY = 4;
    const THROTTLE_DELAY = 100;
    const workers = [];
    
    const worker = async () => {
        while (followersState.queue.length > 0 && followersState.isProcessing && !followersState.isPaused) {
            const currentDid = followersState.queue.shift();
            if (!currentDid) continue;
            
            const user = followersState.targetFollowers.find(u => u.did === currentDid);
            if (!user) continue;
            
            user.status = 'processing';
            updateFollowerCardUI(user);
            updateFollowProgress();
            
            try {
                await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                
                if (!followersState.isProcessing || followersState.isPaused) {
                    followersState.queue.unshift(currentDid);
                    user.status = 'idle';
                    updateFollowerCardUI(user);
                    updateFollowProgress();
                    break;
                }
                
                if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
                    const isMock = state.session && state.session.did === 'did:plc:testuser123';
                    log(t('fol_actions.wuerde_entfolgen', { mode: isMock ? '[Mock]' : '[Dry-Run]', handle: user.handle }), 'success');
                    if (isMock) {
                        await new Promise(resolve => setTimeout(resolve, 300));
                    }
                    user.status = 'unfollowed';
                    user.selected = false;
                    state.myFollows.delete(user.did);
                    state.myFollowsRkeys.delete(user.did);
                } else {
                    const rkey = state.myFollowsRkeys.get(user.did);
                    if (!rkey) {
                        throw new Error(t('fol_actions.follow_record_schluessel_fuer_nicht', { handle: user.handle }));
                    }
                    
                    log(t('fol_actions.entfolge', { handle: user.handle }), 'info');
                    await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.deleteRecord`, {
                        method: 'POST',
                        body: JSON.stringify({
                            repo: state.session.did,
                            collection: 'app.bsky.graph.follow',
                            rkey: rkey
                        })
                    });
                    
                    user.status = 'unfollowed';
                    user.selected = false;
                    state.myFollows.delete(user.did);
                    state.myFollowsRkeys.delete(user.did);
                    log(t('fol_actions.erfolgreich_entfolgt', { handle: user.handle }), 'success');
                }
            } catch (err) {
                user.status = 'error';
                log(t('fol_actions.fehler_beim_entfolgen_von', { handle: user.handle, error: getErrorMessage(err) }), 'error');
            }
            
            updateFollowerCardUI(user);
            updateFollowProgress();
        }
    };
    
    for (let i = 0; i < Math.min(CONCURRENCY, followersState.queue.length); i++) {
        workers.push(worker());
    }
    
    await Promise.all(workers);
    
    if (followersState.queue.length === 0 && followersState.isProcessing && !followersState.isPaused) {
        log(t('fol_actions.abonnements_bereinigung_abgeschlossen'), 'success');
        if (followersState.currentAction) {
            addActionToHistory(followersState.currentAction.type, followersState.currentAction.description, followersState.currentAction.targets);
            followersState.currentAction = null;
        }
        finishFollowingFlow();
    }
}

export function finishFollowingFlow() {
    followersState.isProcessing = false;
    followersState.isPaused = false;
    followersState.queue = [];
    
    DOM.followProgressContainer.classList.add('hidden');
    DOM.followExecutionControls.classList.add('hidden');
    
    setFollowButtonsDisabled(false);
    recalculateRelationships();
    renderTargetFollowers();
}
