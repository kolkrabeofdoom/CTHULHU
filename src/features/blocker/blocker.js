// Massen-Blocker.
import { addActionToHistory } from '../history/history.js';
import { fetchMyLists } from '../lists/lists.js';
import { batchSafety } from '../safety/safety-ui.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { resolveHandleOrDid } from '../../shared/identity.js';
import { log } from '../../shared/log.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';

// --- BLOCKER FEATURE LOGIC ---

function parsePostUrl(url) {
    try {
        const cleanUrl = url.trim().split('?')[0];
        const match = cleanUrl.match(/\/profile\/([^/]+)\/post\/([^/]+)/);
        if (!match) return null;
        return {
            actor: decodeURIComponent(match[1]),
            rkey: decodeURIComponent(match[2])
        };
    } catch (e) {
        return null;
    }
}
async function blockSingleUser() {
    const actor = DOM.blockerSingleIdentifier.value.trim();
    if (!actor) {
        showBlockerSingleError('Bitte gib einen Handle oder DID ein.');
        return;
    }
    
    hideBlockerSingleError();
    DOM.btnBlockerSingleBlock.disabled = true;
    
    try {
        if (!state.session) {
            throw new Error('Du musst eingeloggt sein.');
        }
        
        const isMock = state.session.did === 'did:plc:testuser123';
        const targetDid = isMock 
            ? (actor === 'protected-user.bsky.social' || actor === 'did:plc:protected1' ? 'did:plc:protected1' : 
               (actor === 'target-follower.bsky.social' || actor === 'did:plc:target2' ? 'did:plc:target2' : 'did:plc:singleuser123')) 
            : await resolveHandleOrDid(actor);
        const targetHandle = isMock ? actor : (actor.startsWith('did:') ? targetDid : actor);
        
        await batchSafety.preview('block', [{ did: targetDid, handle: targetHandle }]);
    } catch (err) {
        const errMsg = getErrorMessage(err);
        showBlockerSingleError(`Fehler beim Blockieren: ${errMsg}`);
        log(`Fehler beim Blockieren von @${actor}: ${errMsg}`, 'error');
    } finally {
        DOM.btnBlockerSingleBlock.disabled = false;
    }
}
function showBlockerSingleError(msg) {
    DOM.blockerSingleError.textContent = msg;
    DOM.blockerSingleError.classList.remove('hidden');
}
function hideBlockerSingleError() {
    DOM.blockerSingleError.textContent = '';
    DOM.blockerSingleError.classList.add('hidden');
}
async function enrichBlockerWithProfiles(candidates) {
    if (candidates.length === 0) return;
    
    if (state.session && state.session.did === 'did:plc:testuser123') {
        const mockProfilesDetail = [
            { did: 'did:plc:protected1', description: 'Software developer and retro computing enthusiast. Protect me!', postsCount: 150, followersCount: 1200, followsCount: 800 },
            { did: 'did:plc:regular3', description: 'Just posting random stuff. Sarcasm included.', postsCount: 5, followersCount: 10, followsCount: 50 },
            { did: 'did:plc:target1', description: 'Official account of Target Following.', postsCount: 4200, followersCount: 99000, followsCount: 1500 },
            { did: 'did:plc:target2', description: 'Follower profile test.', postsCount: 12, followersCount: 5, followsCount: 100 },
            { did: 'did:plc:target3', description: '', postsCount: 0, followersCount: 0, followsCount: 2500 },
            { did: 'did:plc:target4', description: 'Inactive account.', postsCount: 0, followersCount: 3, followsCount: 9 },
            { did: 'did:plc:liker1', description: 'Just someone who likes stuff.', postsCount: 89, followersCount: 200, followsCount: 120 },
            { did: 'did:plc:liker2', description: 'Another post liker.', postsCount: 0, followersCount: 12, followsCount: 300 }
        ];
        
        mockProfilesDetail.forEach(p => {
            state.detailedProfilesMap.set(p.did, p);
        });
        
        renderBlockerCandidates();
        return;
    }
    
    const dids = candidates.map(f => f.did);
    log(`Lade Details für ${dids.length} Blocker-Kandidaten-Profile...`, 'info');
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
        log(`Details für ${profiles.length} Blocker-Kandidaten-Profile geladen.`, 'success');
        renderBlockerCandidates();
    } catch (err) {
        log(`Warnung beim Laden der Blocker-Kandidaten-Profildetails: ${getErrorMessage(err)}`, 'warning');
    }
}
async function fetchBlockerFollowers(append = false) {
    const target = DOM.blockerFollowersIdentifier.value.trim();
    if (!target) return;
    
    if (!append) {
        state.blockerCandidates = [];
        state.blockerCursor = '';
        state.blockerSource = 'followers';
        state.blockerSourceTarget = target;
        state.blockerSourceTargetDid = '';
        DOM.blockerListGrid.innerHTML = '';
        DOM.btnBlockerFollowersLoad.disabled = true;
        DOM.btnBlockerFollowersLoad.querySelector('span').classList.add('hidden');
        DOM.btnBlockerFollowersLoad.querySelector('.spinner').classList.remove('hidden');
        DOM.loadingBlocker.classList.remove('hidden');
        DOM.emptyBlocker.classList.add('hidden');
        DOM.blockerListGrid.classList.add('hidden');
        DOM.btnBlockerLoadMore.classList.add('hidden');
        DOM.btnBlockerLoadAll.classList.add('hidden');
    }
    
    if (state.session && state.session.did === 'did:plc:testuser123') {
        await new Promise(resolve => setTimeout(resolve, 800));
        
        const mockFollowers = [
            { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Protected Account 🛡️', avatar: '' },
            { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', avatar: '' },
            { did: 'did:plc:target1', handle: 'target-following.bsky.social', displayName: 'Target Following', avatar: '' },
            { did: 'did:plc:target2', handle: 'target-follower.bsky.social', displayName: 'Target Follower', avatar: '' },
            { did: 'did:plc:target3', handle: 'target-none.bsky.social', displayName: 'Target None', avatar: '' },
            { did: 'did:plc:target4', handle: 'target-none2.bsky.social', displayName: 'Target None 2', avatar: '' },
            { did: 'did:plc:mutual1', handle: 'mutual-user.bsky.social', displayName: 'Mutual User 👥', avatar: '' }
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
            
            if (!state.blockerCandidates.some(existing => existing.did === f.did)) {
                state.blockerCandidates.push({
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'blocked' && relation !== 'mutual'
                });
            }
        });
        
        await enrichBlockerWithProfiles(state.blockerCandidates);
        updateBlockerStats();
        renderBlockerCandidates();
        
        DOM.btnBlockerFollowersLoad.disabled = false;
        DOM.btnBlockerFollowersLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerFollowersLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
        log(`Mock-Follower für @${target} erfolgreich geladen.`, 'success');
        return;
    }
    
    let cleanTarget = target;
    if (cleanTarget.startsWith('@')) {
        cleanTarget = cleanTarget.substring(1);
    }
    
    log(`Hole Follower von @${cleanTarget}...`, 'system');
    try {
        if (!state.blockerSourceTargetDid) {
            state.blockerSourceTargetDid = state.session && state.session.did === 'did:plc:testuser123'
                ? 'did:plc:targetfollower123'
                : await resolveHandleOrDid(cleanTarget);
        }
        
        let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getFollowers?actor=${encodeURIComponent(state.blockerSourceTargetDid)}&limit=100`;
        if (state.blockerCursor) {
            url += `&cursor=${encodeURIComponent(state.blockerCursor)}`;
        }
        
        const data = await apiFetch(url);
        const followers = data.followers || [];
        state.blockerCursor = data.cursor || '';
        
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
            
            if (!state.blockerCandidates.some(existing => existing.did === f.did)) {
                const item = {
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'blocked' && relation !== 'mutual'
                };
                state.blockerCandidates.push(item);
                newItems.push(item);
            }
        });
        
        updateBlockerStats();
        renderBlockerCandidates();
        
        if (newItems.length > 0) {
            await enrichBlockerWithProfiles(newItems);
        }
        
        if (state.blockerCursor) {
            DOM.btnBlockerLoadMore.classList.remove('hidden');
            DOM.btnBlockerLoadAll.classList.remove('hidden');
        } else {
            DOM.btnBlockerLoadMore.classList.add('hidden');
            DOM.btnBlockerLoadAll.classList.add('hidden');
        }
    } catch (err) {
        log(`Fehler beim Laden der Follower: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    } finally {
        DOM.btnBlockerFollowersLoad.disabled = false;
        DOM.btnBlockerFollowersLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerFollowersLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
    }
}
async function fetchBlockerLikers(append = false) {
    const url = DOM.blockerPostUrl.value.trim();
    if (!url) return;
    
    if (!append) {
        state.blockerCandidates = [];
        state.blockerCursor = '';
        state.blockerSource = 'likes';
        state.blockerSourceTarget = url;
        DOM.blockerListGrid.innerHTML = '';
        DOM.btnBlockerPostLoad.disabled = true;
        DOM.btnBlockerPostLoad.querySelector('span').classList.add('hidden');
        DOM.btnBlockerPostLoad.querySelector('.spinner').classList.remove('hidden');
        DOM.loadingBlocker.classList.remove('hidden');
        DOM.emptyBlocker.classList.add('hidden');
        DOM.blockerListGrid.classList.add('hidden');
        DOM.btnBlockerLoadMore.classList.add('hidden');
        DOM.btnBlockerLoadAll.classList.add('hidden');
    }
    
    if (state.session && state.session.did === 'did:plc:testuser123') {
        await new Promise(resolve => setTimeout(resolve, 800));
        
        const mockLikers = [
            { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Protected Account 🛡️', avatar: '' },
            { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', avatar: '' },
            { did: 'did:plc:liker1', handle: 'active-liker.bsky.social', displayName: 'Active Liker', avatar: '' },
            { did: 'did:plc:liker2', handle: 'silent-liker.bsky.social', displayName: 'Silent Liker', avatar: '' },
            { did: 'did:plc:mutual1', handle: 'mutual-user.bsky.social', displayName: 'Mutual User 👥', avatar: '' }
        ];
        
        const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
        
        mockLikers.forEach(f => {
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
            
            if (!state.blockerCandidates.some(existing => existing.did === f.did)) {
                state.blockerCandidates.push({
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'blocked' && relation !== 'mutual'
                });
            }
        });
        
        await enrichBlockerWithProfiles(state.blockerCandidates);
        updateBlockerStats();
        renderBlockerCandidates();
        
        DOM.btnBlockerPostLoad.disabled = false;
        DOM.btnBlockerPostLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerPostLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
        log(`Mock-Liker für Beitrag erfolgreich geladen.`, 'success');
        return;
    }
    
    const parsed = parsePostUrl(url);
    if (!parsed) {
        alert('Ungültiges Post-URL-Format. Erwartetes Format: https://bsky.app/profile/name/post/rkey');
        DOM.btnBlockerPostLoad.disabled = false;
        DOM.btnBlockerPostLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerPostLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
        return;
    }
    
    try {
        const did = await resolveHandleOrDid(parsed.actor);
        const postUri = `at://${did}/app.bsky.feed.post/${parsed.rkey}`;
        
        log(`Lade Liker für Beitrag ${postUri}...`, 'system');
        let fetchUrl = `${state.session.serverUrl}/xrpc/app.bsky.feed.getLikes?uri=${encodeURIComponent(postUri)}&limit=100`;
        if (state.blockerCursor) {
            fetchUrl += `&cursor=${encodeURIComponent(state.blockerCursor)}`;
        }
        
        const data = await apiFetch(fetchUrl);
        const likes = data.likes || [];
        state.blockerCursor = data.cursor || '';
        
        log(`Es wurden ${likes.length} Liker geladen.`, 'info');
        
        const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
        const newItems = [];
        
        likes.forEach(like => {
            const f = like.actor;
            if (!f) return;
            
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
            
            if (!state.blockerCandidates.some(existing => existing.did === f.did)) {
                const item = {
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'blocked' && relation !== 'mutual'
                };
                state.blockerCandidates.push(item);
                newItems.push(item);
            }
        });
        
        updateBlockerStats();
        renderBlockerCandidates();
        
        if (newItems.length > 0) {
            await enrichBlockerWithProfiles(newItems);
        }
        
        if (state.blockerCursor) {
            DOM.btnBlockerLoadMore.classList.remove('hidden');
            DOM.btnBlockerLoadAll.classList.remove('hidden');
        } else {
            DOM.btnBlockerLoadMore.classList.add('hidden');
            DOM.btnBlockerLoadAll.classList.add('hidden');
        }
    } catch (err) {
        log(`Fehler beim Laden der Liker: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    } finally {
        DOM.btnBlockerPostLoad.disabled = false;
        DOM.btnBlockerPostLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerPostLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
    }
}
async function loadMoreBlockerCandidates() {
    if (state.isBlockerFetching) return;
    state.isBlockerFetching = true;
    
    if (state.blockerSource === 'followers') {
        await fetchBlockerFollowers(true);
    } else if (state.blockerSource === 'likes') {
        await fetchBlockerLikers(true);
    }
    state.isBlockerFetching = false;
}
async function loadAllBlockerCandidates() {
    if (state.isBlockerFetching) return;
    state.isBlockerFetching = true;
    
    log('Lade alle verbleibenden Kandidaten... Dies kann einen Moment dauern.', 'system');
    
    let count = 0;
    while (state.blockerCursor && count < 10) {
        if (state.blockerSource === 'followers') {
            await fetchBlockerFollowers(true);
        } else if (state.blockerSource === 'likes') {
            await fetchBlockerLikers(true);
        }
        count++;
        await new Promise(resolve => setTimeout(resolve, 300));
    }
    
    log('Alle verfügbaren Kandidaten geladen.', 'success');
    state.isBlockerFetching = false;
}
export function renderBlockerCandidates() {
    DOM.blockerListGrid.innerHTML = '';
    
    DOM.blockerVisibleCountBadge.textContent = `${state.blockerCandidates.length} geladen`;
    
    if (state.blockerCandidates.length === 0) {
        DOM.blockerListGrid.classList.add('hidden');
        DOM.emptyBlocker.classList.remove('hidden');
        return;
    }
    
    DOM.emptyBlocker.classList.add('hidden');
    DOM.blockerListGrid.classList.remove('hidden');
    
    state.blockerCandidates.forEach(user => {
        const card = document.createElement('div');
        
        let statusClass = user.status;
        if (user.status === 'blocked') statusClass = 'error';
        card.className = `block-item fade-in ${statusClass}`;
        card.id = `blocker-card-${user.did.replace(':', '_')}`;
        
        let relationLabel = 'Keine';
        let badgeClass = 'block-status-badge none';
        
        if (user.relation === 'blocked') {
            relationLabel = 'Bereits blockiert';
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = 'Mutual (Geschützt)';
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = 'Folge ich';
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = 'Folgt mir (Geschützt)';
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            relationLabel = 'Blockiere...';
            badgeClass = 'block-status-badge processing';
        } else if (user.status === 'blocked') {
            relationLabel = 'Blockiert ✓';
            badgeClass = 'block-status-badge blocked';
        } else if (user.status === 'error') {
            relationLabel = 'Fehler';
            badgeClass = 'block-status-badge error';
        }
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        let isInteractive = user.status !== 'blocked' && user.relation !== 'blocked' && !state.isBlockerProcessing;
        const disabledAttr = isInteractive ? '' : 'disabled';
        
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
        
        const cb = card.querySelector('input[type="checkbox"]');
        if (cb) {
            cb.addEventListener('change', () => {
                user.selected = cb.checked;
                updateBlockerStats();
            });
        }
        
        DOM.blockerListGrid.appendChild(card);
    });
}
export function updateBlockerStats() {
    const loaded = state.blockerCandidates.length;
    const selected = state.blockerCandidates.filter(u => u.selected && u.status !== 'blocked' && u.relation !== 'blocked' && u.relation !== 'mutual' && u.relation !== 'follower').length;
    const success = state.blockerCandidates.filter(u => u.status === 'blocked').length;
    const error = state.blockerCandidates.filter(u => u.status === 'error').length;
    
    DOM.statBlockerLoaded.textContent = loaded;
    DOM.statBlockerSelected.textContent = selected;
    DOM.statBlockerSuccess.textContent = success;
    DOM.statBlockerError.textContent = error;
    
    const hasSelectable = state.blockerCandidates.some(u => u.status !== 'blocked' && u.relation !== 'blocked' && u.relation !== 'mutual' && u.relation !== 'follower');
    DOM.btnBlockerSelectAll.disabled = !hasSelectable || state.isBlockerProcessing;
    DOM.btnBlockerDeselectAll.disabled = !hasSelectable || state.isBlockerProcessing;
    DOM.btnBlockerBlockSelected.disabled = selected === 0 || state.isBlockerProcessing;
    DOM.btnBlockerBlockAll.disabled = !hasSelectable || state.isBlockerProcessing;
}
function startBlockerFlow(users) {
    return batchSafety.preview('block', users);
}
async function processBlockerQueue() {
    const CONCURRENCY = 4;
    const THROTTLE_DELAY = 100;
    const workers = [];
    
    const worker = async () => {
        while (state.blockerQueue.length > 0 && state.isBlockerProcessing && !state.isBlockerPaused) {
            const currentDid = state.blockerQueue.shift();
            if (!currentDid) continue;
            
            const user = state.blockerCandidates.find(u => u.did === currentDid);
            if (!user) continue;
            
            if (user.relation === 'mutual' || user.relation === 'follower') {
                log(`Massen-Block: Überspringe Follower/Mutual: @${user.handle}`, 'warning');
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
                
                if (!state.isBlockerProcessing || state.isBlockerPaused) {
                    state.blockerQueue.unshift(currentDid);
                    user.status = 'idle';
                    renderBlockerCandidates();
                    updateBlockerProgress();
                    break;
                }
                
                if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
                    const isMock = state.session && state.session.did === 'did:plc:testuser123';
                    log(`${isMock ? '[Mock]' : '[Dry-Run]'} Würde @${user.handle} blockieren.`, 'success');
                    if (isMock) {
                        await new Promise(resolve => setTimeout(resolve, 300));
                    }
                    user.status = 'blocked';
                    user.selected = false;
                } else {
                    log(`Blockiere @${user.handle}...`, 'info');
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
                    log(`Erfolgreich blockiert: @${user.handle}`, 'success');
                }
            } catch (err) {
                user.status = 'error';
                log(`Fehler beim Blockieren von @${user.handle}: ${getErrorMessage(err)}`, 'error');
            }
            
            renderBlockerCandidates();
            updateBlockerProgress();
            updateBlockerStats();
        }
    };
    
    for (let i = 0; i < Math.min(CONCURRENCY, state.blockerQueue.length); i++) {
        workers.push(worker());
    }
    
    await Promise.all(workers);
    
    if (state.blockerQueue.length === 0 && state.isBlockerProcessing && !state.isBlockerPaused) {
        log('Blockier-Aktionen abgeschlossen!', 'success');
        
        const blockedUsers = state.blockerCandidates.filter(u => u.status === 'blocked');
        if (blockedUsers.length > 0) {
            const targets = blockedUsers.map(u => ({ did: u.did, handle: u.handle }));
            addActionToHistory('block', `Massen-Block: ${blockedUsers.length} Accounts blockiert`, targets);
        }
        
        state.isBlockerProcessing = false;
        
        DOM.blockerProgressContainer.classList.add('hidden');
        DOM.blockerExecutionControls.classList.add('hidden');
        
        DOM.btnBlockerSingleBlock.disabled = false;
        DOM.btnBlockerFollowersLoad.disabled = false;
        DOM.btnBlockerPostLoad.disabled = false;
        
        updateBlockerStats();
        alert('Massen-Blockier-Vorgang abgeschlossen.');
    }
}
function updateBlockerProgress() {
    if (state.blockerRunTotal === 0) return;
    const processed = state.blockerRunTotal - state.blockerQueue.length;
    const pct = Math.round((processed / state.blockerRunTotal) * 100);
    DOM.blockerProgressBar.style.width = `${pct}%`;
    DOM.blockerProgressText.textContent = `Fortschritt: ${processed} / ${state.blockerRunTotal} verarbeitet (${pct}%)`;
}
function pauseBlockerFlow() {
    if (!state.isBlockerProcessing || state.isBlockerPaused) return;
    state.isBlockerPaused = true;
    DOM.btnBlockerPause.classList.add('hidden');
    DOM.btnBlockerResume.classList.remove('hidden');
    log('Blockier-Vorgang pausiert.', 'warning');
}
function resumeBlockerFlow() {
    if (!state.isBlockerProcessing || !state.isBlockerPaused) return;
    state.isBlockerPaused = false;
    DOM.btnBlockerPause.classList.remove('hidden');
    DOM.btnBlockerResume.classList.add('hidden');
    log('Blockier-Vorgang fortgesetzt...', 'info');
    processBlockerQueue();
}
function cancelBlockerFlow() {
    if (!state.isBlockerProcessing) return;
    state.isBlockerProcessing = false;
    state.isBlockerPaused = false;
    state.blockerQueue = [];
    DOM.blockerProgressContainer.classList.add('hidden');
    DOM.blockerExecutionControls.classList.add('hidden');
    
    DOM.btnBlockerSingleBlock.disabled = false;
    DOM.btnBlockerFollowersLoad.disabled = false;
    DOM.btnBlockerPostLoad.disabled = false;
    
    log('Blockier-Vorgang abgebrochen.', 'error');
    updateBlockerStats();
}
export function populateBlockerListsDropdown() {
    if (!DOM.blockerListSelect) return;
    DOM.blockerListSelect.innerHTML = '';
    
    if (state.userLists.length === 0) {
        DOM.blockerListSelect.innerHTML = html`<option value="" disabled>Keine Listen gefunden</option>`;
        return;
    }
    
    state.userLists.forEach(l => {
        const opt = document.createElement('option');
        opt.value = l.uri;
        opt.textContent = l.name;
        DOM.blockerListSelect.appendChild(opt);
    });
}
async function addBlockerCandidatesToList(existingListUri = null, newListName = null) {
    const listToExport = state.blockerCandidates.filter(u => u.status !== 'blocked');
    if (listToExport.length === 0) {
        alert('Keine Kandidaten zum Hinzufügen geladen!');
        return;
    }
    
    let listUri = existingListUri;
    
    try {
        if (newListName) {
            log(`Erstelle Liste "${newListName}" auf Bluesky...`, 'system');
            if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
                const isMock = state.session && state.session.did === 'did:plc:testuser123';
                log(`${isMock ? '[Mock]' : '[Dry-Run]'} Liste "${newListName}" erstellt.`, 'success');
                alert(`Liste "${newListName}" erfolgreich erstellt.`);
                
                // Mock add to state
                const mockListUri = `at://${state.session.did}/app.bsky.graph.list/mocklist_${Date.now()}`;
                state.userLists.push({
                    uri: mockListUri,
                    rkey: mockListUri.split('/').pop(),
                    name: newListName,
                    purpose: 'app.bsky.graph.defs#modlist',
                    description: 'Erstellt mit C.T.H.U.L.H.U.'
                });
                populateBlockerListsDropdown();
                DOM.blockerListSelect.value = mockListUri;
                DOM.blockerListNewName.value = '';
                return;
            }
            
            const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.list',
                    record: {
                        $type: 'app.bsky.graph.list',
                        name: newListName,
                        purpose: 'app.bsky.graph.defs#modlist',
                        description: 'Erstellt mit C.T.H.U.L.H.U.',
                        createdAt: new Date().toISOString()
                    }
                })
            });
            listUri = createListRes.uri;
            log(`Liste erstellt: ${listUri}`, 'success');
            
            // Reload user lists
            await fetchMyLists();
            DOM.blockerListSelect.value = listUri;
            DOM.blockerListNewName.value = '';
        }
        
        if (!listUri) {
            alert('Bitte wähle eine Liste aus oder gib einen Namen für eine neue Liste ein.');
            return;
        }
        
        const selectedList = state.userLists.find(l => l.uri === listUri);
        const displayName = selectedList ? selectedList.name : 'Liste';
        
        log(`Füge ${listToExport.length} Kandidaten zu "${displayName}" hinzu...`, 'info');
        
        if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
            const isMock = state.session && state.session.did === 'did:plc:testuser123';
            log(`${isMock ? '[Mock]' : '[Dry-Run]'} Fügte ${listToExport.length} Kandidaten hinzu.`, 'success');
            alert(`${listToExport.length} Kandidaten wurden zur Liste "${displayName}" hinzugefügt.`);
            return;
        }
        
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
                    log(`Kandidat hinzugefügt: @${user.handle}`, 'success');
                } catch (err) {
                    log(`Fehler bei @${user.handle} (Liste): ${getErrorMessage(err)}`, 'error');
                }
            }
        };
        
        for (let i = 0; i < Math.min(CONCURRENCY, queue.length); i++) {
            workers.push(worker());
        }
        
        await Promise.all(workers);
        log(`Hinzufügen zu Liste "${displayName}" abgeschlossen!`, 'success');
        alert(`${listToExport.length} Kandidaten wurden zur Liste "${displayName}" hinzugefügt.`);
        
    } catch (err) {
        log(`Fehler beim Listen-Vorgang: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    }
}
export function initBlockerTab() {
    DOM.btnBlockerSingleBlock.addEventListener('click', blockSingleUser);
    
    DOM.btnBlockerFollowersLoad.addEventListener('click', async () => {
        const target = DOM.blockerFollowersIdentifier.value.trim();
        if (!target) {
            alert('Bitte gib einen Handle oder DID ein.');
            return;
        }
        await fetchBlockerFollowers(false);
    });
    
    DOM.btnBlockerPostLoad.addEventListener('click', async () => {
        const url = DOM.blockerPostUrl.value.trim();
        if (!url) {
            alert('Bitte gib eine Post-URL ein.');
            return;
        }
        await fetchBlockerLikers(false);
    });
    
    DOM.btnBlockerSelectAll.addEventListener('click', () => {
        state.blockerCandidates.forEach(u => {
            if (u.status !== 'blocked' && u.relation !== 'blocked' && u.relation !== 'mutual') {
                u.selected = true;
            }
        });
        updateBlockerStats();
        renderBlockerCandidates();
    });
    
    DOM.btnBlockerDeselectAll.addEventListener('click', () => {
        state.blockerCandidates.forEach(u => u.selected = false);
        updateBlockerStats();
        renderBlockerCandidates();
    });
    
    DOM.btnBlockerBlockSelected.addEventListener('click', () => {
        const toBlock = state.blockerCandidates.filter(u => u.selected && u.status !== 'blocked' && u.relation !== 'blocked');
        if (toBlock.length === 0) return;
        startBlockerFlow(toBlock);
    });
    
    DOM.btnBlockerBlockAll.addEventListener('click', () => {
        const toBlock = state.blockerCandidates.filter(u => u.status !== 'blocked' && u.relation !== 'blocked');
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
            alert('Bitte wähle eine bestehende Liste aus.');
            return;
        }
        addBlockerCandidatesToList(existingListUri, null);
    });

    DOM.btnBlockerCreateNewList.addEventListener('click', () => {
        const newListName = DOM.blockerListNewName.value.trim();
        if (!newListName) {
            alert('Bitte gib einen Namen für die neue Liste ein.');
            return;
        }
        addBlockerCandidatesToList(null, newListName);
    });
}