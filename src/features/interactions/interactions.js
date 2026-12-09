// Interaktions-Auditor.
import { batchSafety } from '../safety/safety-ui.js';
import { interactionsState } from './interactions-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';
import { onStoresReset } from '../../shared/store.js';
import { t } from '../../shared/i18n.js';

// --- TAB 5: INTERACTION AUDITOR LOGIC ---

export function initInteractionsTab() {
    DOM.btnLoadReplies.addEventListener('click', fetchPostReplies);
    DOM.selectInteractionFilter.addEventListener('change', renderInteractionReplies);
    
    DOM.btnInteractSelectAll.addEventListener('click', () => {
        const filtered = getFilteredReplies();
        filtered.forEach(r => {
            if (r.status !== 'blocked' && r.status !== 'followed') {
                r.selected = true;
            }
        });
        updateInteractStats();
        renderInteractionReplies();
    });
    
    DOM.btnInteractDeselectAll.addEventListener('click', () => {
        interactionsState.replies.forEach(r => r.selected = false);
        updateInteractStats();
        renderInteractionReplies();
    });
    
    DOM.btnInteractBlockSelected.addEventListener('click', () => runBulkInteractionAction('block'));
    DOM.btnInteractFollowSelected.addEventListener('click', () => runBulkInteractionAction('follow'));
}
export async function fetchMyRecentPosts() {
    if (!state.session) return;
    
    DOM.selectUserPosts.innerHTML = html`<option value="" disabled selected>${t('interactions.beitraege_werden_geladen')}</option>`;
    
    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            interactionsState.posts = [
                { uri: 'at://did:plc:testuser123/app.bsky.feed.post/post1', text: 'C.T.H.U.L.H.U. v1.1.0 Release! 🚀 #bluesky', createdAt: '2026-06-24T06:00:00.000Z' },
                { uri: 'at://did:plc:testuser123/app.bsky.feed.post/post2', text: 'Wie findet ihr die neuen Reinigungs-Features?', createdAt: '2026-06-23T15:30:00.000Z' }
            ];
        } else {
            const res = await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.feed.getAuthorFeed?actor=${state.session.did}&limit=15`);
            const feed = res.feed || [];
            interactionsState.posts = feed
                .filter(item => item.post && item.post.author.did === state.session.did)
                .map(item => ({
                    uri: item.post.uri,
                    cid: item.post.cid,
                    text: item.post.record.text || '',
                    createdAt: item.post.record.createdAt
                }));
        }
        
        DOM.selectUserPosts.innerHTML = '';
        if (interactionsState.posts.length === 0) {
            DOM.selectUserPosts.innerHTML = html`<option value="" disabled>${t('interactions.keine_eigenen_beitraege')}</option>`;
            return;
        }
        
        interactionsState.posts.forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.uri;
            const date = new Date(p.createdAt).toLocaleDateString(t.locale);
            const textPreview = p.text.length > 50 ? p.text.substring(0, 50) + '...' : p.text;
            opt.textContent = `[${date}] ${textPreview}`;
            DOM.selectUserPosts.appendChild(opt);
        });
        
    } catch (err) {
        log(t('interactions.fehler_beim_laden_deiner_beitraege', { error: getErrorMessage(err) }), 'warning');
        DOM.selectUserPosts.innerHTML = html`<option value="" disabled>${t('interactions.fehler_beim_laden_kurz')}</option>`;
    }
}
async function fetchPostReplies() {
    const postUri = DOM.selectUserPosts.value;
    if (!postUri) {
        alert(t('interactions.bitte_waehle_zuerst_einen_beitrag'));
        return;
    }
    
    DOM.btnLoadReplies.disabled = true;
    DOM.btnLoadReplies.querySelector('.spinner').classList.remove('hidden');
    DOM.loadingInteractions.classList.remove('hidden');
    DOM.emptyInteractions.classList.add('hidden');
    DOM.interactionsListGrid.classList.add('hidden');
    
    log(t('interactions.lade_kommentare_des_beitrags'), 'system');
    
    try {
        interactionsState.replies = [];
        
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            
            const mockReplies = [
                { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', text: 'Sehr cooles Tool, gefällt mir richtig gut! 🌟', relation: 'mutual' },
                { did: 'did:plc:target3', handle: 'target-none.bsky.social', displayName: 'Target None (Bot)', text: 'Earn $5000 daily! Simple tasks. Click telegram link in bio or DM me on whatsapp +12345!', relation: 'none' },
                { did: 'did:plc:target1', handle: 'target-following.bsky.social', displayName: 'Target Following', text: 'Kann ich das auch lokal hosten?', relation: 'following' }
            ];
            
            interactionsState.replies = mockReplies.map(r => {
                const spamRegex = /(whatsapp|telegram|dm me|money|crypto|invest|earn|whatsapp me|\+1)/i;
                const isSpam = spamRegex.test(r.text);
                
                if (!state.detailedProfilesMap.has(r.did)) {
                    state.detailedProfilesMap.set(r.did, {
                        did: r.did,
                        description: isSpam ? '' : 'User Bio description.',
                        postsCount: isSpam ? 0 : 120,
                        followersCount: 15,
                        followsCount: isSpam ? 1800 : 100
                    });
                }
                
                return {
                    did: r.did,
                    handle: r.handle,
                    displayName: r.displayName || r.handle,
                    avatar: '',
                    relation: r.relation,
                    status: 'idle',
                    selected: isSpam,
                    replyText: r.text,
                    isSpam: isSpam
                };
            });
            
        } else {
            const res = await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.feed.getPostThread?uri=${encodeURIComponent(postUri)}`);
            const thread = res.thread || {};
            const replies = thread.replies || [];
            
            const replyActors = [];
            
            const extractReplies = (items) => {
                items.forEach(reply => {
                    if (reply.post && reply.post.author) {
                        const actor = reply.post.author;
                        const text = reply.post.record ? (reply.post.record.text || '') : '';
                        
                        const spamRegex = /(whatsapp|telegram|dm me|money|crypto|invest|earn|whatsapp me|\+1)/i;
                        const isSpam = spamRegex.test(text);
                        
                        replyActors.push({
                            did: actor.did,
                            handle: actor.handle,
                            displayName: actor.displayName || actor.handle,
                            avatar: actor.avatar || '',
                            text: text,
                            isSpam: isSpam
                        });
                    }
                    if (reply.replies && reply.replies.length > 0) {
                        extractReplies(reply.replies);
                    }
                });
            };
            
            extractReplies(replies);
            
            log(t('interactions.kommentare_extrahiert_lade_details', { count: replyActors.length }), 'info');
            
            const uniqueDids = [...new Set(replyActors.map(r => r.did))];
            const profiles = await fetchDetailedProfiles(uniqueDids.slice(0, 100));
            
            profiles.forEach(p => {
                state.detailedProfilesMap.set(p.did, {
                    did: p.did,
                    description: p.description || '',
                    postsCount: p.postsCount || 0,
                    followersCount: p.followersCount || 0,
                    followsCount: p.followsCount || 0
                });
            });
            
            const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
            
            replyActors.forEach(actor => {
                const profile = profiles.find(p => p.did === actor.did);
                if (!profile) return;
                
                let relation = 'none';
                if (blockedDids.has(actor.did)) relation = 'blocked';
                else if (state.myFollows.has(actor.did) && state.myFollowers.has(actor.did)) relation = 'mutual';
                else if (state.myFollows.has(actor.did)) relation = 'following';
                else if (state.myFollowers.has(actor.did)) relation = 'follower';
                
                interactionsState.replies.push({
                    did: actor.did,
                    handle: actor.handle,
                    displayName: actor.displayName,
                    avatar: actor.avatar,
                    relation: relation,
                    status: 'idle',
                    selected: actor.isSpam,
                    replyText: actor.text,
                    isSpam: actor.isSpam
                });
            });
        }
        
        updateInteractStats();
        renderInteractionReplies();
        log(t('interactions.kommentare_erfolgreich_geladen_und_analy'), 'success');
        
    } catch (err) {
        log(t('interactions.fehler_bei_kommentar_abruf', { error: getErrorMessage(err) }), 'error');
        alert(t('interactions.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnLoadReplies.disabled = false;
        DOM.btnLoadReplies.querySelector('.spinner').classList.add('hidden');
        DOM.loadingInteractions.classList.add('hidden');
    }
}
function getFilteredReplies() {
    const filter = DOM.selectInteractionFilter.value;
    return interactionsState.replies.filter(r => {
        if (filter === 'spam') return r.isSpam;
        if (filter === 'non-follow') return r.relation === 'none' || r.relation === 'follower';
        return true;
    });
}
function updateInteractStats() {
    let spam = 0;
    let potential = 0;
    let selected = 0;
    
    interactionsState.replies.forEach(r => {
        if (r.isSpam) spam++;
        if (r.relation === 'none' || r.relation === 'follower') potential++;
        if (r.selected) selected++;
    });
    
    DOM.statInteractSpam.textContent = spam;
    DOM.statInteractPotential.textContent = potential;
    DOM.statInteractSelected.textContent = selected;
}
export function renderInteractionReplies() {
    DOM.interactionsListGrid.innerHTML = '';
    const filtered = getFilteredReplies();
    DOM.interactVisibleCountBadge.textContent = `${filtered.length} von ${interactionsState.replies.length} angezeigt`;
    
    if (filtered.length === 0) {
        DOM.interactionsListGrid.classList.add('hidden');
        DOM.emptyInteractions.classList.remove('hidden');
        return;
    }
    
    DOM.emptyInteractions.classList.add('hidden');
    DOM.interactionsListGrid.classList.remove('hidden');
    
    filtered.forEach((user, index) => {
        const card = document.createElement('div');
        let statusClass = user.status;
        if (user.status === 'blocked') statusClass = 'error';
        if (user.status === 'followed') statusClass = 'success';
        card.className = `block-item fade-in ${statusClass}`;
        
        let relationLabel = t('interactions.keine');
        let badgeClass = 'block-status-badge none';
        if (user.relation === 'blocked') {
            relationLabel = t('interactions.blockiert');
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = t('interactions.mutual');
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = t('interactions.folge_ich');
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = t('interactions.folgt_mir');
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            relationLabel = t('interactions.aktion_laeuft');
            badgeClass = 'block-status-badge processing';
        }
        
        let spamBadge = user.isSpam ? html`<span class="block-status-badge spambot" style="margin-top: 3px;">${t('interactions.spam_verdacht')}</span>` : '';
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        const isInteractive = user.status !== 'blocked' && user.status !== 'followed';
        
        card.innerHTML = html`
            <label class="checkbox-container">
                <input type="checkbox" ${user.selected && isInteractive ? 'checked' : ''} ${isInteractive ? '' : 'disabled'} data-index="${index}">
                <span class="checkmark"></span>
            </label>
            ${avatarEl}
            <div class="follower-item-detail">
                <div class="block-name" title="${user.displayName}">${user.displayName}</div>
                <div class="block-handle">
                    <a href="https://bsky.app/profile/${user.handle}" target="_blank" rel="noopener noreferrer">@${user.handle}</a>
                </div>
                <div style="font-size: 0.8rem; background: rgba(0,0,0,0.2); padding: 8px; border-radius: var(--radius-sm); margin: 5px 0; border: 1px dashed var(--card-border); color: var(--text-primary); max-height: 80px; overflow-y: auto;">
                    "${user.replyText}"
                </div>
                <div style="display: flex; gap: 5px; flex-wrap: wrap;">
                    <span class="${badgeClass}">${relationLabel}</span>
                    ${spamBadge}
                </div>
            </div>
        `;
        
        const cb = card.querySelector('input[type="checkbox"]');
        if (cb) {
            cb.addEventListener('change', () => {
                user.selected = cb.checked;
                updateInteractStats();
            });
        }
        
        DOM.interactionsListGrid.appendChild(card);
    });
}
async function runBulkInteractionAction(actionType) {
    return batchSafety.preview(actionType === 'block' ? 'block' : 'follow', interactionsState.replies.filter(u => u.selected));
}

// Nach dem Abmelden leere Ansicht zeigen.
onStoresReset(() => renderInteractionReplies());
