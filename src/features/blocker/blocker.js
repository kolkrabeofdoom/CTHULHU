// Blocker: Verdrahtung der Bedienelemente.
import { cancelBlockerFlow, pauseBlockerFlow, resumeBlockerFlow, startBlockerFlow } from './blocker-actions.js';
import { addBlockerCandidatesToList } from './blocker-lists.js';
import { fetchBlockerFollowers, fetchBlockerLikers, loadAllBlockerCandidates, loadMoreBlockerCandidates } from './blocker-loading.js';
import { blockSingleUser } from './blocker-single.js';
import { renderBlockerCandidates, updateBlockerStats } from './blocker-view.js';
import { blockerState } from './blocker-state.js';
import { DOM } from '../../shared/dom.js';
import { t } from '../../shared/i18n.js';

export function initBlockerTab() {
    DOM.btnBlockerSingleBlock.addEventListener('click', blockSingleUser);
    
    DOM.btnBlockerFollowersLoad.addEventListener('click', async () => {
        const target = DOM.blockerFollowersIdentifier.value.trim();
        if (!target) {
            alert(t('bk_wiring.bitte_gib_einen_handle_oder'));
            return;
        }
        await fetchBlockerFollowers(false);
    });
    
    DOM.btnBlockerPostLoad.addEventListener('click', async () => {
        const url = DOM.blockerPostUrl.value.trim();
        if (!url) {
            alert(t('bk_wiring.bitte_gib_eine_post_url'));
            return;
        }
        await fetchBlockerLikers(false);
    });
    
    DOM.btnBlockerSelectAll.addEventListener('click', () => {
        blockerState.candidates.forEach(u => {
            if (u.status !== 'blocked' && u.relation !== 'blocked' && u.relation !== 'mutual') {
                u.selected = true;
            }
        });
        updateBlockerStats();
        renderBlockerCandidates();
    });
    
    DOM.btnBlockerDeselectAll.addEventListener('click', () => {
        blockerState.candidates.forEach(u => u.selected = false);
        updateBlockerStats();
        renderBlockerCandidates();
    });
    
    DOM.btnBlockerBlockSelected.addEventListener('click', () => {
        const toBlock = blockerState.candidates.filter(u => u.selected && u.status !== 'blocked' && u.relation !== 'blocked');
        if (toBlock.length === 0) return;
        startBlockerFlow(toBlock);
    });
    
    DOM.btnBlockerBlockAll.addEventListener('click', () => {
        const toBlock = blockerState.candidates.filter(u => u.status !== 'blocked' && u.relation !== 'blocked');
        if (toBlock.length === 0) return;
        startBlockerFlow(toBlock);
    });
    
    DOM.btnBlockerPause.addEventListener('click', pauseBlockerFlow);
    DOM.btnBlockerResume.addEventListener('click', resumeBlockerFlow);
    DOM.btnBlockerCancel.addEventListener('click', cancelBlockerFlow);
    
    DOM.btnBlockerLoadMore.addEventListener('click', loadMoreBlockerCandidates);
    DOM.btnBlockerLoadAll.addEventListener('click', loadAllBlockerCandidates);

    // List tool listeners
    DOM.btnBlockerAddExistingList.addEventListener('click', () => {
        const existingListUri = DOM.blockerListSelect.value;
        if (!existingListUri) {
            alert(t('bk_wiring.bitte_waehle_eine_bestehende_liste'));
            return;
        }
        addBlockerCandidatesToList(existingListUri, null);
    });

    DOM.btnBlockerCreateNewList.addEventListener('click', () => {
        const newListName = DOM.blockerListNewName.value.trim();
        if (!newListName) {
            alert(t('bk_wiring.bitte_gib_einen_namen_fuer'));
            return;
        }
        addBlockerCandidatesToList(null, newListName);
    });
}
