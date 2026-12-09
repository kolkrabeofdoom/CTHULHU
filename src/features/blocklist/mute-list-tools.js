// Block-Entferner: Auswahl als Liste exportieren/importieren.
import { renderBlocklist, startRestoringFlow, updateStats } from './blocklist.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';

// Mute-List Export & Import logic
DOM.btnExportList.addEventListener('click', async () => {
    const listToExport = state.blockedUsers.filter(u => u.selected && u.status !== 'unblocked');
    if (listToExport.length === 0) {
        alert('Bitte wähle mindestens ein Konto aus der Liste aus!');
        return;
    }
    
    const listName = prompt('Gib einen Namen für die Mute-Liste ein:', 'Blockliste Export');
    if (!listName) return;
    
    const listDesc = prompt('Gib eine Beschreibung für die Mute-Liste ein (optional):', 'Exportierte Liste aus C.T.H.U.L.H.U.');
    
    log(`Erstelle Mute-Liste "${listName}" auf Bluesky...`, 'system');
    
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
        log(`Mute-Liste auf Bluesky angelegt: ${listUri}`, 'success');
        
        log(`Füge ${listToExport.length} Konten der Mute-Liste hinzu...`, 'info');
        
        const CONCURRENCY = 4;
        const THROTTLE_DELAY = 100;
        const queue = [...listToExport];
        const workers = [];
        
        const worker = async () => {
            while (queue.length > 0) {
                const user = queue.shift();
                if (!user) continue;
                
                try {
                    await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY));
                    await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                        method: 'POST',
                        body: JSON.stringify({
                            repo: state.session.did,
                            collection: 'app.bsky.graph.listitem',
                            record: {
                                $type: 'app.bsky.graph.listitem',
                                subject: user.did,
                                list: listUri,
                                createdAt: new Date().toISOString()
                            }
                        })
                    });
                    log(`Hinzugefügt zur Liste: @${user.handle}`, 'success');
                } catch (err) {
                    log(`Fehler bei @${user.handle} (Mute-Liste): ${getErrorMessage(err)}`, 'error');
                }
            }
        };
        
        for (let i = 0; i < Math.min(CONCURRENCY, queue.length); i++) {
            workers.push(worker());
        }
        
        await Promise.all(workers);
        log(`Mute-Liste erfolgreich fertiggestellt!`, 'success');
        alert(`Mute-Liste "${listName}" wurde erfolgreich mit ${listToExport.length} Konten auf Bluesky erstellt!`);
        
    } catch (err) {
        log(`Fehler beim Erstellen der Liste: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler beim Erstellen der Mute-Liste: ${getErrorMessage(err)}`);
    }
});
DOM.btnImportList.addEventListener('click', async () => {
    let listInput = prompt('Gib den Link oder die AT-URI einer Bluesky-Liste ein:\n(z.B. at://did:plc:xxx/app.bsky.graph.list/rkey oder die URL aus der App)');
    if (!listInput) return;
    
    let listUri = '';
    
    const urlMatch = listInput.match(/\/profile\/([^/]+)\/lists\/([^/]+)/i);
    if (urlMatch) {
        const profileHandleOrDid = urlMatch[1];
        const rkey = urlMatch[2];
        log(`Löse Profil ${profileHandleOrDid} für Listenauflösung auf...`, 'info');
        try {
            const actorProfile = await apiFetch(`${state.session.serverUrl}/xrpc/app.bsky.actor.getProfile?actor=${profileHandleOrDid}`);
            listUri = `at://${actorProfile.did}/app.bsky.graph.list/${rkey}`;
        } catch (err) {
            alert(`Fehler beim Auflösen des Listen-Profils: ${getErrorMessage(err)}`);
            return;
        }
    } else if (listInput.startsWith('at://')) {
        listUri = listInput;
    } else {
        alert('Ungültiges Format! Bitte gib eine gültige AT-URI oder Bluesky-Listen-URL ein.');
        return;
    }
    
    log(`Lade Konten aus Liste: ${listUri}...`, 'system');
    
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
            log('Keine Einträge in der geladenen Liste gefunden.', 'warning');
            alert('Die geladene Liste ist leer.');
            return;
        }
        
        log(`Liste geladen: "${listData.list.name}" mit ${listItems.length} Konten.`, 'success');
        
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
        
        let alertMsg = `Liste "${listData.list.name}" importiert.\n- ${matchedCount} Konten wurden in deiner Blockliste markiert.`;
        
        if (missingDids.length > 0) {
            alertMsg += `\n- Es gibt ${missingDids.length} Konten in dieser Liste, die du aktuell NICHT blockierst.`;
            if (confirm(`${alertMsg}\n\nMöchtest du diese ${missingDids.length} Konten jetzt blockieren?`)) {
                await startRestoringFlow(missingDids);
            }
        } else {
            alert(alertMsg);
        }
        
    } catch (err) {
        log(`Fehler beim Laden der Liste: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler beim Importieren der Liste: ${getErrorMessage(err)}`);
    }
});