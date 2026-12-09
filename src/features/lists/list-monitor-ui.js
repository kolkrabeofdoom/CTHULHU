import { ListMonitorCore } from './list-monitor-core.js';
import { apiFetch } from '../../shared/api.js';
import { fetchMyFollowsAndFollowers } from '../../shared/contacts.js';
import { state } from '../../shared/state.js';
import { readStoredWhitelist } from '../../shared/whitelist-store.js';

export const listMonitorUI = (() => {
    const make = (tag, text, className) => { const element = document.createElement(tag); if (text) element.textContent = text; if (className) element.className = className; return element; };
    const button = (text, handler, className = 'btn btn-small btn-secondary') => { const element = make('button', text, className); element.type = 'button'; element.addEventListener('click', handler); return element; };
    const panel = make('section', null, 'card list-monitor-card fade-in');
    panel.setAttribute('aria-labelledby', 'list-monitor-title');
    const title = make('h2', 'Änderungen abonnierter Moderationslisten'); title.id = 'list-monitor-title';
    const intro = make('p', 'Vergleicht aktuelle Listenmitglieder mit einem lokal gespeicherten Stand. Der erste Scan legt nur die Vergleichsbasis an.');
    const controls = make('div', null, 'list-monitor-controls');
    const select = make('select'); select.setAttribute('aria-label', 'Abonnierte Moderationsliste auswählen');
    const scanOne = button('Ausgewählte Liste prüfen', () => scanSelected());
    const scanAll = button('Alle Abos prüfen', () => scanAllSubscriptions());
    controls.append(select, scanOne, scanAll);
    const status = make('p', 'Noch keine Prüfung in dieser Sitzung.', 'list-monitor-status'); status.setAttribute('role', 'status');
    const history = make('div', null, 'list-monitor-history');
    const utilities = make('div', null, 'list-monitor-controls');
    utilities.append(button('Verlauf exportieren', exportHistory), button('Lokalen Verlauf löschen', clearHistory));
    panel.append(title, intro, controls, status, history, utilities);
    const listsTab = document.getElementById('tab-lists');
    listsTab.querySelector('.dashboard-grid')?.after(panel);
    let currentScope = '', busy = false;
    const accountScope = () => state.session ? encodeURIComponent(state.session.serverUrl + '|' + state.session.did) : '';
    const storageKey = () => 'cthulhu_list_monitor_v1_' + accountScope();
    function assertScope(expected) {
        if (!state.session || accountScope() !== expected) throw new Error('Das angemeldete Konto hat während der Prüfung gewechselt. Es wurde nichts gespeichert.');
    }
    function loadStore() {
        const raw = localStorage.getItem(storageKey());
        if (!raw) return { version: ListMonitorCore.VERSION, lists: {} };
        const value = JSON.parse(raw);
        if (value?.version !== ListMonitorCore.VERSION || !value.lists || typeof value.lists !== 'object') throw new Error('Der lokale Listenverlauf hat ein unbekanntes Format. Exportiere oder lösche ihn, bevor du weiterprüfst.');
        return value;
    }
    function subscriptions() {
        return state.userLists.filter(list => list.purpose === 'app.bsky.graph.defs#modlist' && list.subscriptionKinds?.length);
    }
    function typeLabel(kinds) {
        return kinds.includes('block') && kinds.includes('mute') ? 'Block- und Mute-Abo' : kinds.includes('block') ? 'Block-Abo' : 'Mute-Abo';
    }
    function refreshSelector() {
        const chosen = select.value, lists = subscriptions(); select.replaceChildren();
        if (!lists.length) {
            const option = make('option', 'Keine abonnierten Moderationslisten gefunden'); option.value = ''; select.append(option);
            scanOne.disabled = true; scanAll.disabled = true;
        } else {
            for (const list of lists) { const option = make('option', `${list.name} · ${typeLabel(list.subscriptionKinds)}`); option.value = list.uri; select.append(option); }
            if (lists.some(list => list.uri === chosen)) select.value = chosen;
            scanOne.disabled = busy; scanAll.disabled = busy;
        }
        renderHistory();
    }
    async function ensureContacts(scope) {
        if (!state.myFollowsLoaded || !state.myFollowersLoaded) await fetchMyFollowsAndFollowers();
        assertScope(scope);
        try { state.whitelist = readStoredWhitelist(state.session.did) || new Set(); }
        catch (_) { throw new Error('Die aktuelle Whitelist konnte nicht gelesen werden. Die Vergleichsbasis wurde nicht verändert.'); }
    }
    function reasons(did) {
        const result = [];
        if (state.whitelist.has(did)) result.push('Whitelist');
        const following = state.myFollows.has(did), follower = state.myFollowers.has(did);
        if (following && follower) result.push('Gegenseitiger Kontakt');
        else if (following) result.push('Du folgst diesem Konto');
        else if (follower) result.push('Dieses Konto folgt dir');
        return result;
    }
    function mockMembers(list, hasBaseline) {
        if (list.uri.endsWith('/list2')) return hasBaseline ? [
            { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll' },
            { did: 'did:plc:newlistmember', handle: 'neues-mitglied.bsky.social', displayName: 'Neues Listenmitglied' }
        ] : [
            { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Geschützter Kontakt' },
            { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll' }
        ];
        return hasBaseline ? [
            { did: 'did:plc:target2', handle: 'target-follower.bsky.social', displayName: 'Folgt dir' },
            { did: 'did:plc:quietnew', handle: 'ruhiges-profil.bsky.social', displayName: 'Ruhiges Profil' }
        ] : [{ did: 'did:plc:target2', handle: 'target-follower.bsky.social', displayName: 'Folgt dir' }];
    }
    async function fetchMembers(list, hasBaseline, scope) {
        if (state.session.did === 'did:plc:testuser123') { await new Promise(resolve => setTimeout(resolve, 200)); return mockMembers(list, hasBaseline); }
        const members = [], cursors = new Set(); let cursor = '', pages = 0;
        do {
            let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(list.uri)}&limit=100`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            const data = await apiFetch(url);
            assertScope(scope);
            for (const item of data.items || []) members.push({ did: item.subject.did, handle: item.subject.handle, displayName: item.subject.displayName || '' });
            cursor = data.cursor || ''; pages++;
            if (cursor && cursors.has(cursor)) throw new Error('Die Liste lieferte wiederholt dieselbe Seite. Die Vergleichsbasis wurde nicht verändert.');
            cursors.add(cursor);
            if (pages > 500) throw new Error('Die Liste überschreitet die sichere Abrufgrenze von 50.000 Einträgen. Die Vergleichsbasis wurde nicht verändert.');
        } while (cursor);
        return members;
    }
    async function withLock(scope, action) {
        if (!navigator.locks) throw new Error('Dieser Browser unterstützt keine sichere lokale Sperre für den Listenverlauf.');
        let acquired = false;
        await navigator.locks.request('cthulhu_list_monitor_' + scope, { ifAvailable: true }, async lock => {
            if (!lock) return;
            acquired = true; await action();
        });
        if (!acquired) throw new Error('Der Listenverlauf wird bereits in einem anderen Tab aktualisiert.');
    }
    async function scan(list) {
        const scope = accountScope(); assertScope(scope);
        await withLock(scope, async () => {
            let store = loadStore();
            const old = store.lists[list.uri];
            status.textContent = `Lade „${list.name}“ vollständig …`;
            const members = await fetchMembers(list, !!old?.snapshot, scope);
            await ensureContacts(scope);
            const result = ListMonitorCore.record(store, list, members, reasons);
            assertScope(scope);
            localStorage.setItem(storageKey(), JSON.stringify(result.store));
            if (result.baselineCreated) status.textContent = `Vergleichsbasis für „${list.name}“ mit ${members.length} Mitgliedern gespeichert.`;
            else if (!result.event.changes.length) status.textContent = `Keine Änderungen in „${list.name}“ seit dem letzten vollständigen Scan.`;
            else status.textContent = `„${list.name}“: ${result.event.added} hinzugefügt, ${result.event.removed} entfernt, ${result.event.contacts} eigene Kontakte betroffen.`;
        });
    }
    async function run(task) {
        if (busy) return;
        busy = true; refreshSelector();
        try { await task(); }
        catch (error) { status.textContent = 'Prüfung fehlgeschlagen: ' + error.message; }
        finally { busy = false; refreshSelector(); }
    }
    function scanSelected() {
        return run(async () => {
            const list = subscriptions().find(item => item.uri === select.value);
            if (!list) throw new Error('Bitte eine abonnierte Moderationsliste auswählen.');
            await scan(list);
        });
    }
    function scanAllSubscriptions() {
        return run(async () => {
            const lists = subscriptions();
            if (!lists.length) throw new Error('Keine abonnierten Moderationslisten gefunden.');
            for (let index = 0; index < lists.length; index++) { status.textContent = `Prüfe Abo ${index + 1} von ${lists.length}: „${lists[index].name}“ …`; await scan(lists[index]); }
            status.textContent = `${lists.length} abonnierte Moderationslisten vollständig geprüft.`;
        });
    }
    function eventView(event) {
        const details = make('details', null, 'list-monitor-event');
        const date = new Date(event.to).toLocaleString('de-DE');
        details.append(make('summary', `${date}: +${event.added} / −${event.removed} · ${event.contacts} eigene Kontakte`));
        const list = make('ul');
        for (const change of event.changes.slice(0, 200)) {
            const item = make('li', `${change.type === 'added' ? 'Hinzugefügt' : 'Entfernt'}: @${change.handle || change.did}${change.contactReasons.length ? ' · Eigener Kontakt: ' + change.contactReasons.join(', ') : ''}`,
                change.contactReasons.length ? 'list-monitor-contact' : '');
            list.append(item);
        }
        details.append(list);
        if (event.changes.length > 200) details.append(make('p', `${event.changes.length - 200} weitere Änderungen stehen im JSON-Export.`));
        return details;
    }
    function renderHistory() {
        history.replaceChildren();
        if (!state.session) return;
        try {
            const store = loadStore(), entries = Object.values(store.lists).sort((a, b) => b.snapshot.capturedAt.localeCompare(a.snapshot.capturedAt));
            if (!entries.length) return history.append(make('p', 'Noch keine lokale Vergleichsbasis vorhanden.'));
            for (const entry of entries) {
                const section = make('section', null, 'list-monitor-list');
                section.append(make('h3', entry.snapshot.listName));
                section.append(make('p', `${typeLabel(entry.snapshot.subscriptionKinds)} · letzter vollständiger Scan: ${new Date(entry.snapshot.capturedAt).toLocaleString('de-DE')} · ${entry.snapshot.members.length} Mitglieder`));
                if (!entry.history.length) section.append(make('p', 'Vergleichsbasis vorhanden; bisher keine Änderung aufgezeichnet.'));
                else entry.history.forEach(event => section.append(eventView(event)));
                history.append(section);
            }
        } catch (error) { history.append(make('p', 'Lokaler Verlauf kann nicht gelesen werden: ' + error.message, 'list-monitor-error')); }
    }
    function exportHistory() {
        try {
            const data = JSON.stringify(loadStore(), null, 2), url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
            const link = make('a'); link.href = url; link.download = `cthulhu-listenverlauf-${state.session.did}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
            status.textContent = 'Lokaler Listenverlauf exportiert.';
        } catch (error) { status.textContent = 'Export fehlgeschlagen: ' + error.message; }
    }
    function clearHistory() {
        try {
            if (!state.session) throw new Error('Bitte zuerst anmelden.');
            localStorage.removeItem(storageKey()); renderHistory(); status.textContent = 'Lokaler Listenverlauf und Vergleichsbasen gelöscht. Bluesky-Listen blieben unverändert.';
        }
        catch (error) { status.textContent = 'Lokaler Verlauf konnte nicht gelöscht werden: ' + error.message; }
    }
    function sync() {
        const next = accountScope();
        if (next !== currentScope) { currentScope = next; status.textContent = next ? 'Bereit für eine lokale Abo-Prüfung.' : 'Bitte zuerst anmelden.'; }
        refreshSelector();
    }
    window.addEventListener('cthulhu:lists-loaded', sync);
    window.addEventListener('storage', event => { if (event.key === storageKey()) renderHistory(); });
    setInterval(() => { if (accountScope() !== currentScope) sync(); }, 500);
    sync();
    return { refresh: sync, scanSelected, scanAllSubscriptions };
})();
