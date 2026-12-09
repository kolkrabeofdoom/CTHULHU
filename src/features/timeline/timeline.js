// Timeline-Filter.
import { batchSafety } from '../safety/safety-ui.js';
import { timelineState } from './timeline-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';
import { onStoresReset } from '../../shared/store.js';
import { t } from '../../shared/i18n.js';

// --- 3. TIMELINE SIFTER LOGIC ---
export function initTimelineTab() {
    DOM.btnAnalyzeFeed.addEventListener('click', fetchTimelineFeed);
    DOM.selectTimelineFilter.addEventListener('change', renderTimelineActors);
    
    DOM.btnTimelineSelectAll.addEventListener('click', () => {
        const filtered = getFilteredTimelineActors();
        filtered.forEach(a => {
            if (a.status !== 'muted' && a.relation !== 'blocked') {
                a.selected = true;
            }
        });
        updateTimelineStats();
        renderTimelineActors();
    });
    
    DOM.btnTimelineDeselectAll.addEventListener('click', () => {
        timelineState.actors.forEach(a => a.selected = false);
        updateTimelineStats();
        renderTimelineActors();
    });
    
    DOM.btnTimelineMuteSelected.addEventListener('click', startTimelineMuteFlow);
}
export async function fetchTimelineFeed() {
    if (!state.session) return;
    
    DOM.btnAnalyzeFeed.disabled = true;
    DOM.btnAnalyzeFeed.querySelector('.spinner').classList.remove('hidden');
    DOM.loadingTimeline.classList.remove('hidden');
    DOM.emptyTimeline.classList.add('hidden');
    DOM.timelineListGrid.classList.add('hidden');
    
    log(t('timeline.lade_timeline_beitraege_zur_analyse'), 'system');
    
    try {
        timelineState.actors = [];
        
        const isMock = state.session.did === 'did:plc:testuser123';
        const source = DOM.selectFeedSource.value;
        
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            
            const mockActors = [
                { did: 'did:plc:reposter1', handle: 'repost-machine.bsky.social', displayName: 'Repost Machine 🤖', avatar: '', postsCount: 15, repostCount: 14, quoteCount: 1, relation: 'none' },
                { did: 'did:plc:troll3', handle: 'quote-master.bsky.social', displayName: 'Quote Master 📢', avatar: '', postsCount: 12, repostCount: 2, quoteCount: 10, relation: 'none' },
                { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', avatar: '', postsCount: 10, repostCount: 1, quoteCount: 0, relation: 'mutual' },
                { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Protected Friend', avatar: '', postsCount: 8, repostCount: 0, quoteCount: 0, relation: 'following' }
            ];
            
            timelineState.actors = mockActors.map(a => ({
                ...a,
                status: 'idle',
                selected: (a.repostCount / a.postsCount) >= 0.5
            }));
            
            timelineState.actors.forEach(a => {
                state.detailedProfilesMap.set(a.did, {
                    did: a.did,
                    description: 'Timeline actor description.',
                    postsCount: a.postsCount * 10,
                    followersCount: 100,
                    followsCount: 200
                });
            });
            
        } else {
            let feedItems = [];
            
            if (source === 'timeline') {
                const res = await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.feed.getTimeline?limit=50`);
                feedItems = res.feed || [];
            } else {
                const res = await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.feed.getAuthorFeed?actor=${state.session.did}&limit=50`);
                feedItems = res.feed || [];
            }
            
            log(t('timeline.beitraege_geladen_analysiere_verteilung', { count: feedItems.length }), 'info');
            
            const actorMap = new Map();
            
            feedItems.forEach(item => {
                if (!item.post) return;
                
                // Bei Reposts zählt, wer repostet hat (reason.by), nicht der Originalautor.
                const isRepost = !!(item.reason && item.reason.$type === 'app.bsky.feed.defs#reasonRepost' && item.reason.by);
                const actor = isRepost ? item.reason.by : item.post.author;
                if (!actor || actor.did === state.session.did) return;
                
                // Ein Zitat gehört dem Originalautor, nicht dem Repostenden.
                const isQuote = !isRepost && !!(item.post.record && item.post.record.embed && item.post.record.embed.$type === 'app.bsky.embed.record');
                
                if (!actorMap.has(actor.did)) {
                    actorMap.set(actor.did, {
                        did: actor.did,
                        handle: actor.handle,
                        displayName: actor.displayName || actor.handle,
                        avatar: actor.avatar || '',
                        postsCount: 0,
                        repostCount: 0,
                        quoteCount: 0
                    });
                }
                
                const entry = actorMap.get(actor.did);
                entry.postsCount++;
                if (isRepost) entry.repostCount++;
                if (isQuote) entry.quoteCount++;
            });
            
            const actors = Array.from(actorMap.values());
            if (actors.length === 0) {
                timelineState.actors = [];
            } else {
                const uniqueDids = actors.map(a => a.did);
                log(t('timeline.lade_profile_fuer_timeline_benutzer', { count: actors.length }), 'info');
                const profiles = await fetchDetailedProfiles(uniqueDids.slice(0, 100));
                
                const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
                
                timelineState.actors = actors.map(a => {
                    const p = profiles.find(profile => profile.did === a.did);
                    
                    let relation = 'none';
                    if (blockedDids.has(a.did)) relation = 'blocked';
                    else if (state.myFollows.has(a.did) && state.myFollowers.has(a.did)) relation = 'mutual';
                    else if (state.myFollows.has(a.did)) relation = 'following';
                    else if (state.myFollowers.has(a.did)) relation = 'follower';
                    
                    if (p) {
                        state.detailedProfilesMap.set(a.did, {
                            did: a.did,
                            description: p.description || '',
                            postsCount: p.postsCount || 0,
                            followersCount: p.followersCount || 0,
                            followsCount: p.followsCount || 0
                        });
                    }
                    
                    return {
                        did: a.did,
                        handle: a.handle,
                        displayName: a.displayName || a.handle,
                        avatar: a.avatar,
                        relation: relation,
                        status: 'idle',
                        selected: (a.repostCount / a.postsCount) >= 0.5 && relation !== 'blocked',
                        postsCount: a.postsCount,
                        repostCount: a.repostCount,
                        quoteCount: a.quoteCount
                    };
                });
            }
        }
        
        updateTimelineStats();
        renderTimelineActors();
        log(t('timeline.timeline_analyse_abgeschlossen'), 'success');
        
    } catch (err) {
        log(t('timeline.fehler_bei_timeline_analyse', { error: getErrorMessage(err) }), 'error');
        alert(t('timeline.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnAnalyzeFeed.disabled = false;
        DOM.btnAnalyzeFeed.querySelector('.spinner').classList.add('hidden');
        DOM.loadingTimeline.classList.add('hidden');
    }
}
function getFilteredTimelineActors() {
    const filter = DOM.selectTimelineFilter.value;
    return timelineState.actors.filter(a => {
        if (filter === 'heavy-reposts') return (a.repostCount / a.postsCount) >= 0.5;
        if (filter === 'quotes') return a.quoteCount > 0;
        return true;
    });
}
function updateTimelineStats() {
    let totalReposts = 0;
    let totalPosts = 0;
    let heavyReposts = 0;
    
    timelineState.actors.forEach(a => {
        totalPosts += a.postsCount;
        totalReposts += a.repostCount;
        if ((a.repostCount / a.postsCount) >= 0.5) {
            heavyReposts++;
        }
    });
    
    const percentageStr = totalPosts > 0 ? Math.round((totalReposts / totalPosts) * 100) + '%' : '0%';
    DOM.statTimelineReposts.textContent = percentageStr;
    DOM.statTimelineHeavyReposters.textContent = heavyReposts;
    DOM.statTimelineSelected.textContent = timelineState.actors.filter(a => a.selected).length;
}
export function renderTimelineActors() {
    DOM.timelineListGrid.innerHTML = '';
    const filtered = getFilteredTimelineActors();
    DOM.timelineVisibleCountBadge.textContent = `${filtered.length} von ${timelineState.actors.length} angezeigt`;
    
    if (filtered.length === 0) {
        DOM.timelineListGrid.classList.add('hidden');
        DOM.emptyTimeline.classList.remove('hidden');
        return;
    }
    
    DOM.emptyTimeline.classList.add('hidden');
    DOM.timelineListGrid.classList.remove('hidden');
    
    filtered.forEach((user) => {
        const card = document.createElement('div');
        let statusClass = user.status;
        if (user.status === 'muted') statusClass = 'inactive';
        card.className = `tl-card fade-in ${statusClass}`;
        
        let relationLabel = t('timeline.keine');
        if (user.relation === 'blocked') {
            relationLabel = t('timeline.blockiert');
        } else if (user.relation === 'mutual') {
            relationLabel = t('timeline.mutual');
        } else if (user.relation === 'following') {
            relationLabel = t('timeline.folge_ich');
        } else if (user.relation === 'follower') {
            relationLabel = t('timeline.folgt_mir');
        }
        
        if (user.status === 'processing') {
            relationLabel = 'Mute...';
        } else if (user.status === 'muted') {
            relationLabel = t('timeline.stumm');
        }
        
        
        const repostPct = Math.round((user.repostCount / user.postsCount) * 100);
        const repostBarWidth = Math.min(100, repostPct);
        const repostBarColor = repostPct >= 75 ? '#ef4444' : repostPct >= 50 ? '#f59e0b' : '#10b981';
        
        const isInteractive = user.status !== 'muted' && user.relation !== 'blocked';
        
        const quoteInfo = user.quoteCount > 0 
            ? html`<div class="tl-post-count">${t('timeline.quote_posts', { quotes: user.quoteCount, posts: user.postsCount })}</div>` 
            : html`<div class="tl-post-count">${t('timeline.reposts_von_posts', { reposts: user.repostCount, posts: user.postsCount })}
               <span class="tl-repost-pct" style="color:${repostBarColor}">${repostPct}%</span></div>
               <div class="tl-progress-bar-wrap"><div class="tl-progress-bar" style="width:${repostBarWidth}%; background:${repostBarColor}"></div></div>`;
        
        card.innerHTML = html`
            <div class="tl-card-header">
                <div class="tl-card-name-block">
                    <div class="tl-card-name">${user.displayName}</div>
                    <div class="tl-card-handle">(${user.handle})</div>
                </div>
                <label class="tl-checkbox-label">
                    <input type="checkbox" class="tl-checkbox" ${user.selected && isInteractive ? 'checked' : ''} ${isInteractive ? '' : 'disabled'} data-did="${user.did}">
                </label>
            </div>
            ${quoteInfo}
            <div class="tl-relation-row">
                <span class="tl-relation-badge tl-relation-${user.relation}">${relationLabel}</span>
                ${user.status === 'muted' ? html`<span class="tl-relation-badge tl-relation-muted">${t('timeline.stumm')}</span>` : ''}
            </div>
        `;
        
        const cb = card.querySelector('input[type="checkbox"]');
        if (cb) {
            cb.addEventListener('change', () => {
                user.selected = cb.checked;
                updateTimelineStats();
            });
        }
        
        DOM.timelineListGrid.appendChild(card);
    });
}
async function startTimelineMuteFlow() {
    return batchSafety.preview('mute', timelineState.actors.filter(u => u.selected && u.status !== 'muted'));
}

// Nach dem Abmelden leere Ansicht zeigen.
onStoresReset(() => renderTimelineActors());
