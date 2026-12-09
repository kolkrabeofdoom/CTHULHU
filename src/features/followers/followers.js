// Follower-Abgleich: Kopieren, Unfollow-Cleaner, Import/Export.
import { initNewTabs, setupTabs } from '../../app/tabs.js';
import { addActionToHistory } from '../history/history.js';
import { batchSafety } from '../safety/safety-ui.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { fetchMyFollowsAndFollowers } from '../../shared/contacts.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { resolveHandleOrDid } from '../../shared/identity.js';
import { log } from '../../shared/log.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';

async function fetchTargetFollowers(append = false) {
    const target = DOM.targetIdentifierInput.value.trim();
    if (!target) return;
    
    if (!append) {
        state.targetFollowers = [];
        state.targetCursor = '';
        state.targetSourceTargetDid = '';
        DOM.followerListGrid.innerHTML = '';
        DOM.btnLoadTarget.disabled = true;
        DOM.btnLoadTarget.querySelector('span').classList.add('hidden');
        DOM.btnLoadTarget.querySelector('.spinner').classList.remove('hidden');
        DOM.loadingFollowers.classList.remove('hidden');
        DOM.emptyFollowers.classList.add('hidden');
        DOM.followerListGrid.classList.add('hidden');
        DOM.btnLoadMoreTarget.classList.add('hidden');
        DOM.btnLoadAllTarget.classList.add('hidden');
    }
    
    // MOCK MODE check
    if (state.session && state.session.did === 'did:plc:testuser123') {
        await new Promise(resolve => setTimeout(resolve, 800)); // simulate latency
        
        const mockFollowers = [
            { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Protected Account 🛡️', avatar: '' },
            { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', avatar: '' },
            { did: 'did:plc:target1', handle: 'target-following.bsky.social', displayName: 'Target Following', avatar: '' },
            { did: 'did:plc:target2', handle: 'target-follower.bsky.social', displayName: 'Target Follower', avatar: '' },
            { did: 'did:plc:target3', handle: 'target-none.bsky.social', displayName: 'Target None', avatar: '' },
            { did: 'did:plc:target4', handle: 'target-none2.bsky.social', displayName: 'Target None 2', avatar: '' }
        ];
        
        const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
        
        mockFollowers.forEach(f => {
            let relation = 'none';
            if (blockedDids.has(f.did)) {
                relation = 'blocked';
            } else if (state.myFollows.has(f.did) && state.myFollowers.has(f.did)) {
                relation = 'mutual';
            } else if (state.myFollows.has(f.did)) {
                relation = 'following';
            } else if (state.myFollowers.has(f.did)) {
                relation = 'follower';
            }
            
            if (!state.targetFollowers.some(existing => existing.did === f.did)) {
                state.targetFollowers.push({
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'following' && relation !== 'mutual' && relation !== 'blocked'
                });
            }
        });
        
        await enrichFollowersWithProfiles(state.targetFollowers);
        updateFollowerStats();
        renderTargetFollowers();
        
        DOM.btnLoadTarget.disabled = false;
        DOM.btnLoadTarget.querySelector('span').classList.remove('hidden');
        DOM.btnLoadTarget.querySelector('.spinner').classList.add('hidden');
        DOM.loadingFollowers.classList.add('hidden');
        log(`Mock-Follower für @${target} erfolgreich geladen.`, 'success');
        return;
    }
    
    let cleanTarget = target;
    if (cleanTarget.startsWith('@')) {
        cleanTarget = cleanTarget.substring(1);
    }
    
    DOM.loadingFollowersCursorText.textContent = `Hole Seite...`;
    log(`Hole Follower von @${cleanTarget}...`, 'system');
    
    try {
        if (!state.targetSourceTargetDid) {
            state.targetSourceTargetDid = state.session && state.session.did === 'did:plc:testuser123'
                ? 'did:plc:targetfollower123'
                : await resolveHandleOrDid(cleanTarget);
        }
        
        let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getFollowers?actor=${encodeURIComponent(state.targetSourceTargetDid)}&limit=100`;
        if (state.targetCursor) {
            url += `&cursor=${encodeURIComponent(state.targetCursor)}`;
        }
        
        const data = await apiFetch(url);
        const followers = data.followers || [];
        state.targetCursor = data.cursor || '';
        
        log(`Es wurden ${followers.length} Follower von @${target} geladen.`, 'info');
        
        const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
        
        const newItems = [];
        followers.forEach(f => {
            let relation = 'none';
            if (blockedDids.has(f.did)) {
                relation = 'blocked';
            } else if (state.myFollows.has(f.did) && state.myFollowers.has(f.did)) {
                relation = 'mutual';
            } else if (state.myFollows.has(f.did)) {
                relation = 'following';
            } else if (state.myFollowers.has(f.did)) {
                relation = 'follower';
            }
            
            if (!state.targetFollowers.some(existing => existing.did === f.did)) {
                const item = {
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'following' && relation !== 'mutual' && relation !== 'blocked'
                };
                state.targetFollowers.push(item);
                newItems.push(item);
            }
        });
        
        updateFollowerStats();
        renderTargetFollowers();
        
        // Load detailed profiles for the newly loaded items
        if (newItems.length > 0) {
            await enrichFollowersWithProfiles(newItems);
        }
        
        if (state.targetCursor) {
            DOM.btnLoadMoreTarget.classList.remove('hidden');
            DOM.btnLoadAllTarget.classList.remove('hidden');
        } else {
            DOM.btnLoadMoreTarget.classList.add('hidden');
            DOM.btnLoadAllTarget.classList.add('hidden');
            log(`Alle Follower von @${target} wurden vollständig geladen.`, 'success');
        }
    } catch (err) {
        log(`Fehler beim Laden der Follower von @${target}: ${getErrorMessage(err)}`, 'error');
        if (!append) {
            DOM.emptyFollowers.classList.remove('hidden');
            DOM.emptyFollowers.querySelector('p').textContent = `Fehler beim Laden: ${getErrorMessage(err)}`;
        }
    } finally {
        DOM.btnLoadTarget.disabled = false;
        DOM.btnLoadTarget.querySelector('span').classList.remove('hidden');
        DOM.btnLoadTarget.querySelector('.spinner').classList.add('hidden');
        DOM.loadingFollowers.classList.add('hidden');
    }
}
async function enrichFollowersWithProfiles(newFollowers) {
    if (newFollowers.length === 0) return;
    
    // MOCK check
    if (state.session && state.session.did === 'did:plc:testuser123') {
        const mockProfilesDetail = [
            { did: 'did:plc:protected1', description: 'Software developer and retro computing enthusiast. Protect me!', postsCount: 150, followersCount: 1200, followsCount: 800 },
            { did: 'did:plc:regular3', description: 'Just posting random stuff. Sarcasm included.', postsCount: 5, followersCount: 10, followsCount: 50 },
            { did: 'did:plc:target1', description: 'Official account of Target Following.', postsCount: 4200, followersCount: 99000, followsCount: 1500 },
            { did: 'did:plc:target2', description: 'Follower profile test.', postsCount: 12, followersCount: 5, followsCount: 100 },
            { did: 'did:plc:target3', description: '', postsCount: 0, followersCount: 0, followsCount: 2500 }, // spambot (0 posts, high follows ratio)
            { did: 'did:plc:target4', description: 'Inactive account.', postsCount: 0, followersCount: 3, followsCount: 9 } // inactive
        ];
        
        mockProfilesDetail.forEach(p => {
            state.detailedProfilesMap.set(p.did, p);
        });
        
        renderTargetFollowers();
        return;
    }
    
    const dids = newFollowers.map(f => f.did);
    log(`Lade Details für ${dids.length} Profile...`, 'info');
    try {
        const profiles = await fetchDetailedProfiles(dids);
        profiles.forEach(p => {
            state.detailedProfilesMap.set(p.did, {
                did: p.did,
                description: p.description || '',
                postsCount: p.postsCount || 0,
                followersCount: p.followersCount || 0,
                followsCount: p.followsCount || 0
            });
        });
        log(`Details für ${profiles.length} Profile geladen.`, 'success');
        renderTargetFollowers();
    } catch (err) {
        log(`Warnung beim Laden der Profildetails: ${getErrorMessage(err)}`, 'warning');
    }
}
async function fetchMyFollowsDetailed() {
    state.targetFollowers = [];
    state.targetCursor = '';
    DOM.followerListGrid.innerHTML = '';
    
    DOM.btnAnalyzeUnfollow.disabled = true;
    DOM.btnAnalyzeUnfollow.querySelector('span').classList.add('hidden');
    DOM.btnAnalyzeUnfollow.querySelector('.spinner').classList.remove('hidden');
    DOM.loadingFollowers.classList.remove('hidden');
    DOM.emptyFollowers.classList.add('hidden');
    DOM.followerListGrid.classList.add('hidden');
    
    log('Analysiere deine eigenen Abonnements...', 'system');
    
    try {
        if (!state.myFollowsLoaded || !state.myFollowersLoaded) {
            await fetchMyFollowsAndFollowers();
        }
        
        // MOCK check
        if (state.session && state.session.did === 'did:plc:testuser123') {
            await new Promise(resolve => setTimeout(resolve, 800));
            
            const mockFollows = [
                { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Protected Account 🛡️', avatar: '' },
                { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', avatar: '' },
                { did: 'did:plc:target1', handle: 'target-following.bsky.social', displayName: 'Target Following', avatar: '' },
                { did: 'did:plc:target3', handle: 'target-none.bsky.social', displayName: 'Target None', avatar: '' }
            ];
            
            mockFollows.forEach(f => {
                let relation = 'following';
                if (state.myFollowers.has(f.did)) {
                    relation = 'mutual';
                }
                
                state.targetFollowers.push({
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'mutual' // pre-select non-mutuals for unfollowing
                });
            });
            
            await enrichFollowersWithProfiles(state.targetFollowers);
            updateFollowerStats();
            renderTargetFollowers();
            log('Eigene Abonnements geladen (Mock-Modus).', 'success');
            return;
        }
        
        let cursor = '';
        let page = 1;
        const loadedFollows = [];
        
        do {
            DOM.loadingFollowersCursorText.textContent = `Hole Seite ${page} der Abonnements...`;
            let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getFollows?actor=${state.session.did}&limit=100`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            
            const data = await apiFetch(url);
            const follows = data.follows || [];
            
            follows.forEach(f => {
                let relation = 'following';
                if (state.myFollowers.has(f.did)) {
                    relation = 'mutual';
                }
                
                const item = {
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'mutual'
                };
                
                if (!state.targetFollowers.some(existing => existing.did === f.did)) {
                    state.targetFollowers.push(item);
                    loadedFollows.push(item);
                }
            });
            
            cursor = data.cursor;
            page++;
            if (page > 100) break; // safety break
            
            updateFollowerStats();
            renderTargetFollowers();
            
        } while (cursor);
        
        log(`Abonnements geladen: ${state.targetFollowers.length} Accounts.`, 'success');
        
        // Enrich detailed profiles in batches of 25 (alle laden)
        const toEnrich = state.targetFollowers;
        if (toEnrich.length > 0) {
            await enrichFollowersWithProfiles(toEnrich);
        }
        
    } catch (err) {
        log(`Fehler bei der Analyse der Abonnements: ${getErrorMessage(err)}`, 'error');
        DOM.emptyFollowers.classList.remove('hidden');
        DOM.emptyFollowers.querySelector('p').textContent = `Fehler beim Laden: ${getErrorMessage(err)}`;
    } finally {
        DOM.btnAnalyzeUnfollow.disabled = false;
        DOM.btnAnalyzeUnfollow.querySelector('span').classList.remove('hidden');
        DOM.btnAnalyzeUnfollow.querySelector('.spinner').classList.add('hidden');
        DOM.loadingFollowers.classList.add('hidden');
    }
}
async function loadAllTargetFollowers() {
    DOM.btnLoadAllTarget.disabled = true;
    DOM.btnLoadMoreTarget.disabled = true;
    
    log('Lade alle verbleibenden Follower automatisch... Dies kann einen Moment dauern.', 'system');
    while (state.targetCursor) {
        await fetchTargetFollowers(true);
        // Delay to prevent hitting rate limits
        await new Promise(resolve => setTimeout(resolve, 300));
    }
    
    DOM.btnLoadAllTarget.disabled = false;
    DOM.btnLoadMoreTarget.disabled = false;
}
export function updateFollowerStats() {
    const loadedCount = state.targetFollowers.length;
    const filtered = getFilteredTargetFollowers();
    
    if (state.followerMode === 'copy') {
        const selectedCount = filtered.filter(f => f.selected && f.relation !== 'following' && f.relation !== 'mutual' && f.relation !== 'blocked' && f.status !== 'followed').length;
        const mutualCount = state.targetFollowers.filter(f => f.relation === 'mutual' || f.status === 'followed').length;
        const blockedCount = state.targetFollowers.filter(f => f.relation === 'blocked').length;
        
        DOM.statTargetLoaded.textContent = loadedCount;
        DOM.statTargetSelected.textContent = selectedCount;
        DOM.statTargetMutual.textContent = mutualCount;
        DOM.statTargetBlocked.textContent = blockedCount;
    } else {
        // Cleaner mode: show mutual backfollows vs non-mutuals
        const selectedCount = filtered.filter(f => f.selected && f.status !== 'unfollowed').length;
        const backfollowsCount = state.targetFollowers.filter(f => f.relation === 'mutual').length;
        const nonMutualsCount = state.targetFollowers.filter(f => f.relation === 'following').length;
        
        DOM.statTargetLoaded.textContent = loadedCount;
        DOM.statTargetSelected.textContent = selectedCount;
        DOM.statTargetMutual.textContent = backfollowsCount;
        DOM.statTargetBlocked.textContent = nonMutualsCount;
    }
}
export function recalculateRelationships() {
    const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
    state.targetFollowers.forEach(f => {
        if (blockedDids.has(f.did)) {
            f.relation = 'blocked';
        } else if (state.myFollows.has(f.did) && state.myFollowers.has(f.did)) {
            f.relation = 'mutual';
        } else if (state.myFollows.has(f.did)) {
            f.relation = 'following';
        } else if (state.myFollowers.has(f.did)) {
            f.relation = 'follower';
        } else {
            f.relation = 'none';
        }
    });
    updateFollowerStats();
}
function getFilteredTargetFollowers() {
    const query = DOM.followerSearchInput.value.toLowerCase().trim();
    const filterRel = DOM.selectRelationshipFilter.value;
    const filterQuality = DOM.selectQualityFilter.value;
    
    return state.targetFollowers.filter(f => {
        const details = state.detailedProfilesMap.get(f.did) || {};
        const matchesSearch = f.handle.toLowerCase().includes(query) || 
                              (f.displayName || '').toLowerCase().includes(query) ||
                              (details.description || '').toLowerCase().includes(query);
        if (!matchesSearch) return false;
        
        // 1. Relationship filter
        let matchesRel = true;
        if (filterRel === 'all') matchesRel = true;
        else if (filterRel === 'not-following') matchesRel = (f.relation === 'none' || f.relation === 'follower') && f.status !== 'followed';
        else if (filterRel === 'following') matchesRel = f.relation === 'following' || f.relation === 'mutual' || f.status === 'followed';
        else if (filterRel === 'mutual') matchesRel = f.relation === 'mutual' || (f.relation === 'follower' && f.status === 'followed');
        else if (filterRel === 'blocked') matchesRel = f.relation === 'blocked';
        
        if (!matchesRel) return false;
        
        // 2. Quality filter
        if (filterQuality === 'all') return true;
        
        if (!details.did) return false; // Hide from quality filters if details not loaded
        
        const isBot = (details.postsCount === 0 && !f.avatar && !details.description) || 
                      (details.followsCount > 500 && details.followersCount < 50 && (details.followsCount / Math.max(1, details.followersCount)) > 5);
        const isActive = details.postsCount > 0;
        const isInactive = details.postsCount === 0;
        
        if (filterQuality === 'active') return isActive;
        if (filterQuality === 'inactive') return isInactive;
        if (filterQuality === 'spambot') return isBot;
        
        return true;
    });
}
export function renderTargetFollowers() {
    const filtered = getFilteredTargetFollowers();
    DOM.followerListGrid.innerHTML = '';
    
    DOM.followerVisibleCountBadge.textContent = `${filtered.length} von ${state.targetFollowers.length} angezeigt`;
    
    if (filtered.length === 0) {
        DOM.followerListGrid.classList.add('hidden');
        DOM.emptyFollowers.classList.remove('hidden');
        if (state.targetFollowers.length > 0) {
            DOM.emptyFollowers.querySelector('p').textContent = 'Keine Profile entsprechen deiner Filterung.';
        } else {
            DOM.emptyFollowers.querySelector('p').textContent = state.followerMode === 'copy' 
                ? 'Gib einen Ziel-Account ein und klicke auf "Follower laden".'
                : 'Klicke auf "Eigene Follows analysieren", um deine Abonnements zu laden.';
        }
        return;
    }
    
    DOM.emptyFollowers.classList.add('hidden');
    DOM.followerListGrid.classList.remove('hidden');
    
    filtered.forEach(user => {
        const card = document.createElement('div');
        
        // Build card classes
        let statusClass = user.status;
        if (user.status === 'followed') statusClass = 'success';
        if (user.status === 'unfollowed') statusClass = 'inactive';
        card.className = `block-item fade-in ${statusClass} ${user.relation === 'blocked' ? 'error' : ''}`;
        card.id = `follower-card-${user.did.replace(':', '_')}`;
        
        let relationLabel = 'Keine';
        let badgeClass = 'block-status-badge none';
        
        if (user.relation === 'blocked') {
            relationLabel = 'Blockiert';
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = 'Mutual';
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = state.followerMode === 'clean' ? 'Abonniert' : 'Folge ich';
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = 'Folgt mir';
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            relationLabel = state.followerMode === 'clean' ? 'Entfolge...' : 'Folge...';
            badgeClass = 'block-status-badge processing';
        } else if (user.status === 'followed') {
            relationLabel = user.relation === 'follower' ? 'Mutual 👥' : 'Gefolgt ✓';
            badgeClass = 'block-status-badge mutual';
        } else if (user.status === 'unfollowed') {
            relationLabel = 'Entfolgt ✓';
            badgeClass = 'block-status-badge none';
        } else if (user.status === 'error') {
            relationLabel = 'Fehler';
            badgeClass = 'block-status-badge error';
        }
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        // Interactive state check
        let isInteractive = false;
        if (state.followerMode === 'copy') {
            isInteractive = user.relation !== 'following' && user.relation !== 'mutual' && user.relation !== 'blocked' && user.status !== 'followed' && !state.isFollowProcessing;
        } else {
            isInteractive = user.status !== 'unfollowed' && !state.isFollowProcessing;
        }
        
        const disabledAttr = isInteractive ? '' : 'disabled';
        
        // Enrich details
        const details = state.detailedProfilesMap.get(user.did);
        let bioHtml = '';
        let statsHtml = '';
        let qualityBadgeHtml = '';
        
        if (details) {
            const isBot = (details.postsCount === 0 && !user.avatar && !details.description) || 
                          (details.followsCount > 500 && details.followersCount < 50 && (details.followsCount / Math.max(1, details.followersCount)) > 5);
            if (isBot) {
                qualityBadgeHtml = html`<span class="block-status-badge spambot" title="Verdacht auf Spam-Bot">⚠️ Bot?</span>`;
            } else if (details.postsCount === 0) {
                qualityBadgeHtml = html`<span class="block-status-badge inactive" title="Inaktiver Account (0 Posts)">💤 Inaktiv</span>`;
            }
            
            if (details.description) {
                bioHtml = html`<div class="follower-bio" title="${details.description}">${details.description}</div>`;
            }
            statsHtml = html`
                <div class="follower-stats">
                    <span>📝 ${details.postsCount} Posts</span>
                    <span>👤 ${details.followersCount} Follower</span>
                </div>
            `;
        }
        
        card.innerHTML = html`
            <label class="checkbox-container">
                <input type="checkbox" ${user.selected && isInteractive ? 'checked' : ''} ${disabledAttr} data-did="${user.did}">
                <span class="checkmark"></span>
            </label>
            ${avatarEl}
            <div class="follower-item-detail">
                <div class="block-name" title="${user.displayName || user.handle}">${user.displayName || user.handle}</div>
                <div class="block-handle">
                    <a href="https://bsky.app/profile/${user.handle}" target="_blank" rel="noopener noreferrer">@${user.handle}</a>
                </div>
                ${bioHtml}
                ${statsHtml}
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-direction: column; justify-content: center; flex-shrink: 0;">
                <span class="${badgeClass}">${relationLabel}</span>
                ${qualityBadgeHtml}
            </div>
        `;
        
        const checkbox = card.querySelector('input[type="checkbox"]');
        if (isInteractive) {
            checkbox.addEventListener('change', (e) => {
                user.selected = e.target.checked;
                updateFollowerStats();
            });
        }
        
        DOM.followerListGrid.appendChild(card);
    });
}
function startFollowingFlow() {
    return batchSafety.preview('follow', state.targetFollowers.filter(u => u.selected && !['following', 'mutual', 'blocked'].includes(u.relation) && u.status !== 'followed'));
}
function startUnfollowingFlow() {
    return batchSafety.preview('unfollow', state.targetFollowers.filter(u => u.selected && u.status !== 'unfollowed'));
}
function updateFollowProgress() {
    const processed = state.followRunTotal - state.followQueue.length;
    const percentage = state.followRunTotal > 0 ? (processed / state.followRunTotal) * 100 : 0;
    
    DOM.followProgressBar.style.width = `${percentage}%`;
    DOM.followProgressText.textContent = `Aktion: ${processed} / ${state.followRunTotal} (${Math.round(percentage)}%)`;
}
function setFollowButtonsDisabled(disabled) {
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
async function processFollowQueue() {
    const CONCURRENCY = 4;
    const THROTTLE_DELAY = 100;
    const workers = [];
    
    const worker = async () => {
        while (state.followQueue.length > 0 && state.isFollowProcessing && !state.isFollowPaused) {
            const currentDid = state.followQueue.shift();
            if (!currentDid) continue;
            
            const user = state.targetFollowers.find(u => u.did === currentDid);
            if (!user) continue;
            
            user.status = 'processing';
            updateFollowerCardUI(user);
            updateFollowProgress();
            
            try {
                await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                
                if (!state.isFollowProcessing || state.isFollowPaused) {
                    state.followQueue.unshift(currentDid);
                    user.status = 'idle';
                    updateFollowerCardUI(user);
                    updateFollowProgress();
                    break;
                }
                
                if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
                    const isMock = state.session && state.session.did === 'did:plc:testuser123';
                    log(`${isMock ? '[Mock]' : '[Dry-Run]'} Würde @${user.handle} folgen.`, 'success');
                    if (isMock) {
                        await new Promise(resolve => setTimeout(resolve, 300));
                    }
                    user.status = 'followed';
                    user.selected = false;
                    state.myFollows.add(user.did);
                } else {
                    log(`Folge @${user.handle}...`, 'info');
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
                    log(`Erfolgreich gefolgt: @${user.handle}`, 'success');
                }
            } catch (err) {
                user.status = 'error';
                log(`Fehler beim Folgen von @${user.handle}: ${getErrorMessage(err)}`, 'error');
            }
            
            updateFollowerCardUI(user);
            updateFollowProgress();
        }
    };
    
    for (let i = 0; i < Math.min(CONCURRENCY, state.followQueue.length); i++) {
        workers.push(worker());
    }
    
    await Promise.all(workers);
    
    if (state.followQueue.length === 0 && state.isFollowProcessing && !state.isFollowPaused) {
        log('Abonnement-Aktionen abgeschlossen!', 'success');
        if (state.currentFollowAction) {
            addActionToHistory(state.currentFollowAction.type, state.currentFollowAction.description, state.currentFollowAction.targets);
            state.currentFollowAction = null;
        }
        finishFollowingFlow();
    }
}
async function processUnfollowQueue() {
    const CONCURRENCY = 4;
    const THROTTLE_DELAY = 100;
    const workers = [];
    
    const worker = async () => {
        while (state.followQueue.length > 0 && state.isFollowProcessing && !state.isFollowPaused) {
            const currentDid = state.followQueue.shift();
            if (!currentDid) continue;
            
            const user = state.targetFollowers.find(u => u.did === currentDid);
            if (!user) continue;
            
            user.status = 'processing';
            updateFollowerCardUI(user);
            updateFollowProgress();
            
            try {
                await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                
                if (!state.isFollowProcessing || state.isFollowPaused) {
                    state.followQueue.unshift(currentDid);
                    user.status = 'idle';
                    updateFollowerCardUI(user);
                    updateFollowProgress();
                    break;
                }
                
                if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
                    const isMock = state.session && state.session.did === 'did:plc:testuser123';
                    log(`${isMock ? '[Mock]' : '[Dry-Run]'} Würde @${user.handle} entfolgen.`, 'success');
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
                        throw new Error(`Follow-Record-Schlüssel für @${user.handle} nicht gefunden. Lade deine Daten neu.`);
                    }
                    
                    log(`Entfolge @${user.handle}...`, 'info');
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
                    log(`Erfolgreich entfolgt: @${user.handle}`, 'success');
                }
            } catch (err) {
                user.status = 'error';
                log(`Fehler beim Entfolgen von @${user.handle}: ${getErrorMessage(err)}`, 'error');
            }
            
            updateFollowerCardUI(user);
            updateFollowProgress();
        }
    };
    
    for (let i = 0; i < Math.min(CONCURRENCY, state.followQueue.length); i++) {
        workers.push(worker());
    }
    
    await Promise.all(workers);
    
    if (state.followQueue.length === 0 && state.isFollowProcessing && !state.isFollowPaused) {
        log('Abonnements-Bereinigung abgeschlossen!', 'success');
        if (state.currentFollowAction) {
            addActionToHistory(state.currentFollowAction.type, state.currentFollowAction.description, state.currentFollowAction.targets);
            state.currentFollowAction = null;
        }
        finishFollowingFlow();
    }
}
function updateFollowerCardUI(user) {
    const card = document.getElementById(`follower-card-${user.did.replace(':', '_')}`);
    if (card) {
        let relationLabel = 'Keine';
        let badgeClass = 'block-status-badge none';
        
        if (user.relation === 'blocked') {
            relationLabel = 'Blockiert';
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = 'Mutual';
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = state.followerMode === 'clean' ? 'Abonniert' : 'Folge ich';
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = 'Folgt mir';
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            relationLabel = state.followerMode === 'clean' ? 'Entfolge...' : 'Folge...';
            badgeClass = 'block-status-badge processing';
            card.className = 'block-item fade-in processing';
        } else if (user.status === 'followed') {
            relationLabel = user.relation === 'follower' ? 'Mutual 👥' : 'Gefolgt ✓';
            badgeClass = 'block-status-badge mutual';
            card.className = 'block-item fade-in success';
        } else if (user.status === 'unfollowed') {
            relationLabel = 'Entfolgt ✓';
            badgeClass = 'block-status-badge none';
            card.className = 'block-item fade-in inactive';
        } else if (user.status === 'error') {
            relationLabel = 'Fehler';
            badgeClass = 'block-status-badge error';
            card.className = 'block-item fade-in error';
        } else {
            let statusClass = user.status;
            if (user.status === 'unfollowed') statusClass = 'inactive';
            card.className = `block-item fade-in ${statusClass} ${user.relation === 'blocked' ? 'error' : ''}`;
        }
        
        const badge = card.querySelector('.block-status-badge');
        if (badge) {
            badge.className = badgeClass;
            badge.textContent = relationLabel;
        }
        
        const checkbox = card.querySelector('input[type="checkbox"]');
        if (checkbox) {
            checkbox.checked = user.selected;
            let isInteractive = false;
            if (state.followerMode === 'copy') {
                isInteractive = user.relation !== 'following' && user.relation !== 'mutual' && user.relation !== 'blocked' && user.status !== 'followed' && !state.isFollowProcessing;
            } else {
                isInteractive = user.status !== 'unfollowed' && !state.isFollowProcessing;
            }
            checkbox.disabled = !isInteractive;
        }
    }
}
function finishFollowingFlow() {
    state.isFollowProcessing = false;
    state.isFollowPaused = false;
    state.followQueue = [];
    
    DOM.followProgressContainer.classList.add('hidden');
    DOM.followExecutionControls.classList.add('hidden');
    
    setFollowButtonsDisabled(false);
    recalculateRelationships();
    renderTargetFollowers();
}
function exportFollowersCSV() {
    if (state.targetFollowers.length === 0) {
        alert('Keine geladenen Accounts zum Exportieren vorhanden.');
        return;
    }
    
    let csvContent = 'DID,Handle,Name,Beziehung,Posts,Followers,Bio\n';
    
    state.targetFollowers.forEach(f => {
        const details = state.detailedProfilesMap.get(f.did) || {};
        const name = (f.displayName || f.handle).replace(/"/g, '""');
        const relation = f.relation;
        const posts = details.postsCount || 0;
        const followers = details.followersCount || 0;
        const bio = (details.description || '').replace(/"/g, '""').replace(/\r?\n/g, ' ');
        
        csvContent += `"${f.did}","${f.handle}","${name}","${relation}",${posts},${followers},"${bio}"\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluesky-follower-export-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    log('Follower-Liste erfolgreich als CSV exportiert.', 'success');
}
function exportFollowersJSON() {
    if (state.targetFollowers.length === 0) {
        alert('Keine geladenen Accounts zum Exportieren vorhanden.');
        return;
    }
    
    const dataToExport = state.targetFollowers.map(f => {
        const details = state.detailedProfilesMap.get(f.did) || {};
        return {
            did: f.did,
            handle: f.handle,
            displayName: f.displayName,
            avatar: f.avatar,
            relation: f.relation,
            description: details.description || '',
            postsCount: details.postsCount || 0,
            followersCount: details.followersCount || 0,
            followsCount: details.followsCount || 0
        };
    });
    
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluesky-follower-export-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    log('Follower-Liste erfolgreich als JSON exportiert.', 'success');
}
async function handleFollowerImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (evt) => {
        try {
            const content = evt.target.result;
            let importedUsers = [];
            
            if (file.name.endsWith('.json')) {
                const parsed = JSON.parse(content);
                if (Array.isArray(parsed)) {
                    parsed.forEach(p => {
                        if (p.did || p.handle) {
                            importedUsers.push({
                                did: p.did || '',
                                handle: p.handle || '',
                                displayName: p.displayName || p.handle || '',
                                avatar: p.avatar || '',
                                relation: p.relation || 'none',
                                status: 'idle',
                                selected: true,
                                postsCount: p.postsCount || 0,
                                followersCount: p.followersCount || 0,
                                followsCount: p.followsCount || 0,
                                description: p.description || ''
                            });
                        }
                    });
                }
            } else if (file.name.endsWith('.csv')) {
                const lines = content.split(/\r?\n/);
                if (lines.length > 1) {
                    for (let i = 1; i < lines.length; i++) {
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
                            } else if (char === ',' && !inQuotes) {
                                parts.push(current.trim());
                                current = '';
                            } else {
                                current += char;
                            }
                        }
                        parts.push(current.trim());
                        
                        if (parts.length >= 2) {
                            const did = parts[0] || '';
                            const handle = parts[1] || '';
                            const displayName = parts[2] || handle || '';
                            const relation = parts[3] || 'none';
                            const postsCount = parseInt(parts[4]) || 0;
                            const followersCount = parseInt(parts[5]) || 0;
                            const description = parts[6] || '';
                            
                            importedUsers.push({
                                did: did,
                                handle: handle,
                                displayName: displayName,
                                avatar: '',
                                relation: relation,
                                status: 'idle',
                                selected: true,
                                postsCount: postsCount,
                                followersCount: followersCount,
                                followsCount: 0,
                                description: description
                            });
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
                    
                    importedUsers.push({
                        did: did,
                        handle: handle || did,
                        displayName: handle || did,
                        avatar: '',
                        relation: 'none',
                        status: 'idle',
                        selected: true,
                        postsCount: 0,
                        followersCount: 0,
                        followsCount: 0,
                        description: ''
                    });
                }
            }
            
            if (importedUsers.length === 0) {
                alert('Keine gültigen Accounts im importierten File gefunden.');
                return;
            }
            
            log(`Importiere ${importedUsers.length} Profile...`, 'system');
            
            let resolvedCount = 0;
            const updatedFollowers = [];
            
            for (const user of importedUsers) {
                if (!user.did) {
                    if (state.session && state.session.did !== 'did:plc:testuser123') {
                        try {
                            const res = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(user.handle)}`);
                            user.did = res.did;
                        } catch (err) {
                            log(`Konnte Handle @${user.handle} nicht auflösen: ${getErrorMessage(err)}`, 'warning');
                            continue;
                        }
                    } else {
                        user.did = `did:plc:imported_${user.handle.replace(/\./g, '_')}`;
                    }
                }
                
                let relation = 'none';
                if (state.blockedUsers.some(u => u.did === user.did && u.status !== 'unblocked')) {
                    relation = 'blocked';
                } else if (state.myFollows.has(user.did) && state.myFollowers.has(user.did)) {
                    relation = 'mutual';
                } else if (state.myFollows.has(user.did)) {
                    relation = 'following';
                } else if (state.myFollowers.has(user.did)) {
                    relation = 'follower';
                }
                
                user.relation = relation;
                
                if (state.followerMode === 'copy') {
                    user.selected = relation !== 'following' && relation !== 'mutual' && relation !== 'blocked';
                } else {
                    user.selected = relation === 'following' || relation === 'mutual';
                }
                
                state.detailedProfilesMap.set(user.did, {
                    did: user.did,
                    description: user.description || '',
                    postsCount: user.postsCount || 0,
                    followersCount: user.followersCount || 0,
                    followsCount: user.followsCount || 0
                });
                
                updatedFollowers.push(user);
                resolvedCount++;
            }
            
            state.targetFollowers = updatedFollowers;
            state.targetCursor = '';
            
            updateFollowerStats();
            renderTargetFollowers();
            
            DOM.emptyFollowers.classList.add('hidden');
            DOM.followerListGrid.classList.remove('hidden');
            
            log(`${resolvedCount} Profile erfolgreich importiert!`, 'success');
            alert(`${resolvedCount} Profile wurden erfolgreich importiert und in die Liste geladen.`);
            
        } catch (err) {
            log(`Fehler beim Parsen der Import-Datei: ${err.message}`, 'error');
            alert(`Fehler beim Parsen: ${err.message}`);
        } finally {
            DOM.inputFollowerImportFile.value = '';
        }
    };
    reader.readAsText(file);
}
function importFollowersCustom() {
    DOM.inputFollowerImportFile.click();
}
async function addSelectedToList() {
    const listName = DOM.inputNewListName.value.trim();
    if (!listName) {
        alert('Bitte gib einen Namen für die neue Liste ein.');
        return;
    }
    
    const listToExport = state.targetFollowers.filter(f => f.selected && f.relation !== 'blocked');
    if (listToExport.length === 0) {
        alert('Bitte wähle mindestens einen Account aus der Liste aus!');
        return;
    }
    
    log(`Erstelle Benutzerliste "${listName}" auf Bluesky...`, 'system');
    
    try {
        if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
            const isMock = state.session && state.session.did === 'did:plc:testuser123';
            log(`${isMock ? '[Mock]' : '[Dry-Run]'} Würde Liste "${listName}" mit ${listToExport.length} Mitgliedern erstellen.`, 'success');
            alert(`${isMock ? '[Mock]' : '[Dry-Run]'} Liste "${listName}" erfolgreich erstellt.`);
            DOM.inputNewListName.value = '';
            return;
        }
        
        const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
            method: 'POST',
            body: JSON.stringify({
                repo: state.session.did,
                collection: 'app.bsky.graph.list',
                record: {
                    $type: 'app.bsky.graph.list',
                    name: listName,
                    purpose: 'app.bsky.graph.defs#curatelist',
                    description: 'Erstellt mit C.T.H.U.L.H.U.',
                    createdAt: new Date().toISOString()
                }
            })
        });
        
        const listUri = createListRes.uri;
        log(`Liste auf Bluesky erstellt: ${listUri}`, 'success');
        
        log(`Füge ${listToExport.length} Mitglieder zur Liste hinzu...`, 'info');
        
        const CONCURRENCY = 4;
        const THROTTLE_DELAY = 100;
        const queue = [...listToExport];
        const workers = [];
        
        const worker = async () => {
            while (queue.length > 0) {
                const user = queue.shift();
                if (!user) continue;
                
                try {
                    await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                    await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                        method: 'POST',
                        body: JSON.stringify({
                            repo: state.session.did,
                            collection: 'app.bsky.graph.listitem',
                            record: {
                                $type: 'app.bsky.graph.listitem',
                                subject: user.did,
                                list: listUri,
                                createdAt: new Date().toISOString()
                            }
                        })
                    });
                    log(`Mitglied hinzugefügt: @${user.handle}`, 'success');
                } catch (err) {
                    log(`Fehler bei @${user.handle} (Liste): ${getErrorMessage(err)}`, 'error');
                }
            }
        };
        
        for (let i = 0; i < Math.min(CONCURRENCY, queue.length); i++) {
            workers.push(worker());
        }
        
        await Promise.all(workers);
        log(`Liste erfolgreich erstellt und gefüllt!`, 'success');
        alert(`Liste "${listName}" wurde erfolgreich mit ${listToExport.length} Mitgliedern auf Bluesky angelegt!`);
        DOM.inputNewListName.value = '';
    } catch (err) {
        log(`Fehler beim Erstellen der Liste: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    }
}
function switchFollowerMode(mode) {
    if (state.isFollowProcessing) {
        alert('Aktion läuft gerade, bitte warten oder abbrechen.');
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
        DOM.followersControlTitle.textContent = 'Ziel-Account & Status';
        DOM.followerListTitle.textContent = 'Follower des Ziel-Accounts';
        DOM.emptyFollowersText.textContent = 'Gib einen Ziel-Account ein und klicke auf "Follower laden".';
        DOM.labelStatMutual.textContent = 'Mutuals';
        DOM.labelStatBlocked.textContent = 'Blockiert';
        DOM.btnFollowSelected.classList.remove('hidden');
        DOM.btnUnfollowSelected.classList.add('hidden');
        DOM.followActionInfo.textContent = 'Markiere die Accounts in der Liste, denen du folgen möchtest, und klicke auf "Markierten Accounts folgen".';
    } else {
        DOM.btnModeCopy.classList.remove('active');
        DOM.btnModeClean.classList.add('active');
        DOM.followersTargetFormWrapper.classList.add('hidden');
        DOM.unfollowCleanerWrapper.classList.remove('hidden');
        DOM.followersControlTitle.textContent = 'Eigene Follows & Status';
        DOM.followerListTitle.textContent = 'Eigene abonniert-Liste';
        DOM.emptyFollowersText.textContent = 'Klicke auf "Eigene Follows analysieren", um deine Abonnements zu laden.';
        DOM.labelStatMutual.textContent = 'Backfollows';
        DOM.labelStatBlocked.textContent = 'Non-Mutuals';
        DOM.btnFollowSelected.classList.add('hidden');
        DOM.btnUnfollowSelected.classList.remove('hidden');
        DOM.followActionInfo.textContent = 'Markiere die Accounts in der Liste, denen du entfolgen möchtest, und klicke auf "Markierten Accounts entfolgen".';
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
        log('Aktion pausiert. Aktuelle Abrufe werden beendet...', 'warning');
        DOM.btnFollowPause.classList.add('hidden');
        DOM.btnFollowResume.classList.remove('hidden');
    });

    DOM.btnFollowResume.addEventListener('click', () => {
        if (!state.isFollowProcessing || !state.isFollowPaused) return;
        state.isFollowPaused = false;
        log('Aktion fortgesetzt...', 'system');
        DOM.btnFollowPause.classList.remove('hidden');
        DOM.btnFollowResume.classList.add('hidden');
        if (state.followerMode === 'clean') {
            processUnfollowQueue();
        } else {
            processFollowQueue();
        }
    });

    DOM.btnFollowCancel.addEventListener('click', () => {
        if (confirm('Möchtest du den Vorgang abbrechen? Bereits durchgeführte Änderungen bleiben erhalten.')) {
            log('Aktion abgebrochen.', 'warning');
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