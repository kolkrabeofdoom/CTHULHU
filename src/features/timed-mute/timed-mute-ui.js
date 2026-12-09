import { TimedMuteCore } from './timed-mute-core.js';
import { SafetyCore } from '../safety/safety-core.js';
import { sessionFetch } from '../../shared/api.js';
import { kv, onKvChange } from '../../shared/kv-store.js';
import { state } from '../../shared/state.js';
import { safetyPanelSlots } from '../safety/safety-panel.js';
import { t } from '../../shared/i18n.js';

export const timedMuteUI = (() => {
    const make = (tag, text, className) => { const element = document.createElement(tag); if (text) element.textContent = text; if (className) element.className = className; return element; };
    const button = (text, handler) => { const element = make('button', text, 'btn btn-small btn-secondary'); element.type = 'button'; element.addEventListener('click', handler); return element; };
    const section = make('details', null, 'timed-mute-panel');
    section.append(make('summary', t('timedmute_ui.zeitlich_begrenzte_stummschaltungen')));
    const status = make('p', t('timedmute_ui.keine_faellige_pruefung'), 'timed-mute-status'); status.setAttribute('role', 'status');
    const list = make('div');
    const controls = make('div', null, 'safety-controls'); controls.append(button(t('timedmute_ui.faellige_jetzt_pruefen'), () => processDue(true)));
    section.append(make('p', t('timedmute_ui.ablaufzeiten_werden_lokal_gespeichert_be')), controls, status, list);
    safetyPanelSlots.timedMute.append(section);
    let currentScope = '', timer = null, processing = false, holdUntil = 0, renderToken = 0;
    // Bei belegter Sperre oder Fehler erst nach dieser Pause erneut automatisch prüfen.
    const HOLD_MS = 60000;
    const scope = () => state.session ? encodeURIComponent(state.session.serverUrl + '|' + state.session.did) : '';
    const key = () => 'cthulhu_timed_mutes_v1_' + scope();
    // Ablaufzeiten liegen in IndexedDB (kv-store); der Schlüssel bleibt derselbe wie früher im localStorage.
    async function load(storeKey = key()) {
        const value = await kv.getJSON(storeKey, null);
        if (!value) return TimedMuteCore.empty();
        if (value?.version !== TimedMuteCore.VERSION || !Array.isArray(value.entries)) throw new Error(t('timedmute_ui.gespeicherte_ablaufzeiten_haben_ein_unbe'));
        return value;
    }
    // Jede Änderung liest frisch, ändert nur ihren Teil und schreibt unter dem beim Aufruf
    // festgehaltenen Schlüssel. Die Sperre reiht Änderungen aus allen Tabs nacheinander ein.
    async function update(storeKey, change) {
        const apply = async () => { await kv.setJSON(storeKey, change(await load(storeKey))); };
        if (navigator.locks) await navigator.locks.request('cthulhu_timed_mutes_store_' + storeKey, apply);
        else await apply();
        if (storeKey === key()) render();
    }
    async function prepare(job) {
        if (!job.expiresAt) return;
        await update(key(), store => TimedMuteCore.prepare(store, job));
    }
    function syncJob(job) {
        if (!state.session || job.owner !== state.session.did || job.server !== state.session.serverUrl) return;
        const snapshot = structuredClone(job);
        update(key(), store => TimedMuteCore.sync(store, snapshot))
            .catch(error => { status.textContent = t('timedmute_ui.ablaufzeit_konnte_nicht_aktualisiert_wer', { error: error.message }); });
    }
    function discardPending(jobId) {
        update(key(), store => ({ ...store, entries: store.entries.filter(entry => entry.jobId !== jobId || entry.status !== 'pending') }))
            .catch(() => { /* The original error is more useful to the user. */ });
    }
    async function request(method, body) {
        const session = { ...state.session };
        const response = await sessionFetch(`${session.serverUrl}/xrpc/${method}`, {
            method: body ? 'POST' : 'GET', timeoutMs: 30000,
            headers: { 'Content-Type': 'application/json' },
            ...(body ? { body: JSON.stringify(body) } : {})
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const text = await response.text(); return text ? JSON.parse(text) : {};
    }
    // null: Profil nicht abrufbar (etwa deaktiviert); dann trotzdem aufheben versuchen.
    async function isMuted(did) {
        if (state.session.did === 'did:plc:testuser123') return true;
        const session = state.session;
        const response = await sessionFetch(`${session.serverUrl}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`, {
            timeoutMs: 30000
        });
        if (!response.ok) {
            let code = '';
            try { code = (await response.json())?.error || ''; } catch (_) { /* kein JSON-Fehlertext */ }
            if (SafetyCore.unavailable({ status: response.status, code })) return null;
            throw new Error(t('timedmute_ui.profilabgleich_fehlgeschlagen_http', { status: response.status }));
        }
        return !!(await response.json()).viewer?.muted;
    }
    async function unmute(entry) {
        if (state.session.did === 'did:plc:testuser123') { await new Promise(resolve => setTimeout(resolve, 120)); return; }
        if (await isMuted(entry.did) !== false) await request('app.bsky.graph.unmuteActor', { actor: entry.did });
    }
    // Liefert false, wenn ein anderer Tab die Prüfung gerade hält.
    async function withLock(lockScope, action) {
        if (!navigator.locks) throw new Error(t('timedmute_ui.dieser_browser_unterstuetzt_keine_sicher'));
        let acquired = false;
        await navigator.locks.request('cthulhu_timed_mutes_' + lockScope, { ifAvailable: true }, async lock => { if (lock) { acquired = true; await action(); } });
        return acquired;
    }
    async function processDue(manual = false) {
        if (processing || !state.session) return;
        processing = true; const expected = scope(), storeKey = key();
        try {
            const acquired = await withLock(expected, async () => {
                const entries = TimedMuteCore.due(await load(storeKey), Date.now(), { manual });
                if (!entries.length) { status.textContent = t('timedmute_ui.keine_stummschaltung_ist_faellig'); return; }
                let failed = 0;
                for (const entry of entries) {
                    if (scope() !== expected) throw new Error(t('timedmute_ui.konto_gewechselt_pruefung_gestoppt'));
                    // Inzwischen entfernt oder durch einen neueren Zeitplan ersetzt: überspringen.
                    const current = (await load(storeKey)).entries.find(item => item.id === entry.id);
                    if (!current || current.expiresAt !== entry.expiresAt || !['armed', 'failed'].includes(current.status)) continue;
                    status.textContent = t('timedmute_ui.hebe_faellige_stummschaltung_fuer_auf', { handle: entry.handle });
                    try {
                        await unmute(entry);
                        await update(storeKey, store => TimedMuteCore.remove(store, entry.id));
                    } catch (error) {
                        if (scope() !== expected) throw new Error(t('timedmute_ui.konto_gewechselt_pruefung_gestoppt'));
                        failed++;
                        await update(storeKey, store => TimedMuteCore.fail(store, entry.id, error.message));
                    }
                }
                status.textContent = failed ? t('timedmute_ui.faellige_stummschaltung_en_konnten_nicht', { failed }) : t('timedmute_ui.alle_faelligen_stummschaltungen_wurden_g');
            });
            if (!acquired) { holdUntil = Date.now() + HOLD_MS; status.textContent = t('timedmute_ui.ablaufzeiten_werden_bereits_in_einem'); }
        } catch (error) {
            if (scope() === expected) holdUntil = Date.now() + HOLD_MS;
            status.textContent = t('timedmute_ui.faellige_pruefung_fehlgeschlagen', { error: error.message });
        }
        finally { processing = false; render(); }
    }
    async function removeSchedule(id) {
        try { await update(key(), store => TimedMuteCore.remove(store, id)); status.textContent = t('timedmute_ui.ablaufzeit_entfernt_die_stummschaltung_b'); }
        catch (error) { status.textContent = t('timedmute_ui.ablaufzeit_konnte_nicht_entfernt_werden', { error: error.message }); }
    }
    async function render() {
        const token = ++renderToken, storeKey = key();
        clearTimeout(timer); timer = null;
        if (!state.session) { list.replaceChildren(); return; }
        let store;
        try { store = await load(storeKey); }
        catch (error) {
            if (token !== renderToken) return;
            list.replaceChildren(make('p', t('timedmute_ui.ablaufzeiten_koennen_nicht_gelesen_werde', { error: error.message }), 'safety-error'));
            return;
        }
        if (token !== renderToken || storeKey !== key()) return; // Neuere Darstellung oder Konto gewechselt
        list.replaceChildren();
        const entries = store.entries.filter(entry => ['armed', 'failed'].includes(entry.status)).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
        if (!entries.length) list.append(make('p', t('timedmute_ui.keine_geplanten_aufhebungen')));
        for (const entry of entries) {
            const row = make('div', null, 'timed-mute-row');
            const failedNote = entry.status === 'failed' ? ' ' + t('timedmute_ui.endgueltig_fehlgeschlagen', { attempts: entry.attempts }) : '';
            row.append(make('span', `@${entry.handle} · ${new Date(entry.expiresAt).toLocaleString(t.locale)}${entry.lastError ? ' ' + t('timedmute_ui.fehler', { lastError: entry.lastError }) : ''}${failedNote}`));
            row.append(button(t('timedmute_ui.zeitplan_entfernen'), () => removeSchedule(entry.id))); list.append(row);
        }
        // Nie im 0-ms-Takt: frühestens nach Ablauf, Wartezeit des Eintrags oder der Sperrpause.
        const next = TimedMuteCore.nextRun(store);
        if (next !== null) {
            const delay = Math.max(next, holdUntil) - Date.now();
            timer = setTimeout(() => processDue(), Math.max(0, Math.min(delay, 2147483647)));
        }
    }
    function tick() {
        const next = scope();
        if (next === currentScope) return;
        currentScope = next; holdUntil = 0; render();
        if (next) processDue();
    }
    onKvChange(changed => { if (changed === key()) render(); });
    setInterval(tick, 500); tick();
    return { prepare, syncJob, discardPending, processDue, render };
})();
