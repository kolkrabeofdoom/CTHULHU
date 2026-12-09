// Follower-Abgleich: Follower des Ziel-Kontos und eigene Follows laden.
import { renderTargetFollowers, updateFollowerStats } from './follower-view.js';
import { followersState } from './followers-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { fetchMyFollowsAndFollowers } from '../../shared/contacts.js';
import { DOM } from '../../shared/dom.js';
import { resolveHandleOrDid } from '../../shared/identity.js';
import { log } from '../../shared/log.js';
import { fetchPages } from '../../shared/paginate.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

// Liefert true, wenn eine Seite geladen wurde, sonst false (leeres Ziel, Fehler).
export async function fetchTargetFollowers(append = false) {
    const target = DOM.targetIdentifierInput.value.trim();
    if (!target) return false;
    
    if (!append) {
        followersState.targetFollowers = [];
        followersState.targetCursor = '';
        followersState.targetDid = '';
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
            
            if (!followersState.targetFollowers.some(existing => existing.did === f.did)) {
                followersState.targetFollowers.push({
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
        
        await enrichFollowersWithProfiles(followersState.targetFollowers);
        updateFollowerStats();
        renderTargetFollowers();
        
        DOM.btnLoadTarget.disabled = false;
        DOM.btnLoadTarget.querySelector('span').classList.remove('hidden');
        DOM.btnLoadTarget.querySelector('.spinner').classList.add('hidden');
        DOM.loadingFollowers.classList.add('hidden');
        log(t('fol_loading.mock_follower_fuer_erfolgreich_geladen', { target }), 'success');
        return true;
    }
    
    let cleanTarget = target;
    if (cleanTarget.startsWith('@')) {
        cleanTarget = cleanTarget.substring(1);
    }
    
    DOM.loadingFollowersCursorText.textContent = t('fol_loading.hole_seite');
    log(t('fol_loading.hole_follower_von', { cleanTarget }), 'system');
    
    try {
        if (!followersState.targetDid) {
            followersState.targetDid = state.session && state.session.did === 'did:plc:testuser123'
                ? 'did:plc:targetfollower123'
                : await resolveHandleOrDid(cleanTarget);
        }
        
        let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getFollowers?actor=${encodeURIComponent(followersState.targetDid)}&limit=100`;
        if (followersState.targetCursor) {
            url += `&cursor=${encodeURIComponent(followersState.targetCursor)}`;
        }
        
        const data = await apiFetch(url);
        const followers = data.followers || [];
        followersState.targetCursor = data.cursor || '';
        
        log(t('fol_loading.es_wurden_follower_von_geladen', { count: followers.length, target }), 'info');
        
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
            
            if (!followersState.targetFollowers.some(existing => existing.did === f.did)) {
                const item = {
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'following' && relation !== 'mutual' && relation !== 'blocked'
                };
                followersState.targetFollowers.push(item);
                newItems.push(item);
            }
        });
        
        updateFollowerStats();
        renderTargetFollowers();
        
        // Load detailed profiles for the newly loaded items
        if (newItems.length > 0) {
            await enrichFollowersWithProfiles(newItems);
        }
        
        if (followersState.targetCursor) {
            DOM.btnLoadMoreTarget.classList.remove('hidden');
            DOM.btnLoadAllTarget.classList.remove('hidden');
        } else {
            DOM.btnLoadMoreTarget.classList.add('hidden');
            DOM.btnLoadAllTarget.classList.add('hidden');
            log(t('fol_loading.alle_follower_von_wurden_vollstaendig', { target }), 'success');
        }
        return true;
    } catch (err) {
        log(t('fol_loading.fehler_beim_laden_der_follower', { target, error: getErrorMessage(err) }), 'error');
        if (!append) {
            DOM.emptyFollowers.classList.remove('hidden');
            DOM.emptyFollowers.querySelector('p').textContent = t('fol_loading.fehler_beim_laden', { error: getErrorMessage(err) });
        }
        return false;
    } finally {
        DOM.btnLoadTarget.disabled = false;
        DOM.btnLoadTarget.querySelector('span').classList.remove('hidden');
        DOM.btnLoadTarget.querySelector('.spinner').classList.add('hidden');
        DOM.loadingFollowers.classList.add('hidden');
    }
}
export async function enrichFollowersWithProfiles(newFollowers) {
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
    log(t('fol_loading.lade_details_fuer_profile', { count: dids.length }), 'info');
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
        log(t('fol_loading.details_fuer_profile_geladen', { count: profiles.length }), 'success');
        renderTargetFollowers();
    } catch (err) {
        log(t('fol_loading.warnung_beim_laden_der_profildetails', { error: getErrorMessage(err) }), 'warning');
    }
}
export async function fetchMyFollowsDetailed() {
    followersState.targetFollowers = [];
    followersState.targetCursor = '';
    DOM.followerListGrid.innerHTML = '';
    
    DOM.btnAnalyzeUnfollow.disabled = true;
    DOM.btnAnalyzeUnfollow.querySelector('span').classList.add('hidden');
    DOM.btnAnalyzeUnfollow.querySelector('.spinner').classList.remove('hidden');
    DOM.loadingFollowers.classList.remove('hidden');
    DOM.emptyFollowers.classList.add('hidden');
    DOM.followerListGrid.classList.add('hidden');
    
    log(t('fol_loading.analysiere_deine_eigenen_abonnements'), 'system');
    
    try {
        if (!state.myFollowsLoaded || !state.myFollowersLoaded) {
            // Ohne vollständige Kontakte würden Mutuals als einseitig gelten und zum Entfolgen vorausgewählt.
            if (!(await fetchMyFollowsAndFollowers())) throw new Error(t('fol_loading.kontakte_unvollstaendig_analyse_abgebrochen'));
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
                
                followersState.targetFollowers.push({
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'mutual' // pre-select non-mutuals for unfollowing
                });
            });
            
            await enrichFollowersWithProfiles(followersState.targetFollowers);
            updateFollowerStats();
            renderTargetFollowers();
            log(t('fol_loading.eigene_abonnements_geladen_mock_modus'), 'success');
            return;
        }
        
        const loadedFollows = [];
        DOM.loadingFollowersCursorText.textContent = t('fol_loading.hole_seite_der_abonnements', { page: 1 });

        await fetchPages(`${state.session.serverUrl}/xrpc/app.bsky.graph.getFollows?actor=${state.session.did}&limit=100`, { maxPages: 100, onPage: (data, page) => {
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
                
                if (!followersState.targetFollowers.some(existing => existing.did === f.did)) {
                    followersState.targetFollowers.push(item);
                    loadedFollows.push(item);
                }
            });
            
            updateFollowerStats();
            renderTargetFollowers();
            if (data.cursor) DOM.loadingFollowersCursorText.textContent = t('fol_loading.hole_seite_der_abonnements', { page: page + 1 });
        } });
        
        log(t('fol_loading.abonnements_geladen_accounts', { count: followersState.targetFollowers.length }), 'success');
        
        // Enrich detailed profiles in batches of 25 (alle laden)
        const toEnrich = followersState.targetFollowers;
        if (toEnrich.length > 0) {
            await enrichFollowersWithProfiles(toEnrich);
        }
        
    } catch (err) {
        log(t('fol_loading.fehler_bei_der_analyse_der', { error: getErrorMessage(err) }), 'error');
        DOM.emptyFollowers.classList.remove('hidden');
        DOM.emptyFollowers.querySelector('p').textContent = t('fol_loading.fehler_beim_laden', { error: getErrorMessage(err) });
    } finally {
        DOM.btnAnalyzeUnfollow.disabled = false;
        DOM.btnAnalyzeUnfollow.querySelector('span').classList.remove('hidden');
        DOM.btnAnalyzeUnfollow.querySelector('.spinner').classList.add('hidden');
        DOM.loadingFollowers.classList.add('hidden');
    }
}
export async function loadAllTargetFollowers() {
    DOM.btnLoadAllTarget.disabled = true;
    DOM.btnLoadMoreTarget.disabled = true;
    
    log(t('fol_loading.lade_alle_verbleibenden_follower_automat'), 'system');
    try {
        while (followersState.targetCursor) {
            const cursorBefore = followersState.targetCursor;
            const ok = await fetchTargetFollowers(true);
            // Abbrechen, wenn der Abruf scheiterte oder der Cursor nicht weiterrückte,
            // sonst läuft die Schleife endlos.
            if (!ok || followersState.targetCursor === cursorBefore) break;
            // Delay to prevent hitting rate limits
            await new Promise(resolve => setTimeout(resolve, 300));
        }
    } finally {
        DOM.btnLoadAllTarget.disabled = false;
        DOM.btnLoadMoreTarget.disabled = false;
    }
}
