// Block-Entferner: Auswahl als Liste exportieren/importieren.
import { startRestoringFlow } from './blocklist-actions.js';
import { renderBlocklist, updateStats } from './blocklist-view.js';
import { addListItems, apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

// Mute-List Export & Import logic
DOM.btnExportList.addEventListener('click', async () => {
    const listToExport = state.blockedUsers.filter(u => u.selected && u.status !== 'unblocked');
    if (listToExport.length === 0) {
        alert(t('bl_mutelist.bitte_waehle_mindestens_ein_konto'));
        return;
    }
    
    const listName = prompt(t('bl_mutelist.gib_einen_namen_fuer_die'), t('bl_mutelist.blockliste_export'));
    if (!listName) return;
    
    const listDesc = prompt(t('bl_mutelist.gib_eine_beschreibung_fuer_die'), t('bl_mutelist.exportierte_liste_aus_c_t'));
    
    log(t('bl_mutelist.erstelle_mute_liste_auf_bluesky', { listName }), 'system');
    
    try {
        if (state.isDryRun) {
            log(`[Dry-Run] Würde Mute-Liste "${listName}" mit ${listToExport.length} Konten erstellen.`, 'success');
            return;
        }
        
        const listRecord = {
            $type: 'app.bsky.graph.list',
            name: listName,
            purpose: 'app.bsky.graph.defs#modlist',
            description: listDesc || '',
            createdAt: new Date().toISOString()
        };
        
        const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
            method: 'POST',
            body: JSON.stringify({
                repo: state.session.did,
                collection: 'app.bsky.graph.list',
                record: listRecord
            })
        });
        
        const listUri = createListRes.uri;
        log(t('bl_mutelist.mute_liste_auf_bluesky_angelegt', { listUri }), 'success');
        
        log(t('bl_mutelist.fuege_konten_der_mute_liste', { count: listToExport.length }), 'info');
        
        await addListItems(listUri, listToExport, { continueOnError: true });
        log(t('bl_mutelist.mute_liste_erfolgreich_fertiggestellt'), 'success');
        alert(t('bl_mutelist.mute_liste_wurde_erfolgreich_mit', { listName, count: listToExport.length }));
        
    } catch (err) {
        log(t('bl_mutelist.fehler_beim_erstellen_der_liste', { error: getErrorMessage(err) }), 'error');
        alert(t('bl_mutelist.fehler_beim_erstellen_der_mute', { error: getErrorMessage(err) }));
    }
});
DOM.btnImportList.addEventListener('click', async () => {
    let listInput = prompt(t('bl_mutelist.gib_den_link_oder_die'));
    if (!listInput) return;
    
    let listUri = '';
    
    const urlMatch = listInput.match(/\/profile\/([^/]+)\/lists\/([^/]+)/i);
    if (urlMatch) {
        const profileHandleOrDid = urlMatch[1];
        const rkey = urlMatch[2];
        log(t('bl_mutelist.loese_profil_fuer_listenaufloesung_auf', { profileHandleOrDid }), 'info');
        try {
            const actorProfile = await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.actor.getProfile?actor=${profileHandleOrDid}`);
            listUri = `at://${actorProfile.did}/app.bsky.graph.list/${rkey}`;
        } catch (err) {
            alert(t('bl_mutelist.fehler_beim_aufloesen_des_listen', { error: getErrorMessage(err) }));
            return;
        }
    } else if (listInput.startsWith('at://')) {
        listUri = listInput;
    } else {
        alert(t('bl_mutelist.ungueltiges_format_bitte_gib_eine'));
        return;
    }
    
    log(t('bl_mutelist.lade_konten_aus_liste', { listUri }), 'system');
    
    try {
        let cursor = '';
        const listItems = [];
        let listData = null;
        do {
            let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(listUri)}&limit=100`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            const res = await apiFetch(url);
            if (!listData) {
                listData = res;
            }
            if (res.items) {
                listItems.push(...res.items);
            }
            cursor = res.cursor;
        } while (cursor);
        
        if (listItems.length === 0) {
            log(t('bl_mutelist.keine_eintraege_in_der_geladenen'), 'warning');
            alert(t('bl_mutelist.die_geladene_liste_ist_leer'));
            return;
        }
        
        log(t('bl_mutelist.liste_geladen_mit_konten', { name: listData.list.name, count: listItems.length }), 'success');
        
        const listDids = new Set(listItems.map(item => item.subject.did));
        let matchedCount = 0;
        
        state.blockedUsers.forEach(user => {
            const isWhitelisted = state.whitelist.has(user.did);
            if (listDids.has(user.did) && user.status === 'blocked' && !isWhitelisted) {
                user.selected = true;
                matchedCount++;
            }
        });
        
        updateStats();
        renderBlocklist();
        
        const currentDids = new Set(state.blockedUsers.map(u => u.did));
        const missingDids = listItems.filter(item => !currentDids.has(item.subject.did)).map(item => ({
            did: item.subject.did,
            handle: item.subject.handle,
            displayName: item.subject.displayName || item.subject.handle
        }));
        
        let alertMsg = t('bl_mutelist.liste_importiert_konten_wurden_in', { name: listData.list.name, matchedCount });
        
        if (missingDids.length > 0) {
            alertMsg += '\n' + t('bl_mutelist.es_gibt_konten_in_dieser', { count: missingDids.length });
            if (confirm(t('bl_mutelist.moechtest_du_diese_konten_jetzt', { alertMsg, count: missingDids.length }))) {
                await startRestoringFlow(missingDids);
            }
        } else {
            alert(alertMsg);
        }
        
    } catch (err) {
        log(t('bl_mutelist.fehler_beim_laden_der_liste', { error: getErrorMessage(err) }), 'error');
        alert(t('bl_mutelist.fehler_beim_importieren_der_liste', { error: getErrorMessage(err) }));
    }
});