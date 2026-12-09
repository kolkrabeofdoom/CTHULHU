// Eigene Follows und Follower laden (Grundlage für Schutzregeln).
import { recalculateRelationships, renderTargetFollowers } from '../features/followers/follower-view.js';
import { followersState } from '../features/followers/followers-state.js';
import { getErrorMessage, parseRkey } from './api.js';
import { DOM } from './dom.js';
import { log } from './log.js';
import { fetchPages } from './paginate.js';
import { state } from './state.js';
import { t } from './i18n.js';

/**
 * Lädt eigene Follows und Follower neu. Wirft nie (auch nicht beim Aufruf ohne await).
 * @returns {Promise<boolean>} true nur, wenn beide Richtungen vollständig geladen sind.
 *   myFollowsLoaded/myFollowersLoaded sind genau dann true; bei Fehler oder Abbruch an der
 *   Seitengrenze bleiben sie false, damit kein Teilstand als vollständiger Schutz gilt.
 */
export async function fetchMyFollowsAndFollowers() {
    if (!state.session) return false;
    // Neu laden: bis zum vollständigen Erfolg gilt nichts als geladen.
    state.myFollowsLoaded = false;
    state.myFollowersLoaded = false;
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
        if (followersState.targetFollowers.length > 0) {
            recalculateRelationships();
            renderTargetFollowers();
        }
        return true;
    }
    
    try {
        state.myFollows = new Set();
        state.myFollowers = new Set();
        state.myFollowsRkeys = new Map();
        
        // 1. Fetch Follows
        // Sicherheitsgrenze: 200 Seiten, also 20.000 Konten je Richtung.
        const follows = await fetchPages(`${state.session.serverUrl}/xrpc/app.bsky.graph.getFollows?actor=${state.session.did}&limit=100`, { maxPages: 200, onPage: data => {
            (data.follows || []).forEach(f => {
                state.myFollows.add(f.did);
                if (f.viewer && f.viewer.following) {
                    const rkey = parseRkey(f.viewer.following);
                    if (rkey) state.myFollowsRkeys.set(f.did, rkey);
                }
            });
        } });
        log(t('contacts.eigene_follows_geladen_accounts', { size: state.myFollows.size }), 'success');

        // 2. Fetch Followers
        const followers = await fetchPages(`${state.session.serverUrl}/xrpc/app.bsky.graph.getFollowers?actor=${state.session.did}&limit=100`, { maxPages: 200, onPage: data => {
            (data.followers || []).forEach(f => state.myFollowers.add(f.did));
        } });
        log(t('contacts.eigene_follower_geladen_accounts', { size: state.myFollowers.size }), 'success');

        // Seitengrenze erreicht: Teilstand nie als vollständig ausgeben.
        const complete = !follows.truncated && !followers.truncated;
        state.myFollowsLoaded = complete;
        state.myFollowersLoaded = complete;
        if (complete) {
            DOM.ownDataStatusText.textContent = t('contacts.bereit', { size: state.myFollowers.size, size2: state.myFollows.size });
        } else {
            log(t('contacts.eigene_follow_daten_unvollstaendig'), 'warning');
            DOM.ownDataStatusText.textContent = t('contacts.unvollstaendig');
        }

        // Re-evaluate target followers relationship if loaded
        if (followersState.targetFollowers.length > 0) {
            recalculateRelationships();
            renderTargetFollowers();
        }
        return complete;
    } catch (err) {
        log(t('contacts.fehler_beim_laden_der_eigenen', { error: getErrorMessage(err) }), 'error');
        DOM.ownDataStatusText.textContent = t('contacts.fehler_beim_laden');
        return false;
    } finally {
        DOM.btnReloadOwnData.disabled = false;
    }
}