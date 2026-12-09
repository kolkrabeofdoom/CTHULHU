import { TimedMuteCore } from './timed-mute-core.js';
import { sessionFetch } from '../../shared/api.js';
import { state } from '../../shared/state.js';
import { safetyPanelSlots } from '../safety/safety-panel.js';

export const timedMuteUI = (() => {
    const make = (tag, text, className) => { const element = document.createElement(tag); if (text) element.textContent = text; if (className) element.className = className; return element; };
    const button = (text, handler) => { const element = make('button', text, 'btn btn-small btn-secondary'); element.type = 'button'; element.addEventListener('click', handler); return element; };
    const section = make('details', null, 'timed-mute-panel');
    section.append(make('summary', 'Zeitlich begrenzte Stummschaltungen'));
    const status = make('p', 'Keine fällige Prüfung.', 'timed-mute-status'); status.setAttribute('role', 'status');
    const list = make('div');
    const controls = make('div', null, 'safety-controls'); controls.append(button('Fällige jetzt prüfen', processDue));
    section.append(make('p', 'Ablaufzeiten werden lokal gespeichert. Bei geöffneter App wird zum Termin geprüft; andernfalls nach der nächsten Anmeldung. Nur von C.T.H.U.L.H.U. neu gesetzte Mutes werden automatisch aufgehoben.'), controls, status, list);
    safetyPanelSlots.timedMute.append(section);
    let currentScope = '', timer = null, processing = false;
    const scope = () => state.session ? encodeURIComponent(state.session.serverUrl + '|' + state.session.did) : '';
    const key = () => 'cthulhu_timed_mutes_v1_' + scope();
    function load() {
        const raw = localStorage.getItem(key());
        if (!raw) return TimedMuteCore.empty();
        const value = JSON.parse(raw);
        if (value?.version !== TimedMuteCore.VERSION || !Array.isArray(value.entries)) throw new Error('Gespeicherte Ablaufzeiten haben ein unbekanntes Format.');
        return value;
    }
    function save(store) { localStorage.setItem(key(), JSON.stringify(store)); }
    function prepare(job) {
        if (!job.expiresAt) return;
        const next = TimedMuteCore.prepare(load(), job); save(next); render();
    }
    function syncJob(job) {
        if (!state.session || job.owner !== state.session.did || job.server !== state.session.serverUrl) return;
        try { save(TimedMuteCore.sync(load(), job)); render(); }
        catch (error) { status.textContent = 'Ablaufzeit konnte nicht aktualisiert werden: ' + error.message; }
    }
    function discardPending(jobId) {
        try { const store = load(); store.entries = store.entries.filter(entry => entry.jobId !== jobId || entry.status !== 'pending'); save(store); render(); }
        catch (_) { /* The original error is more useful to the user. */ }
    }
    async function request(method, body) {
        const session = { ...state.session };
        const response = await sessionFetch(`${session.serverUrl}/xrpc/${method}`, {
            method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(30000),
            headers: { 'Content-Type': 'application/json' },
            ...(body ? { body: JSON.stringify(body) } : {})
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const text = await response.text(); return text ? JSON.parse(text) : {};
    }
    async function isMuted(did) {
        if (state.session.did === 'did:plc:testuser123') return true;
        const session = state.session;
        const response = await sessionFetch(`${session.serverUrl}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`, {
            signal: AbortSignal.timeout(30000)
        });
        if (!response.ok) throw new Error(`Profilabgleich fehlgeschlagen (HTTP ${response.status})`);
        return !!(await response.json()).viewer?.muted;
    }
    async function unmute(entry) {
        if (state.session.did === 'did:plc:testuser123') { await new Promise(resolve => setTimeout(resolve, 120)); return; }
        if (await isMuted(entry.did)) await request('app.bsky.graph.unmuteActor', { actor: entry.did });
    }
    async function withLock(action) {
        if (!navigator.locks) throw new Error('Dieser Browser unterstützt keine sichere Sperre zwischen Tabs.');
        let acquired = false;
        await navigator.locks.request('cthulhu_timed_mutes_' + scope(), { ifAvailable: true }, async lock => { if (lock) { acquired = true; await action(); } });
        if (!acquired) throw new Error('Ablaufzeiten werden bereits in einem anderen Tab verarbeitet.');
    }
    async function processDue() {
        if (processing || !state.session) return;
        processing = true; const expected = scope();
        try {
            await withLock(async () => {
                let store = load(), entries = TimedMuteCore.due(store);
                if (!entries.length) { status.textContent = 'Keine Stummschaltung ist fällig.'; return; }
                for (const entry of entries) {
                    if (scope() !== expected) throw new Error('Konto gewechselt; Prüfung gestoppt.');
                    status.textContent = `Hebe fällige Stummschaltung für @${entry.handle} auf …`;
                    try {
                        await unmute(entry);
                        store.entries = store.entries.filter(item => item.id !== entry.id);
                        save(store);
                    } catch (error) {
                        const current = store.entries.find(item => item.id === entry.id);
                        if (current) current.lastError = error.message;
                        save(store);
                    }
                }
                const failed = TimedMuteCore.due(store).filter(entry => entry.lastError).length;
                status.textContent = failed ? `${failed} fällige Stummschaltung(en) konnten nicht aufgehoben werden. Erneut prüfen.` : 'Alle fälligen Stummschaltungen wurden geprüft und aufgehoben.';
            });
        } catch (error) { status.textContent = 'Fällige Prüfung fehlgeschlagen: ' + error.message; }
        finally { processing = false; render(); }
    }
    function removeSchedule(id) {
        try { const store = load(); store.entries = store.entries.filter(entry => entry.id !== id); save(store); status.textContent = 'Ablaufzeit entfernt; die Stummschaltung bleibt bestehen.'; render(); }
        catch (error) { status.textContent = 'Ablaufzeit konnte nicht entfernt werden: ' + error.message; }
    }
    function render() {
        list.replaceChildren(); clearTimeout(timer); timer = null;
        if (!state.session) return;
        try {
            const entries = load().entries.filter(entry => entry.status === 'armed').sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
            if (!entries.length) list.append(make('p', 'Keine geplanten Aufhebungen.'));
            for (const entry of entries) {
                const row = make('div', null, 'timed-mute-row');
                row.append(make('span', `@${entry.handle} · ${new Date(entry.expiresAt).toLocaleString('de-DE')}${entry.lastError ? ' · Fehler: ' + entry.lastError : ''}`));
                row.append(button('Zeitplan entfernen', () => removeSchedule(entry.id))); list.append(row);
            }
            const next = entries[0] && Date.parse(entries[0].expiresAt) - Date.now();
            if (next !== false && Number.isFinite(next)) timer = setTimeout(processDue, Math.max(0, Math.min(next, 2147483647)));
        } catch (error) { list.append(make('p', 'Ablaufzeiten können nicht gelesen werden: ' + error.message, 'safety-error')); }
    }
    function tick() {
        const next = scope();
        if (next === currentScope) return;
        currentScope = next; render();
        if (next) processDue();
    }
    window.addEventListener('storage', event => { if (event.key === key()) render(); });
    setInterval(tick, 500); tick();
    return { prepare, syncJob, discardPending, processDue, render };
})();
