// Geister-Auditor: Daten laden und Soft-Blocks.
import { ghostAuditUI } from './ghost-ui.js';
import { batchSafety } from '../safety/safety-ui.js';
import { ghostsState } from './ghosts-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { fetchPages } from '../../shared/paginate.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';
import { onStoresReset } from '../../shared/store.js';
import { t } from '../../shared/i18n.js';

// --- TAB 4: GHOST AUDITOR LOGIC ---

export function initGhostsTab() {
    DOM.btnAnalyzeGhosts.addEventListener('click', runGhostsAudit);
    if (DOM.ghostsSearchInput) {
        DOM.ghostsSearchInput.addEventListener('input', renderGhostFollowers);
    }
    
    DOM.btnGhostsSelectAll.addEventListener('click', () => {
        getFilteredGhostFollowers().forEach(f => {
            if (f.status !== 'unfollowed' && !ghostAuditUI.isReviewed(f)) {
                f.selected = true;
            }
        });
        updateGhostsStats();
        renderGhostFollowers();
    });
    
    DOM.btnGhostsDeselectAll.addEventListener('click', () => {
        ghostsState.followers.forEach(f => f.selected = false);
        updateGhostsStats();
        renderGhostFollowers();
    });
    
    DOM.btnGhostsSoftblockSelected.addEventListener('click', startSoftBlockingFlow);
}
async function fetchLastPostDate(did) {
    try {
        const url = `${state.session.serverUrl}/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(did)}&limit=1`;
        const data = await apiFetch(url);
        if (data && data.feed && data.feed.length > 0) {
            return data.feed[0].reason?.indexedAt || data.feed[0].post.record.createdAt;
        }
    } catch (err) {
        // Ignorieren
    }
    return null;
}
async function fetchLastPostDatesInParallel(dids, onProgress) {
    const results = new Map();
    const limit = 8;
    let activeCount = 0;
    let index = 0;
    
    return new Promise((resolve) => {
        async function next() {
            if (index >= dids.length) {
                if (activeCount === 0) {
                    resolve(results);
                }
                return;
            }
            
            const currentIdx = index++;
            const did = dids[currentIdx];
            activeCount++;
            
            try {
                const date = await fetchLastPostDate(did);
                results.set(did, date);
            } catch (err) {
                results.set(did, null);
            }
            
            activeCount--;
            onProgress(results.size, dids.length);
            next();
        }
        
        for (let i = 0; i < Math.min(limit, dids.length); i++) {
            next();
        }
    });
}
async function runGhostsAudit() {
    DOM.btnAnalyzeGhosts.disabled = true;
    DOM.btnAnalyzeGhosts.querySelector('.spinner').classList.remove('hidden');
    DOM.loadingGhosts.classList.remove('hidden');
    DOM.emptyGhosts.classList.add('hidden');
    DOM.ghostsListGrid.classList.add('hidden');
    
    if (DOM.ghostsSearchInput) DOM.ghostsSearchInput.value = '';
    const checkInactivity = DOM.checkboxGhostsInactivity?.checked || false;
    log(t('ghosts_ui.starte_follower_audit'), 'system');
    
    try {
        ghostsState.followers = [];
        ghostsState.auditPartial = false;
        
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            
            const mockAudited = [
                { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', relation: 'mutual' },
                { did: 'did:plc:target2', handle: 'target-follower.bsky.social', displayName: 'Target Follower', relation: 'follower' },
                { did: 'did:plc:target3', handle: 'target-none.bsky.social', displayName: 'Profil ohne Bio', relation: 'follower' },
                { did: 'did:plc:target4', handle: 'target-none2.bsky.social', displayName: 'Lesendes Profil', relation: 'follower' },
                { did: 'did:plc:zombie1', handle: 'zombie-spammer.bsky.social', displayName: 'Profil mit vielen Follows', relation: 'follower' }
            ];
            
            ghostsState.followers = mockAudited.map(f => {
                let posts = 45;
                let followers = 5;
                let follows = 10;
                let desc = 'Follower Bio';
                let lastPost = null;
                
                if (f.did === 'did:plc:regular3') {
                    lastPost = new Date().toISOString();
                } else if (f.did === 'did:plc:zombie1') {
                    lastPost = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
                    follows = 900; followers = 20;
                } else if (f.did === 'did:plc:target2') {
                    lastPost = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString(); // 120 days ago -> inactive
                } else if (f.did === 'did:plc:target3') {
                    posts = 0;
                    followers = 5;
                    follows = 2000;
                    desc = '';
                } else if (f.did === 'did:plc:target4') {
                    posts = 0;
                    followers = 5;
                    follows = 10;
                    desc = 'Inactive Bio';
                }
                
                const details = {
                    did: f.did,
                    description: desc,
                    postsCount: posts,
                    followersCount: followers,
                    followsCount: follows,
                    lastPostDate: lastPost
                };
                state.detailedProfilesMap.set(f.did, details);
                
                return {
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName,
                    avatar: '',
                    relation: f.relation,
                    status: 'idle',
                    selected: false
                };
            });
            
        } else {
            log(t('ghosts_ui.rufe_deine_follower_liste_ab'), 'info');
            const followerDids = [];
            const followerProfiles = new Map();
            const { truncated } = await fetchPages(`${state.session.serverUrl}/xrpc/app.bsky.graph.getFollowers?actor=${state.session.did}&limit=100`, { maxPages: 30, onPage: data => {
                if (data.followers) {
                    data.followers.forEach(f => {
                        followerDids.push(f.did);
                        followerProfiles.set(f.did, f);
                        {
                            state.detailedProfilesMap.set(f.did, {
                                did: f.did,
                                description: f.description || '',
                                postsCount: undefined,
                                followersCount: undefined,
                                followsCount: undefined
                            });
                        }
                    });
                }
            } });
            ghostsState.auditPartial = truncated; // Report the existing 3000-account limit.
            
            log(t('ghosts_ui.follower_gefunden_lade_profildetails', { count: followerDids.length }), 'info');
            
            const profiles = await fetchDetailedProfiles(followerDids); // Alle Profiles laden
            
            profiles.forEach(p => {
                state.detailedProfilesMap.set(p.did, {
                    did: p.did,
                    description: p.description || '',
                    postsCount: p.postsCount,
                    followersCount: p.followersCount,
                    followsCount: p.followsCount
                });
            });
            
            if (checkInactivity) {
                const activeDidsToCheck = profiles.filter(p => p.postsCount > 0).map(p => p.did);
                if (activeDidsToCheck.length > 0) {
                    log(t('ghosts_ui.pruefe_aktivitaetsdatum_fuer_aktive_prof', { count: activeDidsToCheck.length }), 'info');
                    DOM.ghostsProgressContainer.classList.remove('hidden');
                    const lastPostDates = await fetchLastPostDatesInParallel(activeDidsToCheck, (current, total) => {
                        const pct = Math.round((current / total) * 100);
                        DOM.ghostsProgressBar.style.width = `${pct}%`;
                        DOM.ghostsProgressText.textContent = t('ghosts_ui.pruefe_aktivitaetsdaten', { current, total, pct });
                    });
                    
                    lastPostDates.forEach((date, did) => {
                        const existing = state.detailedProfilesMap.get(did);
                        if (existing) {
                            existing.lastPostDate = date;
                        }
                    });
                    DOM.ghostsProgressContainer.classList.add('hidden');
                }
            }
            
            const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
            
            followerDids.forEach(did => {
                const profile = profiles.find(p => p.did === did) || followerProfiles.get(did);
                if (!profile) return;
                
                let relation = 'follower';
                if (blockedDids.has(did)) relation = 'blocked';
                else if (state.myFollows.has(did)) relation = 'mutual';
                
                ghostsState.followers.push({
                    did: did,
                    handle: profile.handle,
                    displayName: profile.displayName || profile.handle,
                    avatar: profile.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: false
                });
            });
        }
        
        updateGhostsStats();
        renderGhostFollowers();
        log(t('ghosts_ui.follower_audit_abgeschlossen'), 'success');
        
    } catch (err) {
        log(t('ghosts_ui.fehler_bei_follower_audit', { error: getErrorMessage(err) }), 'error');
        alert(t('ghosts_ui.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnAnalyzeGhosts.disabled = false;
        DOM.btnAnalyzeGhosts.querySelector('.spinner').classList.add('hidden');
        DOM.loadingGhosts.classList.add('hidden');
    }
}
function updateGhostsStats() {
    return ghostAuditUI.stats();
}
function getFilteredGhostFollowers() {
    return ghostAuditUI.filtered();
}
export function renderGhostFollowers() {
    return ghostAuditUI.render();
}
function startSoftBlockingFlow() {
    return batchSafety.preview('softblock', ghostsState.followers.filter(u => u.selected && u.status !== 'unfollowed' && !ghostAuditUI.isReviewed(u)));
}

// Nach dem Abmelden leere Ansicht zeigen.
onStoresReset(() => renderGhostFollowers());
