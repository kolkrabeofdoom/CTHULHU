// Listen-Manager: Massenaktionen, Vergleich, URL-Import, Abonnements.
import { executeImportFlow, parseListContent } from './list-backup.js';
import { fetchMyLists } from './list-loading.js';
import { renderListMembers, updateListsStats } from './list-view.js';
import { batchSafety } from '../safety/safety-ui.js';
import { listsState, realMembers } from './lists-state.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { fetchMyFollowsAndFollowers } from '../../shared/contacts.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { fetchAllPages } from '../../shared/paginate.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

// --- NEW FUNCTIONS FOR C.T.H.U.L.H.U. LISTEN-MANAGER EXTENSIONS ---

export function startListBatch(type) {
    return batchSafety.preview(type, listsState.members.filter(u => u.selected));
}
function updateListsProgressUI(done, total, text) {
    if (DOM.listsProgressBar) {
        const pct = total > 0 ? (done / total) * 100 : 0;
        DOM.listsProgressBar.style.width = `${pct}%`;
    }
    if (DOM.listsProgressText) {
        DOM.listsProgressText.textContent = text;
    }
}
export function pauseListBatch() {
    if (!listsState.isProcessing || listsState.isPaused) return;
    listsState.isPaused = true;
    if (DOM.btnListsPause) DOM.btnListsPause.classList.add('hidden');
    if (DOM.btnListsResume) DOM.btnListsResume.classList.remove('hidden');
    log(t('lists_tools.massenaktion_pausiert'), 'warning');
}
export function resumeListBatch() {
    if (!listsState.isProcessing || !listsState.isPaused) return;
    listsState.isPaused = false;
    if (DOM.btnListsPause) DOM.btnListsPause.classList.remove('hidden');
    if (DOM.btnListsResume) DOM.btnListsResume.classList.add('hidden');
    log(t('lists_tools.massenaktion_fortgesetzt'), 'system');
    processListsQueue();
}
export function cancelListBatch() {
    if (!listsState.isProcessing) return;
    listsState.isProcessing = false;
    listsState.isPaused = false;
    listsState.queue = [];
    if (DOM.listsProgressContainer) DOM.listsProgressContainer.classList.add('hidden');
    log(t('lists_tools.massenaktion_abgebrochen'), 'error');
    
    updateListsStats();
    renderListMembers();
}
async function processListsQueue() {
    const CONCURRENCY = 4;
    const THROTTLE_DELAY = 100;
    const workers = [];

    const isMock = state.session && state.session.did === 'did:plc:testuser123';

    const worker = async () => {
        while (listsState.queue.length > 0 && listsState.isProcessing && !listsState.isPaused) {
            const currentItem = listsState.queue.shift();
            if (!currentItem) continue;

            const member = listsState.members.find(m => m.did === currentItem.did);
            if (member) {
                member.status = 'processing';
                renderListMembers();
            }

            const doneCount = listsState.runTotal - listsState.queue.length;
            updateListsProgressUI(doneCount, listsState.runTotal, t('lists_tools.verarbeite_von', { doneCount, listsRunTotal: listsState.runTotal }));

            try {
                await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));

                if (!listsState.isProcessing || listsState.isPaused) {
                    listsState.queue.unshift(currentItem);
                    if (member) {
                        member.status = 'idle';
                        renderListMembers();
                    }
                    break;
                }

                if (isMock) {
                    await new Promise(resolve => setTimeout(resolve, 200));
                    log(t('lists_tools.mock_massenaktion_erfolgreich', { action: listsState.operationType, handle: currentItem.handle }), 'success');
                } else {
                    if (listsState.operationType === 'block') {
                        await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                            method: 'POST',
                            body: JSON.stringify({
                                repo: state.session.did,
                                collection: 'app.bsky.graph.block',
                                record: {
                                    $type: 'app.bsky.graph.block',
                                    subject: currentItem.did,
                                    createdAt: new Date().toISOString()
                                }
                            })
                        });
                        log(t('lists_tools.blockiert', { handle: currentItem.handle }), 'success');
                    } else if (listsState.operationType === 'mute') {
                        await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.graph.muteActor`, {
                            method: 'POST',
                            body: JSON.stringify({ actor: currentItem.did })
                        });
                        log(t('lists_tools.stummgeschaltet', { handle: currentItem.handle }), 'success');
                    } else if (listsState.operationType === 'unfollow') {
                        let rkey = state.myFollowsRkeys.get(currentItem.did);
                        if (!rkey) {
                            const res = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.listRecords?repo=${state.session.did}&collection=app.bsky.graph.follow&limit=50`);
                            const record = (res.records || []).find(r => r.value.subject === currentItem.did);
                            if (record) rkey = record.uri.split('/').pop();
                        }
                        if (rkey) {
                            await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.deleteRecord`, {
                                method: 'POST',
                                body: JSON.stringify({
                                    repo: state.session.did,
                                    collection: 'app.bsky.graph.follow',
                                    rkey: rkey
                                })
                            });
                            state.myFollows.delete(currentItem.did);
                            log(t('lists_tools.entfolgt', { handle: currentItem.handle }), 'success');
                        } else {
                            log(t('lists_tools.konnte_follow_eintrag_fuer_nicht', { handle: currentItem.handle }), 'warning');
                        }
                    }
                }

                if (member) {
                    if (listsState.operationType === 'block') {
                        member.relation = 'blocked';
                    } else if (listsState.operationType === 'unfollow') {
                        if (member.relation === 'mutual') member.relation = 'follower';
                        else if (member.relation === 'following') member.relation = 'none';
                    }
                    member.status = 'idle';
                    member.selected = false;
                }

            } catch (err) {
                log(t('lists_tools.fehler_bei', { handle: currentItem.handle, error: getErrorMessage(err) }), 'error');
                if (member) {
                    member.status = 'error';
                }
            }
            renderListMembers();
            updateListsStats();
        }
    };

    for (let i = 0; i < CONCURRENCY; i++) {
        workers.push(worker());
    }

    await Promise.all(workers);

    if (listsState.queue.length === 0 && listsState.isProcessing && !listsState.isPaused) {
        listsState.isProcessing = false;
        if (DOM.listsProgressContainer) DOM.listsProgressContainer.classList.add('hidden');
        log(t('lists_tools.massenaktion_erfolgreich_beendet'), 'success');
        alert(t('lists_tools.massenaktion_erfolgreich_fuer_alle_ausge'));
        
        if (listsState.operationType === 'unfollow') {
            fetchMyFollowsAndFollowers();
        }
        
        updateListsStats();
        renderListMembers();
    }
}
export async function compareSelectedLists() {
    const listUri1 = DOM.selectUserListsPrimary.value;
    const listUri2 = DOM.selectUserListsCompare.value;

    if (!listUri1 || !listUri2) {
        alert(t('lists_tools.bitte_waehle_eine_primaere_liste'));
        return;
    }
    if (listUri1 === listUri2) {
        alert(t('lists_tools.bitte_waehle_zwei_unterschiedliche_liste'));
        return;
    }

    DOM.btnListsCompare.disabled = true;
    log(t('lists_tools.lade_vergleichsliste_fuer_den_diff'), 'system');

    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        let compareItems = [];

        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            if (listUri2.endsWith('list2')) {
                compareItems = [
                    { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll' },
                    { did: 'did:plc:target3', handle: 'target-none.bsky.social', displayName: 'Target None (Bot)' }
                ];
            } else {
                compareItems = [
                    { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Protected Account 🛡️' }
                ];
            }
        } else {
            const { items } = await fetchAllPages(`${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(listUri2)}&limit=100`, 'items');
            items.forEach(it => {
                compareItems.push({
                    did: it.subject.did,
                    handle: it.subject.handle,
                    displayName: it.subject.displayName || it.subject.handle,
                    avatar: it.subject.avatar || ''
                });
            });
        }

        // Einblendungen eines früheren Vergleichs entfernen, Rest zurücksetzen
        listsState.members = realMembers();
        listsState.members.forEach(m => { delete m.diffStatus; });

        const primaryMap = new Map(listsState.members.map(m => [m.did, m]));
        const compareDids = new Set(compareItems.map(m => m.did));

        listsState.members.forEach(m => {
            if (!compareDids.has(m.did)) {
                m.diffStatus = 'removed';
            } else {
                m.diffStatus = 'common';
            }
        });

        const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
        
        compareItems.forEach(item => {
            if (!primaryMap.has(item.did)) {
                let relation = 'none';
                if (blockedDids.has(item.did)) relation = 'blocked';
                else if (state.myFollows.has(item.did) && state.myFollowers.has(item.did)) relation = 'mutual';
                else if (state.myFollows.has(item.did)) relation = 'following';
                else if (state.myFollowers.has(item.did)) relation = 'follower';

                const isProtected = state.whitelist.has(item.did) || relation === 'mutual' || relation === 'following';

                listsState.members.push({
                    did: item.did,
                    handle: item.handle,
                    displayName: item.displayName,
                    avatar: item.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: false,
                    isProtected: isProtected,
                    diffStatus: 'added',
                    rkey: ''
                });
            }
        });

        log(t('lists_tools.vergleich_abgeschlossen_gefunden_hinzuge', { count: listsState.members.filter(m => m.diffStatus === 'added').length, count2: listsState.members.filter(m => m.diffStatus === 'removed').length }), 'success');
        
        renderListMembers();
        updateListsStats();

    } catch (err) {
        log(t('lists_tools.fehler_beim_vergleichen_der_listen', { error: getErrorMessage(err) }), 'error');
        alert(t('lists_tools.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnListsCompare.disabled = false;
    }
}
export async function importListFromUrl() {
    const url = DOM.inputListsImportUrl.value.trim();
    if (!url) {
        alert(t('lists_tools.bitte_gib_eine_gueltige_url'));
        return;
    }

    DOM.btnListsImportUrl.disabled = true;
    log(t('lists_tools.lade_liste_von_url', { url }), 'system');

    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        let textContent = '';

        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            textContent = `did:plc:target3\nregular-troll.bsky.social`;
        } else {
            const res = await fetch(url);
            if (!res.ok) {
                throw new Error(t('lists_tools.http_fehler', { status: res.status, statusText: res.statusText }));
            }
            textContent = await res.text();
        }

        let format = 'txt';
        if (url.endsWith('.json')) format = 'json';
        else if (url.endsWith('.csv')) format = 'csv';
        else if (textContent.trim().startsWith('[') || textContent.trim().startsWith('{')) format = 'json';

        const validEntries = parseListContent(textContent, format);
        log(t('lists_tools.url_import_geladen_eintraege_gefunden', { count: validEntries.length }), 'info');

        await executeImportFlow(validEntries, 'URL-Import');

    } catch (err) {
        log(t('lists_tools.fehler_beim_url_import', { error: err.message }), 'error');
        alert(t('lists_tools.fehler', { error: err.message }));
    } finally {
        DOM.btnListsImportUrl.disabled = false;
    }
}
// Alle eigenen listblock-Einträge (seitenweise), die die Liste abonnieren.
async function findListblockRecords(listUri) {
    const { items } = await fetchAllPages(`${state.session.serverUrl}/xrpc/com.atproto.repo.listRecords?repo=${encodeURIComponent(state.session.did)}&collection=app.bsky.graph.listblock&limit=100`, 'records');
    return items.filter(r => r.value?.subject === listUri);
}
export async function handleSubscription(purpose) {
    const rawUri = DOM.inputListsSubUri.value.trim();
    if (!rawUri) {
        alert(t('lists_tools.bitte_gib_eine_listen_uri'));
        return;
    }

    let listUri = rawUri;
    if (rawUri.startsWith('https://')) {
        const parts = rawUri.split('/profile/');
        if (parts.length > 1) {
            const subParts = parts[1].split('/lists/');
            if (subParts.length > 1) {
                const handle = subParts[0];
                const rkey = subParts[1].split('?')[0];
                log(t('lists_tools.aufloesen_der_listen_url_fuer', { handle, rkey }), 'system');
                try {
                    const isMock = state.session && state.session.did === 'did:plc:testuser123';
                    let did = 'did:plc:mock_user';
                    if (!isMock) {
                        const resolveRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`);
                        did = resolveRes.did;
                    }
                    listUri = `at://${did}/app.bsky.graph.list/${rkey}`;
                } catch (resErr) {
                    alert(t('lists_tools.konnte_die_url_nicht_aufloesen', { error: getErrorMessage(resErr) }));
                    return;
                }
            }
        }
    }

    const typeText = purpose === 'block' ? t('lists_tools.blockier_abonnement') : t('lists_tools.stummschaltungs_abonnement');
    log(t('lists_tools.erstelle_fuer_liste', { typeText, listUri }), 'system');

    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            log(`[Mock] Liste ${listUri} erfolgreich als ${purpose} abonniert.`, 'success');
            alert(`[Mock] Liste erfolgreich abonniert!`);
        } else {
            if (purpose === 'block' && (await findListblockRecords(listUri)).length > 0) {
                // Kein zweiter listblock-Eintrag für dieselbe Liste
                log(t('lists_tools.block_abo_besteht_bereits', { listUri }), 'info');
                alert(t('lists_tools.block_abo_besteht_bereits', { listUri }));
                fetchMyLists();
                return;
            }
            if (purpose === 'block') {
                await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                    method: 'POST',
                    body: JSON.stringify({
                        repo: state.session.did,
                        collection: 'app.bsky.graph.listblock',
                        record: {
                            $type: 'app.bsky.graph.listblock',
                            subject: listUri,
                            createdAt: new Date().toISOString()
                        }
                    })
                });
            } else {
                await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.graph.muteActorList`, {
                    method: 'POST',
                    body: JSON.stringify({ list: listUri })
                });
            }
            log(t('lists_tools.abonnement_fuer_liste_erfolgreich_einger', { listUri }), 'success');
            alert(t('lists_tools.liste_erfolgreich_als_abonniert', { kind: purpose === 'block' ? t('lists_tools.blockierliste') : t('lists_tools.stummschaltungsliste') }));
        }
        fetchMyLists();
    } catch (err) {
        log(t('lists_tools.fehler_beim_abonnieren_der_liste', { error: getErrorMessage(err) }), 'error');
        alert(t('lists_tools.fehler', { error: getErrorMessage(err) }));
    }
}
export async function handleUnsubscribe() {
    const rawUri = DOM.inputListsSubUri.value.trim();
    if (!rawUri) {
        alert(t('lists_tools.bitte_gib_eine_listen_uri_2'));
        return;
    }

    let listUri = rawUri;
    if (rawUri.startsWith('https://')) {
        const parts = rawUri.split('/profile/');
        if (parts.length > 1) {
            const subParts = parts[1].split('/lists/');
            if (subParts.length > 1) {
                const handle = subParts[0];
                const rkey = subParts[1].split('?')[0];
                try {
                    const isMock = state.session && state.session.did === 'did:plc:testuser123';
                    let did = 'did:plc:mock_user';
                    if (!isMock) {
                        const resolveRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`);
                        did = resolveRes.did;
                    }
                    listUri = `at://${did}/app.bsky.graph.list/${rkey}`;
                } catch (resErr) {
                    alert(t('lists_tools.konnte_url_nicht_aufloesen', { error: getErrorMessage(resErr) }));
                    return;
                }
            }
        }
    }

    log(t('lists_tools.loesche_abonnement_unmute_unblock_fuer', { listUri }), 'system');

    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            log(`[Mock] Liste ${listUri} erfolgreich deabonniert.`, 'success');
            alert(`[Mock] Liste erfolgreich deabonniert!`);
        } else {
            // Fehler sammeln statt verschlucken: Erfolg nur melden, wenn wirklich alles geklappt hat
            const errors = [];
            try {
                // unmuteActorList ist idempotent und schlägt nicht fehl, wenn die Liste nicht stummgeschaltet ist
                await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.graph.unmuteActorList`, {
                    method: 'POST',
                    body: JSON.stringify({ list: listUri })
                });
                log(t('lists_tools.mute_abonnement_aufgehoben'), 'success');
            } catch (muteErr) {
                errors.push(getErrorMessage(muteErr));
            }

            try {
                // Alle Seiten durchsuchen und jeden passenden listblock-Eintrag löschen
                const matches = await findListblockRecords(listUri);
                let deleted = 0;
                for (const match of matches) {
                    try {
                        await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.deleteRecord`, {
                            method: 'POST',
                            body: JSON.stringify({
                                repo: state.session.did,
                                collection: 'app.bsky.graph.listblock',
                                rkey: match.uri.split('/').pop()
                            })
                        });
                        deleted++;
                    } catch (deleteErr) {
                        errors.push(getErrorMessage(deleteErr));
                    }
                }
                if (deleted > 0) log(t('lists_tools.block_abonnement_aufgehoben'), 'success');
            } catch (blockErr) {
                errors.push(getErrorMessage(blockErr));
            }
            
            if (errors.length > 0) {
                fetchMyLists();
                throw new Error(errors.join('; '));
            }
            log(t('lists_tools.abonnements_fuer_liste_geloescht', { listUri }), 'success');
            alert(t('lists_tools.abonnements_fuer_diese_liste_wurden'));
        }
        fetchMyLists();
    } catch (err) {
        log(t('lists_tools.fehler_beim_deabonnieren', { error: getErrorMessage(err) }), 'error');
        alert(t('lists_tools.fehler', { error: getErrorMessage(err) }));
    }
}