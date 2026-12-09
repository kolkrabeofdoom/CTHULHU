// Eigene Follows und Follower laden (Grundlage für Schutzregeln).
import { recalculateRelationships, renderTargetFollowers } from '../features/followers/follower-view.js';
import { apiFetch, getErrorMessage, parseRkey } from './api.js';
import { DOM } from './dom.js';
import { log } from './log.js';
import { state } from './state.js';
import { t } from './i18n.js';

export async function fetchMyFollowsAndFollowers() {
    if (!state.session) return;
    DOM.btnReloadOwnData.disabled = true;
    DOM.ownDataStatusText.textContent = 'Lade...';
    log(t('contacts.lade_eigene_follows_follower_fuer'), 'system');
    
    // MOCK MODE check
    if (state.session && state.session.did === 'did:plc:testuser123') {
        await new Promise(resolve => setTimeout(resolve, 500)); // simulate delay
        state.myFollows = new Set(['did:plc:protected1', 'did:plc:regular3', 'did:plc:target1']);
        state.myFollowers = new Set(['did:plc:regular3', 'did:plc:target2']);
        state.myFollowsRkeys = new Map([
            ['did:plc:protected1', 'rkey-follow-protected1'],
            ['did:plc:regular3', 'rkey-follow-regular3'],
            ['did:plc:target1', 'rkey-follow-target1']
        ]);
        state.myFollowsLoaded = true;
        state.myFollowersLoaded = true;
        DOM.ownDataStatusText.textContent = t('contacts.bereit', { size: state.myFollowers.size, size2: state.myFollows.size });
        log(t('contacts.mock_eigene_follows_follower_geladen'), 'success');
        DOM.btnReloadOwnData.disabled = false;
        if (state.targetFollowers.length > 0) {
            recalculateRelationships();
            renderTargetFollowers();
        }
        return;
    }
    
    try {
        state.myFollows = new Set();
        state.myFollowers = new Set();
        state.myFollowsRkeys = new Map();
        
        // 1. Fetch Follows
        let cursor = '';
        let page = 1;
        do {
            let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getFollows?actor=${state.session.did}&limit=100`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            const data = await apiFetch(url);
            const follows = data.follows || [];
            follows.forEach(f => {
                state.myFollows.add(f.did);
                if (f.viewer && f.viewer.following) {
                    const rkey = parseRkey(f.viewer.following);
                    if (rkey) state.myFollowsRkeys.set(f.did, rkey);
                }
            });
            cursor = data.cursor;
            page++;
            if (page > 200) break; // safety limit (20k accounts followed)
        } while (cursor);
        state.myFollowsLoaded = true;
        log(t('contacts.eigene_follows_geladen_accounts', { size: state.myFollows.size }), 'success');
        
        // 2. Fetch Followers
        cursor = '';
        page = 1;
        do {
            let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getFollowers?actor=${state.session.did}&limit=100`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            const data = await apiFetch(url);
            const followers = data.followers || [];
            followers.forEach(f => state.myFollowers.add(f.did));
            cursor = data.cursor;
            page++;
            if (page > 200) break; // safety limit (20k followers)
        } while (cursor);
        state.myFollowersLoaded = true;
        log(t('contacts.eigene_follower_geladen_accounts', { size: state.myFollowers.size }), 'success');
        
        DOM.ownDataStatusText.textContent = t('contacts.bereit', { size: state.myFollowers.size, size2: state.myFollows.size });
        
        // Re-evaluate target followers relationship if loaded
        if (state.targetFollowers.length > 0) {
            recalculateRelationships();
            renderTargetFollowers();
        }
    } catch (err) {
        log(t('contacts.fehler_beim_laden_der_eigenen', { error: getErrorMessage(err) }), 'error');
        DOM.ownDataStatusText.textContent = t('contacts.fehler_beim_laden');
    } finally {
        DOM.btnReloadOwnData.disabled = false;
    }
}