// Blocker: Kandidaten in Listen übernehmen.
import { fetchMyLists } from '../lists/list-loading.js';
import { blockerState } from './blocker-state.js';
import { addListItems, apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export function populateBlockerListsDropdown() {
    if (!DOM.blockerListSelect) return;
    DOM.blockerListSelect.innerHTML = '';
    
    if (state.userLists.length === 0) {
        DOM.blockerListSelect.innerHTML = html`<option value="" disabled>${t('bk_lists.keine_listen_gefunden')}</option>`;
        return;
    }
    
    state.userLists.forEach(l => {
        const opt = document.createElement('option');
        opt.value = l.uri;
        opt.textContent = l.name;
        DOM.blockerListSelect.appendChild(opt);
    });
}
// Geschützt wie im Schutzcenter: Whitelist, gegenseitig, folge ich, folgt mir.
function isProtectedCandidate(u) {
    return state.whitelist.has(u.did) || state.myFollows.has(u.did) || state.myFollowers.has(u.did)
        || u.relation === 'mutual' || u.relation === 'following' || u.relation === 'follower';
}

export async function addBlockerCandidatesToList(existingListUri = null, newListName = null) {
    // Nur ausgewählte Kandidaten; geschützte Konten landen nie auf der (öffentlichen) Moderationsliste.
    const selected = blockerState.candidates.filter(u => u.selected && u.status !== 'blocked');
    const listToExport = selected.filter(u => !isProtectedCandidate(u));
    const excludedCount = selected.length - listToExport.length;
    if (listToExport.length === 0) {
        alert(excludedCount > 0
            ? t('bk_lists.nur_geschuetzte_kandidaten_ausgewaehlt', { excluded: excludedCount })
            : t('bk_lists.keine_kandidaten_ausgewaehlt'));
        return;
    }
    
    const targetName = newListName || (state.userLists.find(l => l.uri === existingListUri) || {}).name || t('bk_lists.liste');
    if (!confirm(t('bk_lists.bestaetigen_hinzufuegen', { count: listToExport.length, displayName: targetName, excluded: excludedCount }))) {
        return;
    }
    
    let listUri = existingListUri;
    
    try {
        if (newListName) {
            log(t('bk_lists.erstelle_liste_auf_bluesky', { newListName }), 'system');
            if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
                const isMock = state.session && state.session.did === 'did:plc:testuser123';
                log(t('bk_lists.liste_erstellt', { mode: isMock ? '[Mock]' : '[Dry-Run]', newListName }), 'success');
                alert(t('bk_lists.liste_erfolgreich_erstellt', { newListName }));
                
                // Mock add to state
                const mockListUri = `at://${state.session.did}/app.bsky.graph.list/mocklist_${Date.now()}`;
                state.userLists.push({
                    uri: mockListUri,
                    rkey: mockListUri.split('/').pop(),
                    name: newListName,
                    purpose: 'app.bsky.graph.defs#modlist',
                    description: t('bk_lists.erstellt_mit_c_t_h')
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
                        description: t('bk_lists.erstellt_mit_c_t_h'),
                        createdAt: new Date().toISOString()
                    }
                })
            });
            listUri = createListRes.uri;
            log(t('bk_lists.liste_erstellt_2', { listUri }), 'success');
            
            // Reload user lists
            await fetchMyLists();
            DOM.blockerListSelect.value = listUri;
            DOM.blockerListNewName.value = '';
        }
        
        if (!listUri) {
            alert(t('bk_lists.bitte_waehle_eine_liste_aus'));
            return;
        }
        
        const selectedList = state.userLists.find(l => l.uri === listUri);
        const displayName = selectedList ? selectedList.name : t('bk_lists.liste');
        
        log(t('bk_lists.fuege_kandidaten_zu_hinzu', { count: listToExport.length, displayName }), 'info');
        
        if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
            const isMock = state.session && state.session.did === 'did:plc:testuser123';
            log(t('bk_lists.fuegte_kandidaten_hinzu', { mode: isMock ? '[Mock]' : '[Dry-Run]', count: listToExport.length }), 'success');
            alert(t('bk_lists.kandidaten_wurden_zur_liste_hinzugefuegt', { count: listToExport.length, displayName }));
            return;
        }
        
        await addListItems(listUri, listToExport, { continueOnError: true });
        log(t('bk_lists.hinzufuegen_zu_liste_abgeschlossen', { displayName }), 'success');
        alert(t('bk_lists.kandidaten_wurden_zur_liste_hinzugefuegt', { count: listToExport.length, displayName }));
        
    } catch (err) {
        log(t('bk_lists.fehler_beim_listen_vorgang', { error: getErrorMessage(err) }), 'error');
        alert(t('bk_lists.fehler', { error: getErrorMessage(err) }));
    }
}
