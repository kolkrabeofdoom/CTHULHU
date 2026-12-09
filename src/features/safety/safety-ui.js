import { cthulhuTestLab } from '../test-lab/test-lab.js';
import { renderBlockerCandidates, updateBlockerStats } from '../blocker/blocker.js';
import { renderBlocklist, updateStats } from '../blocklist/blocklist.js';
import { renderTargetFollowers, updateFollowerStats } from '../followers/followers.js';
import { ghostAuditUI } from '../ghosts/ghost-ui.js';
import { renderGhostFollowers } from '../ghosts/ghosts.js';
import { renderActionHistory } from '../history/history.js';
import { renderInteractionReplies } from '../interactions/interactions.js';
import { renderListMembers } from '../lists/lists.js';
import { renderOverlapFollowers } from '../overlap/overlap.js';
import { SafetyCore } from './safety-core.js';
import { timedMuteUI } from '../timed-mute/timed-mute-ui.js';
import { renderTimelineActors } from '../timeline/timeline.js';
import { sessionFetch, cancelRateLimitWait } from '../../shared/api.js';
import { formatClock } from '../../shared/rate-limit-core.js';
import { fetchMyFollowsAndFollowers } from '../../shared/contacts.js';
import { DOM } from '../../shared/dom.js';
import { state } from '../../shared/state.js';
import { readStoredWhitelist } from '../../shared/whitelist-store.js';
import { safetyPanel, safetyPanelSlots } from './safety-panel.js';

/* One preview, protection policy and recovery interface for all account batches. */
export const batchSafety = (() => {
    let runner, activeJob, busy = false, previewOpen = false, lastHistorySync = '';
    const el = (tag, text, className) => { const node = document.createElement(tag); if (text) node.textContent = text; if (className) node.className = className; return node; };
    const button = (text, handler) => { const node = el('button', text, 'btn btn-secondary'); node.type = 'button'; node.addEventListener('click', handler); return node; };
    const scope = () => state.session ? encodeURIComponent(state.session.serverUrl + '|' + state.session.did) : null;
    const key = kind => 'cthulhu_safety_v1_' + kind + '_' + scope();
    const simulated = () => state.isDryRun || state.session?.did === 'did:plc:testuser123';
    const notice = message => { status.textContent = message; };
    function read(kind, fallback) {
        const value = localStorage.getItem(key(kind));
        return value ? JSON.parse(value) : fallback;
    }
    function rules() {
        const result = SafetyCore.defaults(), saved = read('rules', {});
        for (const action of Object.keys(result)) for (const field of Object.keys(result[action])) {
            if (typeof saved[action]?.[field] === 'boolean') result[action][field] = saved[action][field];
        }
        return result;
    }
    function contacts() {
        const savedWhitelist = readStoredWhitelist(state.session.did);
        return { whitelist: savedWhitelist || state.whitelist,
            following: state.myFollows, followers: state.myFollowers };
    }
    function assertOwner(owner) { if (scope() !== owner) throw new Error('Konto gewechselt. Bitte im ursprünglichen Konto fortsetzen.'); }
    function transport(owner) {
        const session = { ...state.session };
        return async (method, data, write = false, { rateCost } = {}) => {
            assertOwner(owner);
            const response = await sessionFetch(session.serverUrl + '/xrpc/' + method + (write ? '' : '?' + new URLSearchParams(data)), {
                method: write ? 'POST' : 'GET', timeoutMs: 30000, rateCost, headers: { 'Content-Type': 'application/json' },
                ...(write ? { body: JSON.stringify(data) } : {})
            });
            if (!response.ok) throw new Error('Kontoabfrage/Aktion fehlgeschlagen (HTTP ' + response.status + '). Sitzung und Verbindung prüfen, dann fortsetzen.');
            const body = await response.text(); return body ? JSON.parse(body) : {};
        };
    }
    async function loadContacts(owner) {
        if (state.session?.did === 'did:plc:testuser123') {
            if (!state.myFollowsLoaded || !state.myFollowersLoaded) await fetchMyFollowsAndFollowers();
            return;
        }
        const request = transport(owner);
        // Complete pagination; a partial load must never be treated as complete protection data.
        for (const [method, field, target] of [['getFollows', 'follows', 'myFollows'], ['getFollowers', 'followers', 'myFollowers']]) {
            let cursor; const values = new Set(), seen = new Set();
            do {
                const data = await request('app.bsky.graph.' + method, { actor: state.session.did, limit: 100, ...(cursor ? { cursor } : {}) });
                (data[field] || []).forEach(profile => values.add(profile.did));
                cursor = data.cursor;
                if (cursor && seen.has(cursor)) throw new Error('Kontaktabgleich unvollständig. Bitte erneut versuchen.');
                seen.add(cursor);
            } while (cursor);
            assertOwner(owner); state[target] = values;
        }
    }
    const panel = safetyPanel;
    panel.append(el('h2', 'Schutzcenter & Massenaktionen'));
    const status = el('p', 'Vorschau, Schutzregeln und Wiederaufnahme – zentral für alle Konto-Massenaktionen.');
    status.setAttribute('role', 'status'); panel.append(status);
    const controls = el('div', null, 'safety-controls'); panel.append(controls);
    const details = el('details'); details.append(el('summary', 'Schutzregeln je Aktion'));
    const settings = el('div'); details.append(settings); panel.append(details);
    const jobView = el('div'); panel.append(jobView);
    panel.append(safetyPanelSlots.timedMute, safetyPanelSlots.testLab);
    DOM.workspaceSection.prepend(panel);
    function settingsView() {
        settings.replaceChildren();
        const config = rules();
        settings.append(el('p', 'Aktivierte Regeln schließen Konten aus. Die Whitelist wird im Bereich „Verlauf & Whitelist“ gepflegt. Für kombinierte Aktionen gelten auch die Regeln ihrer Teilschritte. Die Vorschau zeigt die geltenden Schutzgründe für deine Auswahl.'));
        const table = el('table', null, 'safety-table');
        const header = el('tr'); ['Aktion', 'Whitelist', 'Gegenseitig', 'Folge ich', 'Folgt mir'].forEach(t => { const th = el('th', t); th.scope = 'col'; header.append(th); }); table.append(header);
        for (const [action, label] of Object.entries(SafetyCore.labels)) {
            const row = el('tr'), th = el('th', label); th.scope = 'row'; row.append(th);
            for (const field of ['whitelist', 'mutual', 'following', 'follower']) {
                const cell = el('td'), input = el('input'); input.type = 'checkbox'; input.checked = config[action][field];
                input.setAttribute('aria-label', label + ': ' + ({ whitelist: 'Whitelist', mutual: 'gegenseitige Kontakte', following: 'gefolgte Konten', follower: 'Konten, die dir folgen' })[field] + ' schützen');
                input.addEventListener('change', () => {
                    try { const next = rules(); next[action][field] = input.checked; localStorage.setItem(key('rules'), JSON.stringify(next)); notice('Schutzregel gespeichert. Sie gilt auch vor dem nächsten Warteschlangeneintrag.'); }
                    catch (error) { input.checked = !input.checked; notice('Regel konnte nicht gespeichert werden: ' + error.message); }
                }); cell.append(input); row.append(cell);
            }
            table.append(row);
        }
        const scroll = el('div', null, 'safety-scroll'); scroll.append(table); settings.append(scroll);
    }
    function showJob(job) {
        jobView.replaceChildren(); controls.replaceChildren();
        if (!job) return;
        const done = job.items.filter(i => i.status === 'done').length, skipped = job.items.filter(i => i.status === 'skipped').length;
        const label = { running: 'Läuft', paused: 'Pausiert / wiederherstellbar', complete: 'Abgeschlossen', cancelled: 'Abgebrochen' }[job.status] || 'Unterbrochen';
        jobView.append(el('p', `${job.simulation ? 'Simulation · ' : ''}${SafetyCore.labels[job.action]} · ${label} · ${done}/${job.items.length} erledigt · ${skipped} geschützt übersprungen`));
        if (job.error) jobView.append(el('p', job.error, 'safety-error'));
        if (runner?.running) controls.append(button('Nach aktuellem Schritt pausieren', () => { runner.pause(); notice(cancelRateLimitWait() ? 'Warten auf das Ratenlimit abgebrochen. Die Aktion ist pausiert.' : 'Pause angefordert. Der laufende Schritt (ein Konto oder ein Bündel von bis zu 50 Konten) wird noch abgeschlossen.'); }));
        else if (!['complete', 'cancelled'].includes(job.status)) {
            controls.append(button('Abgleichen & fortsetzen', () => resume(job)));
            controls.append(button('Restliche Aktion abbrechen', () => withLock(async () => {
                const current = read('job', null);
                if (!current || current.id !== job.id) return notice('Die gespeicherte Aktion wurde in einem anderen Tab geändert. Bitte neu laden.');
                job = current;
                if (job.action === 'softblock' && job.items.some(i => i.phase !== 'initial' && !['done', 'skipped'].includes(i.status))) { notice('Ein temporärer Block könnte noch bestehen. Bitte zuerst fortsetzen, damit er geprüft und entfernt wird.'); return; }
                job.status = 'cancelled'; localStorage.setItem(key('job'), JSON.stringify(job)); timedMuteUI.syncJob(job); showJob(job);
            })));
        }
        const listDetails = el('details'); listDetails.append(el('summary', 'Einzelergebnisse anzeigen' + (job.items.length > 100 ? ' (erste 100)' : '')));
        const list = el('ul');
        const names = { pending: 'Ausstehend', running: 'In Bearbeitung', done: 'Erledigt', error: 'Fehler – erneut abgleichen', skipped: 'Geschützt übersprungen' };
        job.items.slice(0, 100).forEach(item => list.append(el('li', `${item.handle}: ${names[item.status] || item.status}${item.error ? ' – ' + item.error : ''}`)));
        listDetails.append(list); jobView.append(listDetails);
        jobView.append(button('Vollständiges Ergebnis herunterladen', () => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(job, null, 2)], { type: 'application/json' }));
            const link = el('a'); link.href = url; link.download = 'cthulhu-aktion-' + job.id + '.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        }));
    }
    function updateModules(job) {
        if (job.simulation && state.session?.did !== 'did:plc:testuser123') return;
        const statuses = { block: 'blocked', unblock: 'unblocked', convert: 'unblocked', follow: 'followed', unfollow: 'unfollowed', softblock: 'unfollowed', mute: 'muted' };
        for (const item of job.items.filter(i => i.status === 'done')) {
            for (const field of ['blockedUsers', 'targetFollowers', 'overlapFollowers', 'ghostFollowers', 'selectedPostReplies', 'selectedListMembers', 'timelineActors', 'blockerCandidates']) {
                for (const profile of state[field].filter(p => p.did === item.did)) { profile.status = statuses[job.action] || 'idle'; profile.selected = false; }
            }
            if (job.action === 'follow') state.myFollows.add(item.did);
            if (job.action === 'unfollow') { state.myFollows.delete(item.did); state.myFollowsRkeys.delete(item.did); }
            if (job.action === 'softblock') { state.myFollowers.delete(item.did); state.myFollows.delete(item.did); }
        }
        for (const render of [renderBlocklist, updateStats, renderTargetFollowers, updateFollowerStats, renderOverlapFollowers, renderGhostFollowers, renderInteractionReplies, renderListMembers, renderTimelineActors, renderBlockerCandidates, updateBlockerStats]) {
            try { render(); } catch (error) { console.error('Ansicht konnte nicht aktualisiert werden', error); }
        }
    }
    function syncHistory(job) {
        if (job.simulation) return;
        const syncKey = job.id + ':' + job.items.filter(i => i.status === 'done').length;
        if (syncKey === lastHistorySync) return;
        const types = ['block', 'unblock', 'follow', 'unfollow', 'mute', 'softblock'];
        for (const type of types) {
            const targets = job.items.filter(i => i.status === 'done' && i.changes?.includes(type)).map(i => ({ did: i.did, handle: i.handle }));
            if (!targets.length) continue;
            const id = 'safety_' + job.id + '_' + type;
            const existing = state.actionHistory.find(a => a.id === id);
            if (existing) existing.targets = targets;
            else state.actionHistory.unshift({ id, type, targets, description: SafetyCore.labels[type] + ' · ' + targets.length + ' Konten', timestamp: job.createdAt });
        }
        state.actionHistory = state.actionHistory.slice(0, 50);
        localStorage.setItem('cthulhu_action_history_' + state.session.did, JSON.stringify(state.actionHistory));
        renderActionHistory();
        lastHistorySync = syncKey;
    }
    async function withLock(callback) {
        try {
            if (!navigator.locks) throw new Error('Dieser Browser unterstützt keine sichere Sperre zwischen Tabs. Bitte einen aktuellen Browser auf localhost verwenden.');
            await navigator.locks.request('cthulhu_batch_' + scope(), { ifAvailable: true }, async lock => {
                if (!lock) return notice('Dieses Konto wird bereits in einem anderen Tab verarbeitet.');
                await callback();
            });
        } catch (error) { notice(error.message); }
    }
    async function resume(job) {
        return withLock(async () => {
            const latest = read('job', null);
            if (!latest || latest.id !== job.id) return notice('Die gespeicherte Aktion wurde geändert. Bitte neu laden.');
            if (['complete', 'cancelled'].includes(latest.status)) return showJob(latest);
            await resumeLocked(latest);
        });
    }
    async function resumeLocked(job) {
        if (busy || runner?.running || previewOpen) return;
        busy = true;
        const owner = scope();
        try {
            if (job.version !== 1 || job.owner !== state.session?.did || job.server !== state.session.serverUrl || !SafetyCore.labels[job.action]) throw new Error('Gespeicherte Aktion gehört nicht zu dieser Sitzung oder hat ein unbekanntes Format.');
            if (!!job.simulation !== !!simulated()) throw new Error('Bitte denselben Demo-/Simulationsmodus wie beim Start aktivieren.');
            notice('Gleiche Schutzkontakte und bereits ausgeführte Aktionen ab …');
            await loadContacts(owner); assertOwner(owner);
            runner = new SafetyCore.Runner({ request: transport(owner),
                save: data => { localStorage.setItem('cthulhu_safety_v1_job_' + owner, JSON.stringify(data)); },
                protect: (action, did) => { assertOwner(owner); return [...SafetyCore.reasons(action, did, rules(), contacts()), ...(action === 'softblock' && ghostAuditUI.isReviewed({ did }) ? ['Im Auditor manuell unauffällig'] : [])]; },
                beforeItem: (job, item) => cthulhuTestLab.beforeItem(job, item),
                onChange: data => { if (scope() === owner) { showJob(data); try { syncHistory(data); timedMuteUI.syncJob(data); } catch (error) { notice('Lokaler Verlauf oder Ablaufzeit konnte nicht gespeichert werden: ' + error.message); } } },
                onDone: data => { if (scope() === owner) { updateModules(data); notice(data.simulation ? 'Simulation abgeschlossen. Keine Kontoänderungen gesendet.' : 'Massenaktion abgeschlossen. Details stehen im Einzelergebnis.'); } }
            });
            activeJob = job;
            await runner.run(job);
            if (scope() === owner) updateModules(job);
        } catch (error) { notice(error.message); }
        finally { busy = false; }
    }
    async function preview(action, users) {
        if (!state.session) return notice('Bitte zuerst anmelden.');
        if (busy || runner?.running || previewOpen) return notice('Bitte die aktuelle Aktion oder Vorschau zuerst abschließen.');
        busy = true;
        const owner = scope();
        try {
            const old = read('job', null);
            if (old && !['complete', 'cancelled'].includes(old.status)) { activeJob = old; showJob(old); throw new Error('Eine unterbrochene Aktion liegt vor. Bitte zuerst fortsetzen oder abbrechen.'); }
            notice('Lade die Schutzkontakte für die Vorschau …');
            await loadContacts(owner); assertOwner(owner);
            const candidates = [...new Map(users.filter(u => typeof u.did === 'string' && u.did.startsWith('did:')).map(u => [u.did, u])).values()];
            if (!candidates.length) throw new Error('Bitte mindestens ein Konto auswählen.');
            const config = rules(), contactData = contacts();
            const dialog = el('dialog', null, 'safety-dialog'); dialog.setAttribute('aria-labelledby', 'safety-preview-title');
            const title = el('h2', 'Aktionsvorschau: ' + SafetyCore.labels[action]); title.id = 'safety-preview-title'; dialog.append(title);
            dialog.append(el('p', simulated() ? 'Simulation: Es werden keine Kontoänderungen gesendet.' : 'Nach „Ausführen“ werden die ausgewählten Konten auf Bluesky geändert.'));
            if (action === 'softblock') dialog.append(el('p', 'Soft-Block löst Folgebeziehungen. Entfernte Abonnements anderer Konten lassen sich nicht wiederherstellen.'));
            if (action === 'convert') dialog.append(el('p', 'Die Konten werden zuerst stummgeschaltet und anschließend entblockt.'));
            let duration, customExpiry;
            if (action === 'mute' || action === 'convert') {
                const durationLabel = el('label', 'Dauer der Stummschaltung'), durationWrap = el('div', null, 'safety-duration');
                duration = el('select'); duration.setAttribute('aria-label', 'Dauer der Stummschaltung');
                for (const [value, label] of [['permanent', 'Unbegrenzt'], ['day', '1 Tag'], ['week', '1 Woche'], ['custom', 'Bis zu einem Datum']]) {
                    const option = el('option', label); option.value = value; duration.append(option);
                }
                customExpiry = el('input'); customExpiry.type = 'datetime-local'; customExpiry.hidden = true; customExpiry.setAttribute('aria-label', 'Stummschaltung aufheben am');
                duration.addEventListener('change', () => { customExpiry.hidden = duration.value !== 'custom'; if (!customExpiry.hidden && !customExpiry.value) customExpiry.value = new Date(Date.now() + 86400000).toISOString().slice(0, 16); });
                durationLabel.append(duration); durationWrap.append(durationLabel, customExpiry);
                dialog.append(durationWrap, el('p', 'Bei einer begrenzten Dauer wird die Aufhebung lokal vorgemerkt. Sie erfolgt zum Termin bei geöffneter App oder nach der nächsten Anmeldung. Bereits vorher bestehende Mutes erhalten keinen neuen Ablaufzeitpunkt.'));
            }
            const count = el('p'); count.setAttribute('role', 'status'); dialog.append(count);
            const search = el('input'); search.type = 'search'; search.placeholder = 'Konten filtern'; search.setAttribute('aria-label', 'Vorschau nach Konto filtern'); dialog.append(search);
            const rows = el('div', null, 'safety-preview-rows'), choices = [];
            for (const user of candidates) {
                const why = [...SafetyCore.reasons(action, user.did, config, contactData), ...(action === 'softblock' && ghostAuditUI.isReviewed(user) ? ['Im Auditor manuell unauffällig'] : [])];
                const row = el('label', null, 'safety-preview-row'), check = el('input'); check.type = 'checkbox'; check.checked = !why.length; check.disabled = !!why.length;
                row.append(check, el('span', `${user.handle || user.did} · ${why.length ? 'Geschützt: ' + why.join(', ') : 'Ausführbar'}`)); rows.append(row);
                choices.push({ user, check, row, protected: !!why.length });
            }
            dialog.append(rows);
            const submit = async startNow => {
                let job;
                try {
                    assertOwner(owner);
                    const selected = choices.filter(c => c.check.checked && !c.protected).map(c => c.user);
                    if (!selected.length) return;
                    job = SafetyCore.createJob(state.session.did, state.session.serverUrl, action, selected, !!simulated());
                    if (duration && duration.value !== 'permanent') {
                        const expires = duration.value === 'day' ? Date.now() + 86400000 : duration.value === 'week' ? Date.now() + 7 * 86400000 : Date.parse(customExpiry.value);
                        if (!Number.isFinite(expires) || expires <= Date.now()) throw new Error('Bitte einen zukünftigen Ablaufzeitpunkt wählen.');
                        job.expiresAt = new Date(expires).toISOString();
                        if (!state.isDryRun || state.session.did === 'did:plc:testuser123') timedMuteUI.prepare(job);
                    }
                    await withLock(async () => {
                        assertOwner(owner);
                        const latest = read('job', null);
                        if (latest && !['complete', 'cancelled'].includes(latest.status)) throw new Error('Eine andere Aktion wurde inzwischen gestartet. Bitte zuerst diese fortsetzen.');
                        localStorage.setItem(key('job'), JSON.stringify(job)); activeJob = job;
                        previewOpen = false; dialog.close();
                        if (startNow) await resumeLocked(job);
                        else { showJob(job); notice('Auswahl gespeichert. Du kannst sie nach dem Neuladen oder beim nächsten Besuch fortsetzen.'); }
                    });
                } catch (error) { if (job?.expiresAt) timedMuteUI.discardPending(job.id); notice(error.message); }
            };
            const execute = button('Ausführen', () => submit(true));
            const saveLater = button('Speichern & später starten', () => submit(false));
            function recount() { const chosen = choices.filter(c => c.check.checked && !c.protected).length; const protectedCount = choices.filter(c => c.protected).length;
                count.textContent = `${candidates.length} Konten · ${chosen} ausgewählt · ${protectedCount} geschützt · ${candidates.length - chosen - protectedCount} manuell ausgeschlossen`; execute.disabled = !chosen; saveLater.disabled = !chosen; }
            choices.forEach(c => c.check.addEventListener('change', recount)); recount();
            search.addEventListener('input', () => choices.forEach(c => { c.row.hidden = !(c.user.handle + ' ' + c.user.did).toLowerCase().includes(search.value.toLowerCase()); }));
            dialog.append(el('p', 'Der Suchfilter verändert die Auswahl nicht. Schutzregeln werden vor jedem Eintrag erneut geprüft.'));
            const actions = el('div', null, 'safety-controls'); actions.append(button('Abbrechen', () => dialog.close()), saveLater, execute); dialog.append(actions);
            const focused = document.activeElement;
            dialog.addEventListener('close', () => { previewOpen = false; dialog.remove(); focused?.focus(); });
            document.body.append(dialog); previewOpen = true; dialog.showModal(); notice('Vorschau bereit.');
        } catch (error) { notice(error.message); }
        finally { busy = false; }
    }
    let lastScope = null;
    function syncScope() {
        const current = scope();
        if (current === lastScope) return;
        const previous = lastScope;
        lastScope = current; activeJob = null;
        if (previous) {
            runner?.pause();
            if (runner?.running) cancelRateLimitWait();
            document.querySelector('.safety-dialog')?.close();
        }
        if (!current) return;
        try { settingsView(); activeJob = read('job', null); showJob(activeJob); if (activeJob && !['complete', 'cancelled'].includes(activeJob.status)) notice('Unterbrochene Aktion gefunden. „Abgleichen & fortsetzen“ prüft zuerst den aktuellen Kontostand.'); }
        catch (error) { notice('Lokale Schutzdaten konnten nicht gelesen werden: ' + error.message); }
    }
    syncScope();
    window.addEventListener('cthulhu:ratelimit', event => {
        if (!runner?.running) return;
        const info = event.detail;
        notice(info ? `Ratenlimit des Servers erreicht. Die Aktion wartet und läuft um ${formatClock(info.until)} automatisch weiter. „Pausieren“ bricht das Warten ab.` : 'Ratenlimit freigegeben. Die Aktion läuft weiter.');
    });
    setInterval(syncScope, 500);
    window.addEventListener('beforeunload', event => { if (runner?.running) { event.preventDefault(); event.returnValue = ''; } });
    return { preview };
})();
