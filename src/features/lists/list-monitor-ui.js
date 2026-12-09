import { ListMonitorCore } from './list-monitor-core.js';
import { fetchMyFollowsAndFollowers } from '../../shared/contacts.js';
import { fetchPages } from '../../shared/paginate.js';
import { kv, onKvChange } from '../../shared/kv-store.js';
import { state } from '../../shared/state.js';
import { readStoredWhitelist } from '../../shared/whitelist-store.js';
import { t } from '../../shared/i18n.js';

export const listMonitorUI = (() => {
    const make = (tag, text, className) => { const element = document.createElement(tag); if (text) element.textContent = text; if (className) element.className = className; return element; };
    const button = (text, handler, className = 'btn btn-small btn-secondary') => { const element = make('button', text, className); element.type = 'button'; element.addEventListener('click', handler); return element; };
    const panel = make('section', null, 'card list-monitor-card fade-in');
    panel.setAttribute('aria-labelledby', 'list-monitor-title');
    const title = make('h2', t('listmonitor_ui.aenderungen_abonnierter_moderationsliste')); title.id = 'list-monitor-title';
    const intro = make('p', t('listmonitor_ui.vergleicht_aktuelle_listenmitglieder_mit'));
    const controls = make('div', null, 'list-monitor-controls');
    const select = make('select'); select.setAttribute('aria-label', t('listmonitor_ui.abonnierte_moderationsliste_auswaehlen'));
    const scanOne = button(t('listmonitor_ui.ausgewaehlte_liste_pruefen'), () => scanSelected());
    const scanAll = button(t('listmonitor_ui.alle_abos_pruefen'), () => scanAllSubscriptions());
    controls.append(select, scanOne, scanAll);
    const status = make('p', t('listmonitor_ui.noch_keine_pruefung_in_dieser'), 'list-monitor-status'); status.setAttribute('role', 'status');
    const history = make('div', null, 'list-monitor-history');
    const utilities = make('div', null, 'list-monitor-controls');
    utilities.append(button(t('listmonitor_ui.verlauf_exportieren'), exportHistory), button(t('listmonitor_ui.lokalen_verlauf_loeschen'), clearHistory));
    panel.append(title, intro, controls, status, history, utilities);
    const listsTab = document.getElementById('tab-lists');
    listsTab.querySelector('.dashboard-grid')?.after(panel);
    let currentScope = '', busy = false;
    const accountScope = () => state.session ? encodeURIComponent(state.session.serverUrl + '|' + state.session.did) : '';
    const storageKey = () => 'cthulhu_list_monitor_v1_' + accountScope();
    function assertScope(expected) {
        if (!state.session || accountScope() !== expected) throw new Error(t('listmonitor_ui.das_angemeldete_konto_hat_waehrend'));
    }
    // Snapshots wachsen mit der Listengröße und liegen deshalb in IndexedDB (kv-store).
    async function loadStore() {
        const raw = await kv.get(storageKey());
        if (!raw) return { version: ListMonitorCore.VERSION, lists: {} };
        const value = JSON.parse(raw);
        if (value?.version !== ListMonitorCore.VERSION || !value.lists || typeof value.lists !== 'object') throw new Error(t('listmonitor_ui.der_lokale_listenverlauf_hat_ein'));
        return value;
    }
    function subscriptions() {
        return state.userLists.filter(list => list.purpose === 'app.bsky.graph.defs#modlist' && list.subscriptionKinds?.length);
    }
    function typeLabel(kinds) {
        return kinds.includes('block') && kinds.includes('mute') ? t('listmonitor_ui.block_und_mute_abo') : kinds.includes('block') ? t('listmonitor_ui.block_abo') : t('listmonitor_ui.mute_abo');
    }
    function refreshSelector() {
        const chosen = select.value, lists = subscriptions(); select.replaceChildren();
        if (!lists.length) {
            const option = make('option', t('listmonitor_ui.keine_abonnierten_moderationslisten_gefu')); option.value = ''; select.append(option);
            scanOne.disabled = true; scanAll.disabled = true;
        } else {
            for (const list of lists) { const option = make('option', `${list.name} · ${typeLabel(list.subscriptionKinds)}`); option.value = list.uri; select.append(option); }
            if (lists.some(list => list.uri === chosen)) select.value = chosen;
            scanOne.disabled = busy; scanAll.disabled = busy;
        }
        renderHistory();
    }
    async function ensureContacts(scope) {
        // Mit unvollständigen Kontakten würden Ereignisse falsch markiert und die Vergleichsbasis
        // trotzdem fortgeschrieben: dann lieber abbrechen, ohne etwas zu speichern.
        if (!state.myFollowsLoaded || !state.myFollowersLoaded) {
            const complete = await fetchMyFollowsAndFollowers();
            assertScope(scope);
            if (!complete) throw new Error(t('listmonitor_ui.kontakte_unvollstaendig_scan_abgebrochen'));
        }
        assertScope(scope);
        try { state.whitelist = readStoredWhitelist(state.session.did) || new Set(); }
        catch (_) { throw new Error(t('listmonitor_ui.die_aktuelle_whitelist_konnte_nicht')); }
    }
    function reasons(did) {
        const result = [];
        if (state.whitelist.has(did)) result.push(t('listmonitor_ui.whitelist'));
        const following = state.myFollows.has(did), follower = state.myFollowers.has(did);
        if (following && follower) result.push(t('listmonitor_ui.gegenseitiger_kontakt'));
        else if (following) result.push(t('listmonitor_ui.du_folgst_diesem_konto'));
        else if (follower) result.push(t('listmonitor_ui.dieses_konto_folgt_dir'));
        return result;
    }
    function mockMembers(list, hasBaseline) {
        if (list.uri.endsWith('/list2')) return hasBaseline ? [
            { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll' },
            { did: 'did:plc:newlistmember', handle: 'neues-mitglied.bsky.social', displayName: t('listmonitor_ui.neues_listenmitglied') }
        ] : [
            { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: t('listmonitor_ui.geschuetzter_kontakt') },
            { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll' }
        ];
        return hasBaseline ? [
            { did: 'did:plc:target2', handle: 'target-follower.bsky.social', displayName: t('listmonitor_ui.folgt_dir') },
            { did: 'did:plc:quietnew', handle: 'ruhiges-profil.bsky.social', displayName: t('listmonitor_ui.ruhiges_profil') }
        ] : [{ did: 'did:plc:target2', handle: 'target-follower.bsky.social', displayName: t('listmonitor_ui.folgt_dir') }];
    }
    async function fetchMembers(list, hasBaseline, scope) {
        if (state.session.did === 'did:plc:testuser123') { await new Promise(resolve => setTimeout(resolve, 200)); return mockMembers(list, hasBaseline); }
        const members = [];
        const { truncated } = await fetchPages(`${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(list.uri)}&limit=100`, {
            maxPages: 500,
            repeatedCursorError: () => new Error(t('listmonitor_ui.die_liste_lieferte_wiederholt_dieselbe')),
            onPage: data => {
                assertScope(scope);
                for (const item of data.items || []) members.push({ did: item.subject.did, handle: item.subject.handle, displayName: item.subject.displayName || '' });
            }
        });
        if (truncated) throw new Error(t('listmonitor_ui.die_liste_ueberschreitet_die_sichere'));
        return members;
    }
    async function withLock(scope, action) {
        if (!navigator.locks) throw new Error(t('listmonitor_ui.dieser_browser_unterstuetzt_keine_sicher'));
        let acquired = false;
        await navigator.locks.request('cthulhu_list_monitor_' + scope, { ifAvailable: true }, async lock => {
            if (!lock) return;
            acquired = true; await action();
        });
        if (!acquired) throw new Error(t('listmonitor_ui.der_listenverlauf_wird_bereits_in'));
    }
    async function scan(list) {
        const scope = accountScope(); assertScope(scope);
        await withLock(scope, async () => {
            let store = await loadStore();
            const old = store.lists[list.uri];
            status.textContent = t('listmonitor_ui.lade_vollstaendig', { name: list.name });
            const members = await fetchMembers(list, !!old?.snapshot, scope);
            await ensureContacts(scope);
            const result = ListMonitorCore.record(store, list, members, reasons);
            assertScope(scope);
            await kv.setJSON(storageKey(), result.store);
            if (result.baselineCreated) status.textContent = t('listmonitor_ui.vergleichsbasis_fuer_mit_mitgliedern_ges', { name: list.name, count: members.length });
            else if (!result.event.changes.length) status.textContent = t('listmonitor_ui.keine_aenderungen_in_seit_dem', { name: list.name });
            else status.textContent = t('listmonitor_ui.hinzugefuegt_entfernt_eigene_kontakte_be', { name: list.name, added: result.event.added, removed: result.event.removed, contacts: result.event.contacts });
        });
    }
    async function run(task) {
        if (busy) return;
        busy = true; refreshSelector();
        try { await task(); }
        catch (error) { status.textContent = t('listmonitor_ui.pruefung_fehlgeschlagen', { error: error.message }); }
        finally { busy = false; refreshSelector(); }
    }
    function scanSelected() {
        return run(async () => {
            const list = subscriptions().find(item => item.uri === select.value);
            if (!list) throw new Error(t('listmonitor_ui.bitte_eine_abonnierte_moderationsliste_a'));
            await scan(list);
        });
    }
    function scanAllSubscriptions() {
        return run(async () => {
            const lists = subscriptions();
            if (!lists.length) throw new Error(t('listmonitor_ui.keine_abonnierten_moderationslisten_gefu_2'));
            for (let index = 0; index < lists.length; index++) { status.textContent = t('listmonitor_ui.pruefe_abo_von', { value: index + 1, count: lists.length, name: lists[index].name }); await scan(lists[index]); }
            status.textContent = t('listmonitor_ui.abonnierte_moderationslisten_vollstaendi', { count: lists.length });
        });
    }
    function eventView(event) {
        const details = make('details', null, 'list-monitor-event');
        const date = new Date(event.to).toLocaleString(t.locale);
        details.append(make('summary', t('listmonitor_ui.eigene_kontakte', { date, added: event.added, removed: event.removed, contacts: event.contacts })));
        const list = make('ul');
        for (const change of event.changes.slice(0, 200)) {
            const item = make('li', `${change.type === 'added' ? t('listmonitor_ui.hinzugefuegt') : t('listmonitor_ui.entfernt')}: @${change.handle || change.did}${change.contactReasons.length ? ' ' + t('listmonitor_ui.eigener_kontakt', { join: change.contactReasons.join(', ') }) : ''}`,
                change.contactReasons.length ? 'list-monitor-contact' : '');
            list.append(item);
        }
        details.append(list);
        if (event.changes.length > 200) details.append(make('p', t('listmonitor_ui.weitere_aenderungen_stehen_im_json', { value: event.changes.length - 200 })));
        return details;
    }
    let renderToken = 0;
    async function renderHistory() {
        const token = ++renderToken;
        if (!state.session) { history.replaceChildren(); return; }
        try {
            const store = await loadStore();
            if (token !== renderToken) return; // eine neuere Darstellung läuft schon
            history.replaceChildren();
            const entries = Object.values(store.lists).sort((a, b) => b.snapshot.capturedAt.localeCompare(a.snapshot.capturedAt));
            if (!entries.length) return history.append(make('p', t('listmonitor_ui.noch_keine_lokale_vergleichsbasis_vorhan')));
            for (const entry of entries) {
                const section = make('section', null, 'list-monitor-list');
                section.append(make('h3', entry.snapshot.listName));
                section.append(make('p', t('listmonitor_ui.letzter_vollstaendiger_scan_mitglieder', { typeLabel: typeLabel(entry.snapshot.subscriptionKinds), localeString: new Date(entry.snapshot.capturedAt).toLocaleString(t.locale), count: entry.snapshot.members.length })));
                if (!entry.history.length) section.append(make('p', t('listmonitor_ui.vergleichsbasis_vorhanden_bisher_keine_a')));
                else entry.history.forEach(event => section.append(eventView(event)));
                history.append(section);
            }
        } catch (error) { if (token === renderToken) history.replaceChildren(make('p', t('listmonitor_ui.lokaler_verlauf_kann_nicht_gelesen', { error: error.message }), 'list-monitor-error')); }
    }
    async function exportHistory() {
        try {
            const data = JSON.stringify(await loadStore(), null, 2), url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
            const link = make('a'); link.href = url; link.download = `cthulhu-listenverlauf-${state.session.did}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
            status.textContent = t('listmonitor_ui.lokaler_listenverlauf_exportiert');
        } catch (error) { status.textContent = t('listmonitor_ui.export_fehlgeschlagen', { error: error.message }); }
    }
    async function clearHistory() {
        try {
            if (!state.session) throw new Error(t('listmonitor_ui.bitte_zuerst_anmelden'));
            // Gleiche Sperre wie scan(): ein laufender Scan schriebe sonst den alten Verlauf zurück
            await withLock(accountScope(), () => kv.remove(storageKey()));
            renderHistory(); status.textContent = t('listmonitor_ui.lokaler_listenverlauf_und_vergleichsbase');
        }
        catch (error) { status.textContent = t('listmonitor_ui.lokaler_verlauf_konnte_nicht_geloescht', { error: error.message }); }
    }
    function sync() {
        const next = accountScope();
        if (next !== currentScope) { currentScope = next; status.textContent = next ? t('listmonitor_ui.bereit_fuer_eine_lokale_abo') : t('listmonitor_ui.bitte_zuerst_anmelden'); }
        refreshSelector();
    }
    window.addEventListener('cthulhu:lists-loaded', sync);
    onKvChange(key => { if (key === storageKey()) renderHistory(); }); // Änderungen aus anderen Tabs
    setInterval(() => { if (accountScope() !== currentScope) sync(); }, 500);
    sync();
    return { refresh: sync, scanSelected, scanAllSubscriptions };
})();
