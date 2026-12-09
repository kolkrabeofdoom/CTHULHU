// Follower-Abgleich: Modus-Wechsel und Verdrahtung der Bedienelemente.
import { finishFollowingFlow, processFollowQueue, processUnfollowQueue, startFollowingFlow, startUnfollowingFlow } from './follower-actions.js';
import { fetchMyFollowsDetailed, fetchTargetFollowers, loadAllTargetFollowers } from './follower-loading.js';
import { addSelectedToList, exportFollowersCSV, exportFollowersJSON, handleFollowerImport, importFollowersCustom } from './follower-transfer.js';
import { getFilteredTargetFollowers, renderTargetFollowers, updateFollowerStats } from './follower-view.js';
import { initNewTabs, setupTabs } from '../../app/tabs.js';
import { fetchMyFollowsAndFollowers } from '../../shared/contacts.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export function switchFollowerMode(mode) {
    if (state.isFollowProcessing) {
        alert(t('fol_mode.aktion_laeuft_gerade_bitte_warten'));
        return;
    }
    
    state.followerMode = mode;
    state.targetFollowers = [];
    state.targetCursor = '';
    DOM.followerListGrid.innerHTML = '';
    
    if (mode === 'copy') {
        DOM.btnModeCopy.classList.add('active');
        DOM.btnModeClean.classList.remove('active');
        DOM.followersTargetFormWrapper.classList.remove('hidden');
        DOM.unfollowCleanerWrapper.classList.add('hidden');
        DOM.followersControlTitle.textContent = t('fol_mode.ziel_account_status');
        DOM.followerListTitle.textContent = t('fol_mode.follower_des_ziel_accounts');
        DOM.emptyFollowersText.textContent = t('fol_mode.gib_einen_ziel_account_ein');
        DOM.labelStatMutual.textContent = t('fol_mode.mutuals');
        DOM.labelStatBlocked.textContent = t('fol_mode.blockiert');
        DOM.btnFollowSelected.classList.remove('hidden');
        DOM.btnUnfollowSelected.classList.add('hidden');
        DOM.followActionInfo.textContent = t('fol_mode.markiere_die_accounts_in_der');
    } else {
        DOM.btnModeCopy.classList.remove('active');
        DOM.btnModeClean.classList.add('active');
        DOM.followersTargetFormWrapper.classList.add('hidden');
        DOM.unfollowCleanerWrapper.classList.remove('hidden');
        DOM.followersControlTitle.textContent = t('fol_mode.eigene_follows_status');
        DOM.followerListTitle.textContent = t('fol_mode.eigene_abonniert_liste');
        DOM.emptyFollowersText.textContent = t('fol_mode.klicke_auf_eigene_follows_analysieren');
        DOM.labelStatMutual.textContent = t('fol_mode.backfollows');
        DOM.labelStatBlocked.textContent = t('fol_mode.non_mutuals');
        DOM.btnFollowSelected.classList.add('hidden');
        DOM.btnUnfollowSelected.classList.remove('hidden');
        DOM.followActionInfo.textContent = t('fol_mode.markiere_die_accounts_in_der_2');
    }
    
    updateFollowerStats();
    DOM.emptyFollowers.classList.remove('hidden');
    DOM.followerListGrid.classList.add('hidden');
    if (DOM.btnLoadMoreTarget) DOM.btnLoadMoreTarget.classList.add('hidden');
    if (DOM.btnLoadAllTarget) DOM.btnLoadAllTarget.classList.add('hidden');
}
export function initFollowerCopier() {
    setupTabs();
    
    DOM.btnReloadOwnData.addEventListener('click', fetchMyFollowsAndFollowers);
    
    DOM.followersTargetForm.addEventListener('submit', (e) => {
        e.preventDefault();
        fetchTargetFollowers(false);
    });
    
    DOM.btnLoadMoreTarget.addEventListener('click', () => {
        fetchTargetFollowers(true);
    });
    
    DOM.btnLoadAllTarget.addEventListener('click', loadAllTargetFollowers);
    
    DOM.followerSearchInput.addEventListener('input', renderTargetFollowers);
    DOM.selectRelationshipFilter.addEventListener('change', renderTargetFollowers);
    DOM.selectQualityFilter.addEventListener('change', renderTargetFollowers);
    
    DOM.btnFollowerSelectAll.addEventListener('click', () => {
        const filtered = getFilteredTargetFollowers();
        filtered.forEach(f => {
            if (state.followerMode === 'copy') {
                if (f.relation !== 'following' && f.relation !== 'mutual' && f.relation !== 'blocked' && f.status !== 'followed') {
                    f.selected = true;
                }
            } else {
                if (f.status !== 'unfollowed') {
                    f.selected = true;
                }
            }
        });
        updateFollowerStats();
        renderTargetFollowers();
    });
    
    DOM.btnFollowerDeselectAll.addEventListener('click', () => {
        state.targetFollowers.forEach(f => f.selected = false);
        updateFollowerStats();
        renderTargetFollowers();
    });
    
    DOM.btnFollowSelected.addEventListener('click', startFollowingFlow);
    DOM.btnUnfollowSelected.addEventListener('click', startUnfollowingFlow);
    DOM.btnModeCopy.addEventListener('click', () => switchFollowerMode('copy'));
    DOM.btnModeClean.addEventListener('click', () => switchFollowerMode('clean'));
    DOM.btnAnalyzeUnfollow.addEventListener('click', fetchMyFollowsDetailed);
    
    DOM.btnFollowerExportCsv.addEventListener('click', exportFollowersCSV);
    DOM.btnFollowerExportJson.addEventListener('click', exportFollowersJSON);
    DOM.btnFollowerImportCustom.addEventListener('click', importFollowersCustom);
    DOM.inputFollowerImportFile.addEventListener('change', handleFollowerImport);
    DOM.btnFollowerAddToList.addEventListener('click', addSelectedToList);
    
    // Follow controls event listeners
    DOM.btnFollowPause.addEventListener('click', () => {
        if (!state.isFollowProcessing || state.isFollowPaused) return;
        state.isFollowPaused = true;
        log(t('fol_mode.aktion_pausiert_aktuelle_abrufe_werden'), 'warning');
        DOM.btnFollowPause.classList.add('hidden');
        DOM.btnFollowResume.classList.remove('hidden');
    });

    DOM.btnFollowResume.addEventListener('click', () => {
        if (!state.isFollowProcessing || !state.isFollowPaused) return;
        state.isFollowPaused = false;
        log(t('fol_mode.aktion_fortgesetzt'), 'system');
        DOM.btnFollowPause.classList.remove('hidden');
        DOM.btnFollowResume.classList.add('hidden');
        if (state.followerMode === 'clean') {
            processUnfollowQueue();
        } else {
            processFollowQueue();
        }
    });

    DOM.btnFollowCancel.addEventListener('click', () => {
        if (confirm(t('fol_mode.moechtest_du_den_vorgang_abbrechen'))) {
            log(t('fol_mode.aktion_abgebrochen'), 'warning');
            state.followQueue = [];
            state.targetFollowers.forEach(f => {
                if (f.status === 'processing') {
                    f.status = 'idle';
                }
            });
            finishFollowingFlow();
        }
    });
    
    initNewTabs();
}
