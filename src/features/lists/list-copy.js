// Listen-Manager: Listen klonen, verschmelzen, Starter Packs erstellen.
import { fetchMyLists } from './list-loading.js';
import { realMembers } from './lists-state.js';
import { addListItems, apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { fetchAllPages } from '../../shared/paginate.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

const MODLIST = 'app.bsky.graph.defs#modlist';
const CURATELIST = 'app.bsky.graph.defs#curatelist';
const listPurpose = uri => state.userLists.find(l => l.uri === uri)?.purpose;

export async function createStarterpackFromSelectedList() {
    const packName = DOM.inputStarterpackName.value.trim();
    const packDesc = DOM.inputStarterpackDesc.value.trim();
    const listUri = DOM.selectUserListsPrimary.value;
    
    if (!listUri) {
        alert(t('lists_copy.bitte_waehle_zuerst_eine_primaere'));
        return;
    }
    if (!packName) {
        alert(t('lists_copy.bitte_gib_einen_namen_fuer'));
        return;
    }
    
    const members = realMembers(); // ohne per Vergleich eingeblendete Konten
    if (members.length === 0) {
        alert(t('lists_copy.die_ausgewaehlte_liste_hat_keine'));
        return;
    }
    
    DOM.btnListsCreateStarterpack.disabled = true;
    log(t('lists_copy.erstelle_starter_pack', { packName }), 'system');
    
    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            log(`[Mock] Starter Pack "${packName}" erfolgreich erstellt!`, 'success');
            alert(`[Mock] Starter Pack "${packName}" wurde erfolgreich mit ${members.length} Mitgliedern erstellt!`);
            DOM.inputStarterpackName.value = '';
            DOM.inputStarterpackDesc.value = '';
        } else {
            log(t('lists_copy.schritt_1_erstelle_referenzliste'), 'info');
            const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.list',
                    record: {
                        $type: 'app.bsky.graph.list',
                        name: packName,
                        purpose: 'app.bsky.graph.defs#referencelist',
                        description: packDesc || t('lists_copy.erstellt_mit_c_t_h'),
                        createdAt: new Date().toISOString()
                    }
                })
            });
            const newListUri = createListRes.uri;
            log(t('lists_copy.referenzliste_erstellt_fuege_mitglieder_', { newListUri }), 'info');
            
            await addListItems(newListUri, members);
            
            log(t('lists_copy.schritt_3_erstelle_starter_pack'), 'info');
            await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.starterpack',
                    record: {
                        $type: 'app.bsky.graph.starterpack',
                        list: newListUri,
                        name: packName,
                        description: packDesc || '',
                        createdAt: new Date().toISOString()
                    }
                })
            });
            
            log(t('lists_copy.starter_pack_erfolgreich_erstellt', { packName }), 'success');
            alert(t('lists_copy.starter_pack_wurde_erfolgreich_mit', { packName, count: members.length }));
            DOM.inputStarterpackName.value = '';
            DOM.inputStarterpackDesc.value = '';
            fetchMyLists();
        }
    } catch (err) {
        log(t('lists_copy.fehler_beim_erstellen_des_starter', { error: getErrorMessage(err) }), 'error');
        alert(t('lists_copy.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnListsCreateStarterpack.disabled = false;
    }
}

export async function cloneSelectedList() {
    const listUri = DOM.selectUserListsPrimary.value;
    const newName = DOM.inputCloneListName.value.trim();
    
    if (!listUri) {
        alert(t('lists_copy.bitte_waehle_zuerst_eine_primaere_2'));
        return;
    }
    if (!newName) {
        alert(t('lists_copy.bitte_gib_einen_namen_fuer_2'));
        return;
    }
    
    DOM.btnListsClone.disabled = true;
    log(t('lists_copy.klone_liste_auf_bluesky'), 'system');
    
    try {
        const members = realMembers(); // ohne per Vergleich eingeblendete Konten
        if (members.length === 0) {
            log(t('lists_copy.die_liste_hat_keine_mitglieder'), 'warning');
            alert(t('lists_copy.die_liste_hat_keine_mitglieder'));
            DOM.btnListsClone.disabled = false;
            return;
        }
        
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            log(`[Mock] Liste geklont unter dem Namen "${newName}" mit ${members.length} Mitgliedern.`, 'success');
            alert(`[Mock] Liste "${newName}" erfolgreich erstellt und geklont!`);
            DOM.inputCloneListName.value = '';
            
        } else {
            const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.list',
                    record: {
                        $type: 'app.bsky.graph.list',
                        name: newName,
                        // Klon übernimmt den Zweck der Quelle (Moderationsliste bleibt Moderationsliste)
                        purpose: listPurpose(listUri) || CURATELIST,
                        description: t('lists_copy.geklont_mit_c_t_h'),
                        createdAt: new Date().toISOString()
                    }
                })
            });
            const newListUri = createListRes.uri;
            log(t('lists_copy.neue_liste_erstellt_fuege_mitglieder', { newListUri }), 'info');
            
            await addListItems(newListUri, members);
            
            log(t('lists_copy.liste_erfolgreich_geklont'), 'success');
            alert(t('lists_copy.liste_wurde_erfolgreich_mit_mitgliedern', { newName, count: members.length }));
            DOM.inputCloneListName.value = '';
            fetchMyLists();
        }
    } catch (err) {
        log(t('lists_copy.fehler_beim_klonen', { error: getErrorMessage(err) }), 'error');
        alert(t('lists_copy.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnListsClone.disabled = false;
    }
}
export async function mergeSelectedLists() {
    const listUri1 = DOM.selectUserListsPrimary.value;
    const listUri2 = DOM.selectUserListsSecondary.value;
    const newName = DOM.inputMergeListName.value.trim();
    
    if (!listUri1 || !listUri2) {
        alert(t('lists_copy.bitte_waehle_zwei_listen_zum'));
        return;
    }
    if (listUri1 === listUri2) {
        alert(t('lists_copy.bitte_waehle_zwei_unterschiedliche_liste'));
        return;
    }
    if (!newName) {
        alert(t('lists_copy.bitte_gib_einen_namen_fuer_3'));
        return;
    }
    
    DOM.btnListsMerge.disabled = true;
    log(t('lists_copy.fuehre_listen_zusammen'), 'system');
    
    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        let membersToMerge = [];
        
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            membersToMerge = [
                { did: 'did:plc:protected1', handle: 'protected-user' },
                { did: 'did:plc:regular3', handle: 'regular-troll' },
                { did: 'did:plc:target3', handle: 'target-none' }
            ];
            log(`[Mock] Listen zusammengeführt unter dem Namen "${newName}" mit ${membersToMerge.length} Mitgliedern.`, 'success');
            alert(`[Mock] Liste "${newName}" erfolgreich zusammengeführt!`);
            DOM.inputMergeListName.value = '';
            
        } else {
            const listUrl = uri => `${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(uri)}&limit=100`;
            const { items: items1 } = await fetchAllPages(listUrl(listUri1), 'items');
            const { items: items2 } = await fetchAllPages(listUrl(listUri2), 'items');
            
            const unionMap = new Map();
            items1.forEach(it => unionMap.set(it.subject.did, it.subject));
            items2.forEach(it => unionMap.set(it.subject.did, it.subject));
            
            membersToMerge = Array.from(unionMap.values());
            log(t('lists_copy.einzigartige_mitglieder_gefunden_erstell', { count: membersToMerge.length }), 'info');
            
            const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.list',
                    record: {
                        $type: 'app.bsky.graph.list',
                        name: newName,
                        // Moderationsliste nur, wenn beide Quellen Moderationslisten sind; sonst Kurationsliste
                        purpose: listPurpose(listUri1) === MODLIST && listPurpose(listUri2) === MODLIST ? MODLIST : CURATELIST,
                        description: t('lists_copy.zusammengefuehrt_mit_c_t_h'),
                        createdAt: new Date().toISOString()
                    }
                })
            });
            const newListUri = createListRes.uri;
            log(t('lists_copy.neue_liste_erstellt_fuege_mitglieder', { newListUri }), 'info');
            
            await addListItems(newListUri, membersToMerge);
            
            log(t('lists_copy.listen_erfolgreich_zusammengefuehrt'), 'success');
            alert(t('lists_copy.liste_wurde_erfolgreich_mit_mitgliedern_2', { newName, count: membersToMerge.length }));
            DOM.inputMergeListName.value = '';
            fetchMyLists();
        }
    } catch (err) {
        log(t('lists_copy.fehler_beim_zusammenfuehren', { error: getErrorMessage(err) }), 'error');
        alert(t('lists_copy.fehler', { error: getErrorMessage(err) }));
    } finally {
        DOM.btnListsMerge.disabled = false;
    }
}
