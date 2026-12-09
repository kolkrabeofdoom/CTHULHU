import { cthulhuTestLab } from '../test-lab/test-lab.js';
import { renderBlockerCandidates, updateBlockerStats } from '../blocker/blocker-view.js';
import { renderBlocklist, updateStats } from '../blocklist/blocklist-view.js';
import { renderTargetFollowers, updateFollowerStats } from '../followers/follower-view.js';
import { ghostAuditUI } from '../ghosts/ghost-ui.js';
import { renderGhostFollowers } from '../ghosts/ghosts.js';
import { renderActionHistory, saveActionHistory } from '../history/history.js';
import { renderInteractionReplies } from '../interactions/interactions.js';
import { renderListMembers } from '../lists/list-view.js';
import { renderOverlapFollowers } from '../overlap/overlap.js';
import { SafetyCore } from './safety-core.js';
import { timedMuteUI } from '../timed-mute/timed-mute-ui.js';
import { renderTimelineActors } from '../timeline/timeline.js';
import { sessionFetch, cancelRateLimitWait } from '../../shared/api.js';
import { collectPages } from '../../shared/paginate-core.js';
import { formatClock } from '../../shared/rate-limit-core.js';
import { fetchMyFollowsAndFollowers } from '../../shared/contacts.js';
import { DOM } from '../../shared/dom.js';
import { kv } from '../../shared/kv-store.js';
import { accountLists } from '../../shared/store.js';
import { state } from '../../shared/state.js';
import { readStoredWhitelist } from '../../shared/whitelist-store.js';
import { safetyPanel, safetyPanelSlots } from './safety-panel.js';
import { t } from '../../shared/i18n.js';

/* One preview, protection policy and recovery interface for all account batches. */
export const batchSafety = (() => {
    let runner, activeJob, busy = false, previewOpen = false, lastHistorySync = '', lastScope = null;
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
    // Aufträge liegen in IndexedDB (kv-store), weil sie mit der Kontogröße wachsen.
    const readJob = () => kv.getJSON(key('job'), null);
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
    function assertOwner(owner) { if (scope() !== owner) throw new Error(t('safety_ui.konto_gewechselt_bitte_im_urspruengliche')); }
    function transport(owner) {
        const session = { ...state.session };
        return async (method, data, write = false, { rateCost } = {}) => {
            assertOwner(owner);
            const response = await sessionFetch(session.serverUrl + '/xrpc/' + method + (write ? '' : '?' + new URLSearchParams(data)), {
                method: write ? 'POST' : 'GET', timeoutMs: 30000, rateCost, headers: { 'Content-Type': 'application/json' },
                ...(write ? { body: JSON.stringify(data) } : {})
            });
            if (!response.ok) {
                // Status und XRPC-Fehlercode mitgeben, damit der Ablauf endgültige Antworten erkennt.
                let data = {};
                try { data = JSON.parse(await response.text()); } catch (_) { /* kein JSON-Fehlertext */ }
                throw Object.assign(new Error(t('safety_ui.kontoabfrage_aktion_fehlgeschlagen_http_', { status: response.status })),
                    { status: response.status, code: typeof data?.error === 'string' ? data.error : '' });
            }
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
            const { items } = await collectPages(
                cursor => request('app.bsky.graph.' + method, { actor: state.session.did, limit: 100, ...(cursor ? { cursor } : {}) }),
                field,
                { repeatedCursorError: () => new Error(t('safety_ui.kontaktabgleich_unvollstaendig_bitte_ern')) });
            assertOwner(owner); state[target] = new Set(items.map(profile => profile.did));
        }
    }
    const panel = safetyPanel;
    panel.append(el('h2', t('safety_ui.schutzcenter_massenaktionen')));
    const status = el('p', t('safety_ui.vorschau_schutzregeln_und_wiederaufnahme'));
    status.setAttribute('role', 'status'); panel.append(status);
    const controls = el('div', null, 'safety-controls'); panel.append(controls);
    const details = el('details'); details.append(el('summary', t('safety_ui.schutzregeln_je_aktion')));
    const settings = el('div'); details.append(settings); panel.append(details);
    const jobView = el('div'); panel.append(jobView);
    panel.append(safetyPanelSlots.timedMute, safetyPanelSlots.testLab);
    DOM.workspaceSection.prepend(panel);
    function settingsView() {
        settings.replaceChildren();
        const config = rules();
        settings.append(el('p', t('safety_ui.aktivierte_regeln_schliessen_konten_aus')));
        const table = el('table', null, 'safety-table');
        const header = el('tr'); [t('safety_ui.aktion'), t('safety_ui.whitelist'), t('safety_ui.gegenseitig'), t('safety_ui.folge_ich'), t('safety_ui.folgt_mir')].forEach(t => { const th = el('th', t); th.scope = 'col'; header.append(th); }); table.append(header);
        for (const [action, label] of Object.entries(SafetyCore.labels)) {
            const row = el('tr'), th = el('th', label); th.scope = 'row'; row.append(th);
            for (const field of ['whitelist', 'mutual', 'following', 'follower']) {
                const cell = el('td'), input = el('input'); input.type = 'checkbox'; input.checked = config[action][field];
                input.setAttribute('aria-label', t('safety_ui.schuetzen', { label, group: ({ whitelist: t('safety_ui.protect_whitelist'), mutual: t('safety_ui.protect_mutual'), following: t('safety_ui.protect_following'), follower: t('safety_ui.protect_follower') })[field] }));
                input.addEventListener('change', () => {
                    try { const next = rules(); next[action][field] = input.checked; localStorage.setItem(key('rules'), JSON.stringify(next)); notice(t('safety_ui.schutzregel_gespeichert_sie_gilt_auch')); }
                    catch (error) { input.checked = !input.checked; notice(t('safety_ui.regel_konnte_nicht_gespeichert_werden', { error: error.message })); }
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
        const label = { running: t('safety_ui.laeuft'), paused: t('safety_ui.pausiert_wiederherstellbar'), complete: t('safety_ui.abgeschlossen'), cancelled: t('safety_ui.abgebrochen') }[job.status] || t('safety_ui.unterbrochen');
        jobView.append(el('p', t('safety_ui.erledigt_geschuetzt_uebersprungen', { simulation: job.simulation ? t('safety_ui.simulation_prefix') + ' · ' : '', action: SafetyCore.labels[job.action], status: label, done, count: job.items.length, skipped })));
        if (job.error) jobView.append(el('p', job.error, 'safety-error'));
        if (runner?.running) controls.append(button(t('safety_ui.nach_aktuellem_schritt_pausieren'), () => { runner.pause(); notice(cancelRateLimitWait() ? t('safety_ui.warten_auf_das_ratenlimit_abgebrochen') : t('safety_ui.pause_angefordert_der_laufende_schritt')); }));
        else if (!['complete', 'cancelled'].includes(job.status)) {
            controls.append(button(t('safety_ui.abgleichen_fortsetzen'), () => resume(job)));
            controls.append(button(t('safety_ui.restliche_aktion_abbrechen'), () => withLock(async () => {
                const current = await readJob();
                if (!current || current.id !== job.id) return notice(t('safety_ui.die_gespeicherte_aktion_wurde_in'));
                job = current;
                if (job.action === 'softblock' && job.items.some(i => i.phase !== 'initial' && !['done', 'skipped'].includes(i.status))) { notice(t('safety_ui.ein_temporaerer_block_koennte_noch')); return; }
                job.status = 'cancelled'; await kv.setJSON(key('job'), job); timedMuteUI.syncJob(job); showJob(job);
            })));
        }
        const listDetails = el('details'); listDetails.append(el('summary', t('safety_ui.einzelergebnisse_anzeigen', { value: job.items.length > 100 ? ' (erste 100)' : '' })));
        const list = el('ul');
        const names = { pending: t('safety_ui.ausstehend'), running: t('safety_ui.in_bearbeitung'), done: t('safety_ui.erledigt'), error: t('safety_ui.fehler_erneut_abgleichen'), skipped: t('safety_ui.geschuetzt_uebersprungen') };
        job.items.slice(0, 100).forEach(item => list.append(el('li', `${item.handle}: ${names[item.status] || item.status}${item.error ? ' – ' + item.error : ''}`)));
        listDetails.append(list); jobView.append(listDetails);
        jobView.append(button(t('safety_ui.vollstaendiges_ergebnis_herunterladen'), () => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(job, null, 2)], { type: 'application/json' }));
            const link = el('a'); link.href = url; link.download = 'cthulhu-aktion-' + job.id + '.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        }));
    }
    function updateModules(job) {
        if (job.simulation && state.session?.did !== 'did:plc:testuser123') return;
        const statuses = { block: 'blocked', unblock: 'unblocked', convert: 'unblocked', follow: 'followed', unfollow: 'unfollowed', softblock: 'unfollowed', mute: 'muted' };
        for (const item of job.items.filter(i => i.status === 'done')) {
            for (const list of [state.blockedUsers, ...accountLists()]) {
                for (const profile of list.filter(p => p.did === item.did)) { profile.status = statuses[job.action] || 'idle'; profile.selected = false; }
            }
            if (job.action === 'follow') state.myFollows.add(item.did);
            if (job.action === 'unfollow') { state.myFollows.delete(item.did); state.myFollowsRkeys.delete(item.did); }
            if (job.action === 'softblock') { state.myFollowers.delete(item.did); state.myFollows.delete(item.did); }
        }
        for (const render of [renderBlocklist, updateStats, renderTargetFollowers, updateFollowerStats, renderOverlapFollowers, renderGhostFollowers, renderInteractionReplies, renderListMembers, renderTimelineActors, renderBlockerCandidates, updateBlockerStats]) {
            try { render(); } catch (error) { console.error(t('safety_ui.ansicht_konnte_nicht_aktualisiert_werden'), error); }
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
            else state.actionHistory.unshift({ id, type, targets, description: t('safety_ui.konten', { value: SafetyCore.labels[type], count: targets.length }), timestamp: job.createdAt });
        }
        state.actionHistory = state.actionHistory.slice(0, 50);
        saveActionHistory().catch(error => notice(t('safety_ui.lokaler_verlauf_oder_ablaufzeit_konnte', { error: error.message })));
        renderActionHistory();
        lastHistorySync = syncKey;
    }
    async function withLock(callback) {
        try {
            if (!navigator.locks) throw new Error(t('safety_ui.dieser_browser_unterstuetzt_keine_sicher'));
            await navigator.locks.request('cthulhu_batch_' + scope(), { ifAvailable: true }, async lock => {
                if (!lock) return notice(t('safety_ui.dieses_konto_wird_bereits_in'));
                await callback();
            });
        } catch (error) { notice(error.message); }
    }
    async function resume(job) {
        return withLock(async () => {
            const latest = await readJob();
            if (!latest || latest.id !== job.id) return notice(t('safety_ui.die_gespeicherte_aktion_wurde_geaendert'));
            if (['complete', 'cancelled'].includes(latest.status)) return showJob(latest);
            await resumeLocked(latest);
        });
    }
    async function resumeLocked(job) {
        if (busy || runner?.running || previewOpen) return;
        busy = true;
        const owner = scope();
        try {
            if (job.version !== 1 || job.owner !== state.session?.did || job.server !== state.session.serverUrl || !SafetyCore.labels[job.action]) throw new Error(t('safety_ui.gespeicherte_aktion_gehoert_nicht_zu'));
            if (!!job.simulation !== !!simulated()) throw new Error(t('safety_ui.bitte_denselben_demo_simulationsmodus_wi'));
            notice(t('safety_ui.gleiche_schutzkontakte_und_bereits_ausge'));
            await loadContacts(owner); assertOwner(owner);
            runner = new SafetyCore.Runner({ request: transport(owner),
                save: data => kv.setJSON('cthulhu_safety_v1_job_' + owner, data),
                protect: (action, did) => { assertOwner(owner); return [...SafetyCore.reasons(action, did, rules(), contacts()), ...(action === 'softblock' && ghostAuditUI.isReviewed({ did }) ? [t('safety_ui.im_auditor_manuell_unauffaellig')] : [])]; },
                beforeItem: (job, item) => cthulhuTestLab.beforeItem(job, item),
                onChange: data => { if (scope() === owner) { showJob(data); try { syncHistory(data); timedMuteUI.syncJob(data); } catch (error) { notice(t('safety_ui.lokaler_verlauf_oder_ablaufzeit_konnte', { error: error.message })); } } },
                onDone: data => { if (scope() === owner) { updateModules(data); notice(data.simulation ? t('safety_ui.simulation_abgeschlossen_keine_kontoaend') : t('safety_ui.massenaktion_abgeschlossen_details_stehe')); } }
            });
            activeJob = job;
            await runner.run(job);
            if (scope() === owner) updateModules(job);
        } catch (error) { if (scope() === owner) notice(error.message); }
        finally {
            busy = false;
            // Während des Laufs das Konto gewechselt: Jetzt den Auftrag des aktuellen Kontos anzeigen.
            if (scope() !== owner) { lastScope = null; syncScope(); }
        }
    }
    async function preview(action, users) {
        if (!state.session) return notice(t('safety_ui.bitte_zuerst_anmelden'));
        if (busy || runner?.running || previewOpen) return notice(t('safety_ui.bitte_die_aktuelle_aktion_oder'));
        busy = true;
        const owner = scope();
        try {
            const old = await readJob();
            if (old && !['complete', 'cancelled'].includes(old.status)) { activeJob = old; showJob(old); throw new Error(t('safety_ui.eine_unterbrochene_aktion_liegt_vor')); }
            notice(t('safety_ui.lade_die_schutzkontakte_fuer_die'));
            await loadContacts(owner); assertOwner(owner);
            const candidates = [...new Map(users.filter(u => typeof u.did === 'string' && u.did.startsWith('did:')).map(u => [u.did, u])).values()];
            if (!candidates.length) throw new Error(t('safety_ui.bitte_mindestens_ein_konto_auswaehlen'));
            const config = rules(), contactData = contacts();
            const dialog = el('dialog', null, 'safety-dialog'); dialog.setAttribute('aria-labelledby', 'safety-preview-title');
            const title = el('h2', t('safety_ui.aktionsvorschau', { value: SafetyCore.labels[action] })); title.id = 'safety-preview-title'; dialog.append(title);
            dialog.append(el('p', simulated() ? t('safety_ui.simulation_es_werden_keine_kontoaenderun') : t('safety_ui.nach_ausfuehren_werden_die_ausgewaehlten')));
            if (action === 'softblock') dialog.append(el('p', t('safety_ui.soft_block_loest_folgebeziehungen_entfer')));
            if (action === 'convert') dialog.append(el('p', t('safety_ui.die_konten_werden_zuerst_stummgeschaltet')));
            let duration, customExpiry;
            if (action === 'mute' || action === 'convert') {
                const durationLabel = el('label', t('safety_ui.dauer_der_stummschaltung')), durationWrap = el('div', null, 'safety-duration');
                duration = el('select'); duration.setAttribute('aria-label', t('safety_ui.dauer_der_stummschaltung'));
                for (const [value, label] of [['permanent', t('safety_ui.unbegrenzt')], ['day', t('safety_ui.1_tag')], ['week', t('safety_ui.1_woche')], ['custom', t('safety_ui.bis_zu_einem_datum')]]) {
                    const option = el('option', label); option.value = value; duration.append(option);
                }
                customExpiry = el('input'); customExpiry.type = 'datetime-local'; customExpiry.hidden = true; customExpiry.setAttribute('aria-label', t('safety_ui.stummschaltung_aufheben_am'));
                duration.addEventListener('change', () => { customExpiry.hidden = duration.value !== 'custom'; if (!customExpiry.hidden && !customExpiry.value) customExpiry.value = new Date(Date.now() + 86400000).toISOString().slice(0, 16); });
                durationLabel.append(duration); durationWrap.append(durationLabel, customExpiry);
                dialog.append(durationWrap, el('p', t('safety_ui.bei_einer_begrenzten_dauer_wird')));
            }
            const count = el('p'); count.setAttribute('role', 'status'); dialog.append(count);
            const search = el('input'); search.type = 'search'; search.placeholder = t('safety_ui.konten_filtern'); search.setAttribute('aria-label', t('safety_ui.vorschau_nach_konto_filtern')); dialog.append(search);
            const rows = el('div', null, 'safety-preview-rows'), choices = [];
            for (const user of candidates) {
                const why = [...SafetyCore.reasons(action, user.did, config, contactData), ...(action === 'softblock' && ghostAuditUI.isReviewed(user) ? [t('safety_ui.im_auditor_manuell_unauffaellig')] : [])];
                const row = el('label', null, 'safety-preview-row'), check = el('input'); check.type = 'checkbox'; check.checked = !why.length; check.disabled = !!why.length;
                row.append(check, el('span', `${user.handle || user.did} · ${why.length ? t('safety_ui.geschuetzt', { join: why.join(', ') }) : t('safety_ui.ausfuehrbar')}`)); rows.append(row);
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
                        if (!Number.isFinite(expires) || expires <= Date.now()) throw new Error(t('safety_ui.bitte_einen_zukuenftigen_ablaufzeitpunkt'));
                        job.expiresAt = new Date(expires).toISOString();
                        if (!state.isDryRun || state.session.did === 'did:plc:testuser123') await timedMuteUI.prepare(job);
                    }
                    await withLock(async () => {
                        assertOwner(owner);
                        const latest = await readJob();
                        if (latest && !['complete', 'cancelled'].includes(latest.status)) throw new Error(t('safety_ui.eine_andere_aktion_wurde_inzwischen'));
                        await kv.setJSON(key('job'), job); activeJob = job;
                        previewOpen = false; dialog.close();
                        if (startNow) await resumeLocked(job);
                        else { showJob(job); notice(t('safety_ui.auswahl_gespeichert_du_kannst_sie')); }
                    });
                } catch (error) { if (job?.expiresAt) timedMuteUI.discardPending(job.id); notice(error.message); }
            };
            const execute = button(t('safety_ui.ausfuehren'), () => submit(true));
            const saveLater = button(t('safety_ui.speichern_spaeter_starten'), () => submit(false));
            function recount() { const chosen = choices.filter(c => c.check.checked && !c.protected).length; const protectedCount = choices.filter(c => c.protected).length;
                count.textContent = t('safety_ui.konten_ausgewaehlt_geschuetzt_manuell_au', { count: candidates.length, chosen, protectedCount, value: candidates.length - chosen - protectedCount }); execute.disabled = !chosen; saveLater.disabled = !chosen; }
            choices.forEach(c => c.check.addEventListener('change', recount)); recount();
            search.addEventListener('input', () => choices.forEach(c => { c.row.hidden = !(c.user.handle + ' ' + c.user.did).toLowerCase().includes(search.value.toLowerCase()); }));
            dialog.append(el('p', t('safety_ui.der_suchfilter_veraendert_die_auswahl')));
            const actions = el('div', null, 'safety-controls'); actions.append(button(t('safety_ui.abbrechen'), () => dialog.close()), saveLater, execute); dialog.append(actions);
            const focused = document.activeElement;
            dialog.addEventListener('close', () => { previewOpen = false; dialog.remove(); focused?.focus(); });
            document.body.append(dialog); previewOpen = true; dialog.showModal(); notice(t('safety_ui.vorschau_bereit'));
        } catch (error) { notice(error.message); }
        finally { busy = false; }
    }
    function syncScope() {
        const current = scope();
        if (current === lastScope) return;
        const previous = lastScope;
        lastScope = current; activeJob = null;
        showJob(null); // Den Auftrag des vorigen Kontos nicht stehen lassen.
        if (previous) {
            runner?.pause();
            if (runner?.running) cancelRateLimitWait();
            document.querySelector('.safety-dialog')?.close();
        }
        if (!current) return;
        try { settingsView(); } catch (error) { notice(t('safety_ui.lokale_schutzdaten_konnten_nicht_gelesen', { error: error.message })); }
        readJob().then(job => {
            if (scope() !== current || activeJob || runner?.running) return; // Konto gewechselt oder schon aktiv
            activeJob = job; showJob(job);
            if (job && !['complete', 'cancelled'].includes(job.status)) notice(t('safety_ui.unterbrochene_aktion_gefunden_abgleichen'));
        }).catch(error => notice(t('safety_ui.lokale_schutzdaten_konnten_nicht_gelesen', { error: error.message })));
    }
    syncScope();
    window.addEventListener('cthulhu:ratelimit', event => {
        if (!runner?.running) return;
        const info = event.detail;
        notice(info ? t('safety_ui.ratenlimit_des_servers_erreicht_die', { clock: formatClock(info.until) }) : t('safety_ui.ratenlimit_freigegeben_die_aktion_laeuft'));
    });
    setInterval(syncScope, 500);
    window.addEventListener('beforeunload', event => { if (runner?.running) { event.preventDefault(); event.returnValue = ''; } });
    return { preview };
})();
