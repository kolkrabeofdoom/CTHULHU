// Überlappungs-Finder.
import { batchSafety } from '../safety/safety-ui.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { resolveHandleOrDid } from '../../shared/identity.js';
import { log } from '../../shared/log.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

// --- TAB 3: OVERLAP ANALYZER LOGIC ---

export function initOverlapTab() {
    DOM.overlapForm.addEventListener('submit', (e) => {
        e.preventDefault();
        fetchOverlapFollowers();
    });
    
    DOM.btnOverlapSelectAll.addEventListener('click', () => {
        const filtered = getFilteredOverlapFollowers();
        filtered.forEach(f => {
            if (f.relation !== 'following' && f.relation !== 'mutual' && f.relation !== 'blocked' && f.status !== 'followed') {
                f.selected = true;
            }
        });
        updateOverlapStats();
        renderOverlapFollowers();
    });
    
    DOM.btnOverlapDeselectAll.addEventListener('click', () => {
        state.overlapFollowers.forEach(f => f.selected = false);
        updateOverlapStats();
        renderOverlapFollowers();
    });
    
    DOM.btnOverlapFollowSelected.addEventListener('click', startOverlapFollowFlow);
    DOM.overlapSearchInput.addEventListener('input', renderOverlapFollowers);
}
async function fetchOverlapFollowers() {
    const handle1 = DOM.overlapTarget1.value.trim();
    const handle2 = DOM.overlapTarget2.value.trim();
    const handle3 = DOM.overlapTarget3.value.trim();
    
    if (!handle1 || !handle2) {
        alert(t('overlap.bitte_gib_mindestens_zwei_ziel'));
        return;
    }
    
    DOM.btnLoadOverlap.disabled = true;
    DOM.btnLoadOverlap.querySelector('.spinner').classList.remove('hidden');
    DOM.loadingOverlap.classList.remove('hidden');
    DOM.emptyOverlap.classList.add('hidden');
    DOM.overlapListGrid.classList.add('hidden');
    
    log(t('overlap.berechne_schnittmenge_der_follower'), 'system');
    
    try {
        let did1, did2, did3;
        
        // Mock Mode Check
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            
            const mockOverlap = [
                { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Protected Account 🛡️', relation: 'blocked', targets: [handle1, handle2] },
                { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', relation: 'mutual', targets: [handle1, handle2] },
                { did: 'did:plc:target1', handle: 'target-following.bsky.social', displayName: 'Target Following', relation: 'following', targets: [handle1, handle2] },
                { did: 'did:plc:target3', handle: 'target-none.bsky.social', displayName: 'Target None', relation: 'none', targets: [handle1, handle2] },
                { did: 'did:plc:target4', handle: 'target-none2.bsky.social', displayName: 'Target None 2', relation: 'none', targets: [handle1, handle2] }
            ];
            
            state.overlapFollowers = mockOverlap.map(f => ({
                did: f.did,
                handle: f.handle,
                displayName: f.displayName,
                avatar: '',
                relation: f.relation,
                status: 'idle',
                selected: f.relation === 'none',
                targetsFollowed: f.targets
            }));
            
            state.overlapFollowers.forEach(f => {
                if (!state.detailedProfilesMap.has(f.did)) {
                    state.detailedProfilesMap.set(f.did, {
                        did: f.did,
                        description: f.did === 'did:plc:target3' ? '' : 'Mocked intersection profile description.',
                        postsCount: f.did === 'did:plc:target3' || f.did === 'did:plc:target4' ? 0 : 50,
                        followersCount: 15,
                        followsCount: f.did === 'did:plc:target3' ? 1500 : 10
                    });
                }
            });
            
        } else {
            // Live Mode handle resolve
            did1 = await resolveHandleOrDid(handle1);
            did2 = await resolveHandleOrDid(handle2);
            if (handle3) did3 = await resolveHandleOrDid(handle3);
            
            log(t('overlap.hole_follower_von', { handle1 }), 'info');
            const followers1 = await getActorFollowersList(did1);
            log(t('overlap.hole_follower_von_2', { handle2 }), 'info');
            const followers2 = await getActorFollowersList(did2);
            
            let intersectedDids = followers1.filter(did => followers2.includes(did));
            
            if (handle3 && did3) {
                log(t('overlap.hole_follower_von_3', { handle3 }), 'info');
                const followers3 = await getActorFollowersList(did3);
                intersectedDids = intersectedDids.filter(did => followers3.includes(did));
            }
            
            log(t('overlap.schnittmenge_berechnet_gemeinsame_profil', { count: intersectedDids.length }), 'success');
            
            if (intersectedDids.length === 0) {
                state.overlapFollowers = [];
            } else {
                const profiles = await fetchDetailedProfiles(intersectedDids); // Vergleiche alle Accounts (Cap aufgehoben)
                
                const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
                
                state.overlapFollowers = profiles.map(p => {
                    let relation = 'none';
                    if (blockedDids.has(p.did)) relation = 'blocked';
                    else if (state.myFollows.has(p.did) && state.myFollowers.has(p.did)) relation = 'mutual';
                    else if (state.myFollows.has(p.did)) relation = 'following';
                    else if (state.myFollowers.has(p.did)) relation = 'follower';
                    
                    state.detailedProfilesMap.set(p.did, {
                        did: p.did,
                        description: p.description || '',
                        postsCount: p.postsCount || 0,
                        followersCount: p.followersCount || 0,
                        followsCount: p.followsCount || 0
                    });
                    
                    const targets = [handle1, handle2];
                    if (handle3) targets.push(handle3);
                    
                    return {
                        did: p.did,
                        handle: p.handle,
                        displayName: p.displayName || p.handle,
                        avatar: p.avatar || '',
                        relation: relation,
                        status: 'idle',
                        selected: relation !== 'following' && relation !== 'mutual' && relation !== 'blocked',
                        targetsFollowed: targets
                    };
                });
            }
        }
        
        updateOverlapStats();
        renderOverlapFollowers();
        
    } catch (err) {
        log(t('overlap.fehler_bei_ueberlappungs_abfrage', { error: getErrorMessage(err) }), 'error');
        alert(t('overlap.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnLoadOverlap.disabled = false;
        DOM.btnLoadOverlap.querySelector('.spinner').classList.add('hidden');
        DOM.loadingOverlap.classList.add('hidden');
    }
}
async function getActorFollowersList(did) {
    let cursor = '';
    const followers = [];
    let page = 1;
    do {
        let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getFollowers?actor=${did}&limit=100`;
        if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
        const res = await apiFetch(url);
        if (res.followers) {
            res.followers.forEach(f => followers.push(f.did));
        }
        cursor = res.cursor;
        page++;
        if (page > 15) break; // limit to 1500 per target
    } while (cursor);
    return followers;
}
function getFilteredOverlapFollowers() {
    const query = DOM.overlapSearchInput.value.toLowerCase().trim();
    return state.overlapFollowers.filter(f => {
        const details = state.detailedProfilesMap.get(f.did) || {};
        return f.handle.toLowerCase().includes(query) || 
               (f.displayName || '').toLowerCase().includes(query) ||
               (details.description || '').toLowerCase().includes(query);
    });
}
function updateOverlapStats() {
    const total = state.overlapFollowers.length;
    const selected = state.overlapFollowers.filter(f => f.selected).length;
    DOM.statOverlapLoaded.textContent = total;
    DOM.statOverlapSelected.textContent = selected;
}
export function renderOverlapFollowers() {
    DOM.overlapListGrid.innerHTML = '';
    const filtered = getFilteredOverlapFollowers();
    DOM.overlapVisibleCountBadge.textContent = `${filtered.length} von ${state.overlapFollowers.length} angezeigt`;
    
    if (filtered.length === 0) {
        DOM.overlapListGrid.classList.add('hidden');
        DOM.emptyOverlap.classList.remove('hidden');
        if (state.overlapFollowers.length > 0) {
            DOM.emptyOverlap.querySelector('p').textContent = t('overlap.keine_profile_entsprechen_deiner_filteru');
        } else {
            DOM.emptyOverlap.querySelector('p').textContent = t('overlap.gib_mindestens_zwei_ziel_accounts');
        }
        return;
    }
    
    DOM.emptyOverlap.classList.add('hidden');
    DOM.overlapListGrid.classList.remove('hidden');
    
    filtered.forEach(user => {
        const card = document.createElement('div');
        let statusClass = user.status;
        if (user.status === 'followed') statusClass = 'success';
        card.className = `block-item fade-in ${statusClass} ${user.relation === 'blocked' ? 'error' : ''}`;
        
        let relationLabel = t('overlap.keine');
        let badgeClass = 'block-status-badge none';
        if (user.relation === 'blocked') {
            relationLabel = t('overlap.blockiert');
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = t('overlap.mutual');
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = t('overlap.folge_ich');
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = t('overlap.folgt_mir');
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            relationLabel = 'Folge...';
            badgeClass = 'block-status-badge processing';
        } else if (user.status === 'followed') {
            relationLabel = t('overlap.gefolgt');
            badgeClass = 'block-status-badge mutual';
        }
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        const isInteractive = user.relation !== 'following' && user.relation !== 'mutual' && user.relation !== 'blocked' && user.status !== 'followed';
        
        const details = state.detailedProfilesMap.get(user.did) || {};
        const bioHtml = details.description ? html`<div class="follower-bio" title="${details.description}">${details.description}</div>` : '';
        const statsHtml = html`
            <div class="follower-stats">
                <span>${t('fol_view.posts', { count: details.postsCount || 0 })}</span>
                <span>${t('fol_view.follower', { count: details.followersCount || 0 })}</span>
            </div>
        `;
        
        const targetString = user.targetsFollowed.map(target => `@${target.split('.')[0]}`).join(' & ');
        const targetBadge = html`<span class="block-status-badge" style="background: rgba(139, 92, 246, 0.15); color: #c084fc; border-color: rgba(139, 92, 246, 0.3); margin-top: 3px;">${t('overlap.folgt_zielen', { targets: targetString })}</span>`;
        
        card.innerHTML = html`
            <label class="checkbox-container">
                <input type="checkbox" ${user.selected && isInteractive ? 'checked' : ''} ${isInteractive ? '' : 'disabled'} data-did="${user.did}">
                <span class="checkmark"></span>
            </label>
            ${avatarEl}
            <div class="follower-item-detail">
                <div class="block-name" title="${user.displayName}">${user.displayName}</div>
                <div class="block-handle">
                    <a href="https://bsky.app/profile/${user.handle}" target="_blank" rel="noopener noreferrer">@${user.handle}</a>
                </div>
                ${bioHtml}
                ${statsHtml}
                <div style="display: flex; gap: 5px; flex-wrap: wrap;">
                    <span class="${badgeClass}">${relationLabel}</span>
                    ${targetBadge}
                </div>
            </div>
        `;
        
        const cb = card.querySelector('input[type="checkbox"]');
        if (cb) {
            cb.addEventListener('change', () => {
                user.selected = cb.checked;
                updateOverlapStats();
            });
        }
        
        DOM.overlapListGrid.appendChild(card);
    });
}
function startOverlapFollowFlow() {
    return batchSafety.preview('follow', state.overlapFollowers.filter(u => u.selected && u.status !== 'followed'));
}

