// Blocker: Kandidaten aus Followern oder Likes laden.
import { parsePostUrl } from './blocker-single.js';
import { renderBlockerCandidates, updateBlockerStats } from './blocker-view.js';
import { blockerState } from './blocker-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { resolveHandleOrDid } from '../../shared/identity.js';
import { log } from '../../shared/log.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export async function enrichBlockerWithProfiles(candidates) {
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
    log(t('bk_loading.lade_details_fuer_blocker_kandidaten', { count: dids.length }), 'info');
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
        log(t('bk_loading.details_fuer_blocker_kandidaten_profile', { count: profiles.length }), 'success');
        renderBlockerCandidates();
    } catch (err) {
        log(t('bk_loading.warnung_beim_laden_der_blocker', { error: getErrorMessage(err) }), 'warning');
    }
}
export async function fetchBlockerFollowers(append = false) {
    const target = DOM.blockerFollowersIdentifier.value.trim();
    if (!target) return;
    
    if (!append) {
        blockerState.candidates = [];
        blockerState.cursor = '';
        blockerState.source = 'followers';
        blockerState.sourceTarget = target;
        blockerState.sourceTargetDid = '';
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
            
            if (!blockerState.candidates.some(existing => existing.did === f.did)) {
                blockerState.candidates.push({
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
        
        await enrichBlockerWithProfiles(blockerState.candidates);
        updateBlockerStats();
        renderBlockerCandidates();
        
        DOM.btnBlockerFollowersLoad.disabled = false;
        DOM.btnBlockerFollowersLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerFollowersLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
        log(t('bk_loading.mock_follower_fuer_erfolgreich_geladen', { target }), 'success');
        return;
    }
    
    let cleanTarget = target;
    if (cleanTarget.startsWith('@')) {
        cleanTarget = cleanTarget.substring(1);
    }
    
    log(t('bk_loading.hole_follower_von', { cleanTarget }), 'system');
    try {
        if (!blockerState.sourceTargetDid) {
            blockerState.sourceTargetDid = state.session && state.session.did === 'did:plc:testuser123'
                ? 'did:plc:targetfollower123'
                : await resolveHandleOrDid(cleanTarget);
        }
        
        let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getFollowers?actor=${encodeURIComponent(blockerState.sourceTargetDid)}&limit=100`;
        if (blockerState.cursor) {
            url += `&cursor=${encodeURIComponent(blockerState.cursor)}`;
        }
        
        const data = await apiFetch(url);
        const followers = data.followers || [];
        blockerState.cursor = data.cursor || '';
        
        log(t('bk_loading.es_wurden_follower_von_geladen', { count: followers.length, target }), 'info');
        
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
            
            if (!blockerState.candidates.some(existing => existing.did === f.did)) {
                const item = {
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'blocked' && relation !== 'mutual'
                };
                blockerState.candidates.push(item);
                newItems.push(item);
            }
        });
        
        updateBlockerStats();
        renderBlockerCandidates();
        
        if (newItems.length > 0) {
            await enrichBlockerWithProfiles(newItems);
        }
        
        if (blockerState.cursor) {
            DOM.btnBlockerLoadMore.classList.remove('hidden');
            DOM.btnBlockerLoadAll.classList.remove('hidden');
        } else {
            DOM.btnBlockerLoadMore.classList.add('hidden');
            DOM.btnBlockerLoadAll.classList.add('hidden');
        }
    } catch (err) {
        log(t('bk_loading.fehler_beim_laden_der_follower', { error: getErrorMessage(err) }), 'error');
        alert(t('bk_loading.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnBlockerFollowersLoad.disabled = false;
        DOM.btnBlockerFollowersLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerFollowersLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
    }
}
export async function fetchBlockerLikers(append = false) {
    const url = DOM.blockerPostUrl.value.trim();
    if (!url) return;
    
    if (!append) {
        blockerState.candidates = [];
        blockerState.cursor = '';
        blockerState.source = 'likes';
        blockerState.sourceTarget = url;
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
            
            if (!blockerState.candidates.some(existing => existing.did === f.did)) {
                blockerState.candidates.push({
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
        
        await enrichBlockerWithProfiles(blockerState.candidates);
        updateBlockerStats();
        renderBlockerCandidates();
        
        DOM.btnBlockerPostLoad.disabled = false;
        DOM.btnBlockerPostLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerPostLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
        log(t('bk_loading.mock_liker_fuer_beitrag_erfolgreich'), 'success');
        return;
    }
    
    const parsed = parsePostUrl(url);
    if (!parsed) {
        alert(t('bk_loading.ungueltiges_post_url_format_erwartetes'));
        DOM.btnBlockerPostLoad.disabled = false;
        DOM.btnBlockerPostLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerPostLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
        return;
    }
    
    try {
        const did = await resolveHandleOrDid(parsed.actor);
        const postUri = `at://${did}/app.bsky.feed.post/${parsed.rkey}`;
        
        log(t('bk_loading.lade_liker_fuer_beitrag', { postUri }), 'system');
        let fetchUrl = `${state.session.serverUrl}/xrpc/app.bsky.feed.getLikes?uri=${encodeURIComponent(postUri)}&limit=100`;
        if (blockerState.cursor) {
            fetchUrl += `&cursor=${encodeURIComponent(blockerState.cursor)}`;
        }
        
        const data = await apiFetch(fetchUrl);
        const likes = data.likes || [];
        blockerState.cursor = data.cursor || '';
        
        log(t('bk_loading.es_wurden_liker_geladen', { count: likes.length }), 'info');
        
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
            
            if (!blockerState.candidates.some(existing => existing.did === f.did)) {
                const item = {
                    did: f.did,
                    handle: f.handle,
                    displayName: f.displayName || f.handle,
                    avatar: f.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: relation !== 'blocked' && relation !== 'mutual'
                };
                blockerState.candidates.push(item);
                newItems.push(item);
            }
        });
        
        updateBlockerStats();
        renderBlockerCandidates();
        
        if (newItems.length > 0) {
            await enrichBlockerWithProfiles(newItems);
        }
        
        if (blockerState.cursor) {
            DOM.btnBlockerLoadMore.classList.remove('hidden');
            DOM.btnBlockerLoadAll.classList.remove('hidden');
        } else {
            DOM.btnBlockerLoadMore.classList.add('hidden');
            DOM.btnBlockerLoadAll.classList.add('hidden');
        }
    } catch (err) {
        log(t('bk_loading.fehler_beim_laden_der_liker', { error: getErrorMessage(err) }), 'error');
        alert(t('bk_loading.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnBlockerPostLoad.disabled = false;
        DOM.btnBlockerPostLoad.querySelector('span').classList.remove('hidden');
        DOM.btnBlockerPostLoad.querySelector('.spinner').classList.add('hidden');
        DOM.loadingBlocker.classList.add('hidden');
    }
}
export async function loadMoreBlockerCandidates() {
    if (blockerState.isFetching) return;
    blockerState.isFetching = true;
    
    if (blockerState.source === 'followers') {
        await fetchBlockerFollowers(true);
    } else if (blockerState.source === 'likes') {
        await fetchBlockerLikers(true);
    }
    blockerState.isFetching = false;
}
export async function loadAllBlockerCandidates() {
    if (blockerState.isFetching) return;
    blockerState.isFetching = true;
    
    log(t('bk_loading.lade_alle_verbleibenden_kandidaten_dies'), 'system');
    
    let count = 0;
    while (blockerState.cursor && count < 10) {
        if (blockerState.source === 'followers') {
            await fetchBlockerFollowers(true);
        } else if (blockerState.source === 'likes') {
            await fetchBlockerLikers(true);
        }
        count++;
        await new Promise(resolve => setTimeout(resolve, 300));
    }
    
    log(t('bk_loading.alle_verfuegbaren_kandidaten_geladen'), 'success');
    blockerState.isFetching = false;
}
