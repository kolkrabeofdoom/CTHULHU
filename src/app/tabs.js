// Tab-Navigation und Initialisierung der Tabs.
import { populateBlockerListsDropdown } from '../features/blocker/blocker-lists.js';
import { initGhostsTab } from '../features/ghosts/ghosts.js';
import { renderActionHistory } from '../features/history/history.js';
import { fetchMyRecentPosts, initInteractionsTab } from '../features/interactions/interactions.js';
import { fetchMyLists } from '../features/lists/list-loading.js';
import { initListsTab } from '../features/lists/lists.js';
import { initOverlapTab } from '../features/overlap/overlap.js';
import { fetchTimelineFeed } from '../features/timeline/timeline.js';
import { renderWhitelist } from '../features/whitelist/whitelist.js';
import { interactionsState } from '../features/interactions/interactions-state.js';
import { timelineState } from '../features/timeline/timeline-state.js';
import { fetchMyFollowsAndFollowers } from '../shared/contacts.js';
import { DOM } from '../shared/dom.js';
import { state } from '../shared/state.js';

// --- FOLLOWER COPIER FEATURE LOGIC ---

export function setupTabs() {
    DOM.tabBtnBlocklist.addEventListener('click', () => switchTab('blocklist'));
    DOM.tabBtnBlocker.addEventListener('click', () => switchTab('blocker'));
    DOM.tabBtnFollowers.addEventListener('click', () => switchTab('followers'));
    DOM.tabBtnOverlap.addEventListener('click', () => switchTab('overlap'));
    DOM.tabBtnGhosts.addEventListener('click', () => switchTab('ghosts'));
    DOM.tabBtnInteractions.addEventListener('click', () => switchTab('interactions'));
    DOM.tabBtnLists.addEventListener('click', () => switchTab('lists'));
    DOM.tabBtnTimeline.addEventListener('click', () => switchTab('timeline'));
    DOM.tabBtnHistory.addEventListener('click', () => switchTab('history'));
}
export function switchTab(tabId) {
    const tabs = ['blocklist', 'blocker', 'followers', 'overlap', 'ghosts', 'interactions', 'lists', 'timeline', 'history'];
    
    tabs.forEach(t => {
        const btnName = 'tabBtn' + t.charAt(0).toUpperCase() + t.slice(1);
        const panelName = 'tab' + t.charAt(0).toUpperCase() + t.slice(1);
        const btn = DOM[btnName];
        const panel = DOM[panelName];
        
        if (btn && panel) {
            if (t === tabId) {
                btn.classList.add('active');
                panel.classList.remove('hidden');
            } else {
                btn.classList.remove('active');
                panel.classList.add('hidden');
            }
        }
    });
    
    // Auto load own data if not loaded (for all tabs except blocklist)
    if (tabId !== 'blocklist' && tabId !== 'history') {
        if (!state.myFollowsLoaded || !state.myFollowersLoaded) {
            fetchMyFollowsAndFollowers();
        }
    }
    
    // Tab-specific auto-loading
    if (tabId === 'interactions') {
        if (interactionsState.posts.length === 0) {
            fetchMyRecentPosts();
        }
    } else if (tabId === 'blocker' || tabId === 'lists') {
        if (state.userLists.length === 0) {
            fetchMyLists();
        } else if (tabId === 'blocker') {
            populateBlockerListsDropdown();
        }
    } else if (tabId === 'timeline') {
        if (timelineState.actors.length === 0) {
            fetchTimelineFeed();
        }
    } else if (tabId === 'history') {
        renderWhitelist();
        renderActionHistory();
    }
}
export function initNewTabs() {
    initOverlapTab();
    initGhostsTab();
    initInteractionsTab();
    initListsTab();
}