// Listen-Manager: eigene Listen und Mitglieder laden.
import { populateBlockerListsDropdown } from '../blocker/blocker-lists.js';
import { renderListMembers, updateListsStats } from './list-view.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export async function fetchMyLists() {
    if (!state.session) return;
    
    DOM.selectUserListsPrimary.innerHTML = html`<option value="" disabled selected>${t('lists_loading.listen_werden_geladen')}</option>`;
    DOM.selectUserListsSecondary.innerHTML = html`<option value="" disabled selected>${t('lists_loading.waehle_zweite_liste')}</option>`;
    
    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            state.userLists = [
                { uri: 'at://did:plc:testuser123/app.bsky.graph.list/list1', rkey: 'list1', name: '👥 Meine Kontakte', purpose: 'app.bsky.graph.defs#curatelist', subscriptionKinds: [] },
                { uri: 'at://did:plc:moderator1/app.bsky.graph.list/list2', rkey: 'list2', name: '🚫 Beispiel-Moderationsliste', purpose: 'app.bsky.graph.defs#modlist', subscriptionKinds: ['block'] },
                { uri: 'at://did:plc:moderator2/app.bsky.graph.list/list3', rkey: 'list3', name: '🔇 Ruhigere Timeline', purpose: 'app.bsky.graph.defs#modlist', subscriptionKinds: ['mute'] }
            ];
        } else {
            const fetchListPages = async (method, params = '') => {
                const result = [];
                const seenCursors = new Set();
                let cursor = '';
                do {
                    let url = `${state.session.serverUrl}/xrpc/${method}?limit=100${params}`;
                    if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
                    const page = await apiFetch(url);
                    result.push(...(page.lists || []));
                    cursor = page.cursor || '';
                    if (cursor && seenCursors.has(cursor)) throw new Error(t('lists_loading.lieferte_wiederholt_dieselbe_seite', { method }));
                    seenCursors.add(cursor);
                } while (cursor);
                return result;
            };
            const ownLists = await fetchListPages('app.bsky.graph.getLists', `&actor=${encodeURIComponent(state.session.did)}`);
            const lists = ownLists.map(list => ({ ...list, subscriptionKinds: [] }));
            
            // Fetch muted lists (subscriptions)
            try {
                const muteLists = await fetchListPages('app.bsky.graph.getListMutes');
                lists.push(...muteLists.map(list => ({ ...list, subscriptionKinds: ['mute'] })));
            } catch (muteErr) {
                log(t('lists_loading.konnte_stummgeschaltete_listen_abonnemen', { error: getErrorMessage(muteErr) }), 'warning');
            }
            
            // Fetch blocked lists (subscriptions)
            try {
                const blockLists = await fetchListPages('app.bsky.graph.getListBlocks');
                lists.push(...blockLists.map(list => ({ ...list, subscriptionKinds: ['block'] })));
            } catch (blockErr) {
                log(t('lists_loading.konnte_blockierte_listen_abonnements_nic', { error: getErrorMessage(blockErr) }), 'warning');
            }
            
            // Deduplicate lists by URI
            const seenUris = new Set();
            const uniqueLists = [];
            for (const l of lists) {
                if (!seenUris.has(l.uri)) {
                    seenUris.add(l.uri);
                    uniqueLists.push({ ...l, subscriptionKinds: [...(l.subscriptionKinds || [])] });
                } else {
                    const existing = uniqueLists.find(list => list.uri === l.uri);
                    existing.subscriptionKinds = [...new Set([...(existing.subscriptionKinds || []), ...(l.subscriptionKinds || [])])];
                }
            }
            
            state.userLists = uniqueLists.map(l => ({
                uri: l.uri,
                rkey: l.uri.split('/').pop(),
                name: l.name,
                purpose: l.purpose,
                description: l.description || '',
                subscriptionKinds: l.subscriptionKinds || []
            }));
        }
        
        DOM.selectUserListsPrimary.innerHTML = '';
        DOM.selectUserListsSecondary.innerHTML = html`<option value="" disabled selected>${t('lists_loading.waehle_zweite_liste')}</option>`;
        if (DOM.selectUserListsCompare) {
            DOM.selectUserListsCompare.innerHTML = html`<option value="" disabled selected>${t('lists_loading.waehle_vergleichsliste')}</option>`;
        }
        
        if (state.userLists.length === 0) {
            DOM.selectUserListsPrimary.innerHTML = html`<option value="" disabled>${t('lists_loading.keine_listen_gefunden')}</option>`;
            return;
        }
        
        const modLists = state.userLists.filter(l => l.purpose === 'app.bsky.graph.defs#modlist');
        const curateLists = state.userLists.filter(l => l.purpose === 'app.bsky.graph.defs#curatelist');
        
        function appendGroupedOptions(dropdown, defaultOptionHtml) {
            if (defaultOptionHtml) dropdown.innerHTML = defaultOptionHtml;
            else dropdown.innerHTML = '';
            
            if (modLists.length > 0) {
                const group = document.createElement('optgroup');
                group.label = t('lists_loading.moderationslisten_block_mute');
                modLists.forEach(l => {
                    const opt = document.createElement('option');
                    opt.value = l.uri;
                    opt.textContent = l.name;
                    group.appendChild(opt);
                });
                dropdown.appendChild(group);
            }
            
            if (curateLists.length > 0) {
                const group = document.createElement('optgroup');
                group.label = t('lists_loading.kurationslisten_starter_packs');
                curateLists.forEach(l => {
                    const opt = document.createElement('option');
                    opt.value = l.uri;
                    opt.textContent = l.name;
                    group.appendChild(opt);
                });
                dropdown.appendChild(group);
            }
        }
        
        appendGroupedOptions(DOM.selectUserListsPrimary);
        appendGroupedOptions(DOM.selectUserListsSecondary, html`<option value="" disabled selected>${t('lists_loading.waehle_zweite_liste')}</option>`);
        if (DOM.selectUserListsCompare) {
            appendGroupedOptions(DOM.selectUserListsCompare, html`<option value="" disabled selected>${t('lists_loading.waehle_vergleichsliste')}</option>`);
        }
        
        populateBlockerListsDropdown();
        window.dispatchEvent(new CustomEvent('cthulhu:lists-loaded'));
    } catch (err) {
        log(t('lists_loading.fehler_beim_laden_deiner_listen', { error: getErrorMessage(err) }), 'warning');
        DOM.selectUserListsPrimary.innerHTML = html`<option value="" disabled>${t('lists_loading.fehler_beim_laden_kurz')}</option>`;
        populateBlockerListsDropdown();
    }
}
export async function fetchListMembers() {
    const listUri = DOM.selectUserListsPrimary.value;
    if (!listUri) {
        alert(t('lists_loading.bitte_waehle_zuerst_eine_primaere'));
        return;
    }
    
    DOM.btnLoadListMembers.disabled = true;
    DOM.loadingLists.classList.remove('hidden');
    DOM.emptyLists.classList.add('hidden');
    DOM.listsListGrid.classList.add('hidden');
    
    const selectedList = state.userLists.find(l => l.uri === listUri);
    DOM.listMembersTitle.textContent = selectedList ? t('lists_loading.mitglieder_der_liste', { name: selectedList.name }) : t('lists_loading.mitglieder_der_liste_2');
    
    try {
        state.selectedListMembers = [];
        
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 600));
            
            let mockMembers = [];
            if (listUri.endsWith('list1')) {
                mockMembers = [
                    { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Protected Account 🛡️', relation: 'blocked', rkey: 'item1' },
                    { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', relation: 'mutual', rkey: 'item2' }
                ];
            } else {
                mockMembers = [
                    { did: 'did:plc:target3', handle: 'target-none.bsky.social', displayName: 'Target None (Bot)', relation: 'none', rkey: 'item3' }
                ];
            }
            
            state.selectedListMembers = mockMembers.map(m => {
                if (!state.detailedProfilesMap.has(m.did)) {
                    state.detailedProfilesMap.set(m.did, {
                        did: m.did,
                        description: 'List member description.',
                        postsCount: 120,
                        followersCount: 50,
                        followsCount: 10
                    });
                }
                const isProtected = state.whitelist.has(m.did) || m.relation === 'mutual' || m.relation === 'following';
                return {
                    did: m.did,
                    handle: m.handle,
                    displayName: m.displayName,
                    avatar: '',
                    relation: m.relation,
                    status: 'idle',
                    selected: false,
                    isProtected: isProtected,
                    rkey: m.rkey
                };
            });
            
        } else {
            let cursor = '';
            const items = [];
            do {
                let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(listUri)}&limit=100`;
                if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
                const res = await apiFetch(url);
                if (res.items) {
                    items.push(...res.items);
                }
                cursor = res.cursor;
            } while (cursor);
            
            const uniqueDids = items.map(it => it.subject.did);
            const profiles = await fetchDetailedProfiles(uniqueDids);
            
            const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
            
            state.selectedListMembers = items.map(item => {
                const p = profiles.find(profile => profile.did === item.subject.did) || item.subject;
                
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
                
                const isProtected = state.whitelist.has(p.did) || relation === 'mutual' || relation === 'following';
                
                return {
                    did: p.did,
                    handle: p.handle,
                    displayName: p.displayName || p.handle,
                    avatar: p.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: false,
                    isProtected: isProtected,
                    rkey: item.uri.split('/').pop()
                };
            });
        }
        
        updateListsStats();
        renderListMembers();
        
    } catch (err) {
        log(t('lists_loading.fehler_beim_abrufen_der_listenmitglieder', { error: getErrorMessage(err) }), 'error');
        alert(t('lists_loading.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnLoadListMembers.disabled = false;
        DOM.loadingLists.classList.add('hidden');
    }
}
