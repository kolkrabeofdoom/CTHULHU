import { GhostAnalysis } from './ghost-analysis.js';
import { ghostsState } from './ghosts-state.js';
import { DOM } from '../../shared/dom.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export const ghostAuditUI = (() => {
    const node = (tag, text) => { const n = document.createElement(tag); if (text) n.textContent = text; return n; };
    const storageKey = kind => 'cthulhu_audit_v1_' + kind + '_' + encodeURIComponent((state.session?.serverUrl || '') + '|' + (state.session?.did || ''));
    const read = (kind, fallback) => { const value = localStorage.getItem(storageKey(kind)); return value ? JSON.parse(value) : fallback; };
    const write = (kind, value) => localStorage.setItem(storageKey(kind), JSON.stringify(value));
    const message = node('p'); message.setAttribute('role', 'status');
    let config = { ...GhostAnalysis.defaults }, reviewed = {}, currentScope;
    const settings = node('details'); settings.className = 'audit-settings'; settings.append(node('summary', t('ghosts_ui.analysekriterien_manuelle_bewertungen')));
    const form = node('form'), fields = {};
    for (const [key, title, min, max, step] of [['minFollows', t('ghosts_ui.mindestzahl_gefolgter_konten_ueberschrit'), 1, 1000000, 1], ['minRatio', t('ghosts_ui.verhaeltnis_gefolgt_folgende_konten_uebe'), 1, 10000, 0.1], ['inactiveDays', t('ghosts_ui.tage_seit_abgerufenem_feed_eintrag'), 1, 36500, 1]]) {
        const label = node('label', title), input = node('input'); input.type = 'number'; input.min = min; input.max = max; input.step = step; input.required = true; input.value = config[key]; fields[key] = input; label.append(input); form.append(label);
    }
    const sparseLabel = node('label', t('ghosts_ui.hinweis_bei_leerem_profil_anzeigen')), sparse = node('input'); sparse.type = 'checkbox'; sparse.checked = true; sparseLabel.prepend(sparse); form.append(sparseLabel);
    const apply = node('button', t('ghosts_ui.kriterien_anwenden')); apply.type = 'submit'; apply.className = 'btn btn-secondary'; form.append(apply); settings.append(form, message);
    settings.append(node('p', t('ghosts_ui.hinweise_sind_keine_bot_erkennung')));
    const reviewList = node('div'); settings.append(reviewList);
    DOM.btnAnalyzeGhosts.before(settings);
    const filter = node('select'); filter.setAttribute('aria-label', t('ghosts_ui.analyseergebnisse_filtern'));
    for (const [value, title] of [['all', t('ghosts_ui.alle_ergebnisse')], ['flagged', t('ghosts_ui.mit_hinweisen')], ['reviewed', t('ghosts_ui.manuell_unauffaellig')], ['unknown', t('ghosts_ui.unvollstaendige_daten')]]) { const option = node('option', title); option.value = value; filter.append(option); }
    DOM.ghostsSearchInput.before(filter);
    function sync() {
        const scope = storageKey('rules');
        if (scope === currentScope) return;
        currentScope = scope;
        try { config = GhostAnalysis.validate(read('rules', GhostAnalysis.defaults)); reviewed = read('reviewed', {}); message.textContent = ''; }
        catch (error) { config = { ...GhostAnalysis.defaults }; reviewed = {}; message.textContent = t('ghosts_ui.gespeicherte_analyse_einstellungen_konnt', { error: error.message }); }
        for (const key of Object.keys(fields)) fields[key].value = config[key]; sparse.checked = config.sparseProfile;
        renderReviews();
    }
    function result(user) { sync(); return GhostAnalysis.analyze(user, state.detailedProfilesMap.get(user.did) || {}, config, !!DOM.checkboxGhostsInactivity?.checked, !!reviewed[user.did]); }
    function setReviewed(user, enabled) {
        try {
            sync(); const next = { ...reviewed };
            if (enabled) next[user.did] = { handle: user.handle, at: new Date().toISOString() }; else delete next[user.did];
            write('reviewed', next); reviewed = next;
            if (enabled) user.selected = false;
            refresh(); renderReviews(); message.textContent = enabled ? t('ghosts_ui.als_unauffaellig_gespeichert_dieses_kont') : t('ghosts_ui.manuelle_bewertung_aufgehoben');
        } catch (error) { message.textContent = t('ghosts_ui.bewertung_konnte_nicht_gespeichert_werde', { error: error.message }); }
    }
    function renderReviews() {
        reviewList.replaceChildren(node('p', t('ghosts_ui.konten_manuell_als_unauffaellig_markiert', { count: Object.keys(reviewed).length })));
        for (const [did, value] of Object.entries(reviewed)) {
            const row = node('p', (value.handle || did) + ' '), undo = node('button', t('ghosts_ui.bewertung_aufheben')); undo.type = 'button'; undo.className = 'btn btn-small btn-secondary';
            undo.addEventListener('click', () => setReviewed({ did, handle: value.handle }, false)); row.append(undo); reviewList.append(row);
        }
    }
    function filtered() {
        sync(); const query = DOM.ghostsSearchInput.value.trim().toLowerCase();
        return ghostsState.followers.filter(user => {
            const details = state.detailedProfilesMap.get(user.did) || {}, analysis = result(user);
            return [user.handle, user.displayName, details.description].some(v => (v || '').toLowerCase().includes(query)) &&
                (filter.value === 'all' || filter.value === 'flagged' && analysis.flagged || filter.value === 'reviewed' && analysis.reviewed || filter.value === 'unknown' && analysis.notes.some(t => t.includes('unvollständig') || t.includes('unbekannt')));
        });
    }
    function stats() {
        sync(); const analyses = ghostsState.followers.map(result);
        DOM.statGhostsBots.textContent = analyses.filter(r => r.flagged).length;
        DOM.statGhostsZombies.textContent = analyses.filter(r => r.reviewed).length;
        DOM.statGhostsInactive.textContent = analyses.filter(r => !r.reviewed && r.findings.some(f => f.code === 'activity')).length;
        DOM.statGhostsSelected.textContent = ghostsState.followers.filter(u => u.selected && !result(u).reviewed).length;
    }
    function render() {
        sync(); DOM.ghostsListGrid.replaceChildren(); const users = filtered();
        DOM.ghostsVisibleCountBadge.textContent = t('ghosts_ui.angezeigt', { shown: users.length, total: ghostsState.followers.length }) + (ghostsState.auditPartial ? ' ' + t('ghosts_ui.teilanalyse_abrufgrenze_erreicht') : '');
        DOM.ghostsListGrid.classList.toggle('hidden', !users.length); DOM.emptyGhosts.classList.toggle('hidden', !!users.length);
        DOM.emptyGhosts.textContent = ghostsState.followers.length ? t('ghosts_ui.keine_konten_passen_zum_aktuellen') : t('ghosts_ui.starte_ein_audit_um_deine');
        for (const user of users) {
            const analysis = result(user), details = state.detailedProfilesMap.get(user.did) || {};
            if (analysis.reviewed) user.selected = false;
            const card = node('article'); card.className = 'ghost-card audit-card';
            card.append(node('h4', user.displayName || user.handle), node('p', '@' + user.handle));
            card.append(node('strong', analysis.reviewed ? t('ghosts_ui.manuell_als_unauffaellig_markiert') : analysis.flagged ? t('ghosts_ui.hinweise_zur_pruefung') : t('ghosts_ui.keine_passenden_hinweise')));
            card.append(node('p', t('ghosts_ui.beitraege_folgt_folgende_konten', { value: details.postsCount ?? 'unbekannt', value2: details.followsCount ?? 'unbekannt', value3: details.followersCount ?? 'unbekannt' })));
            if (details.description) card.append(node('p', details.description));
            const reasons = node('ul');
            for (const finding of analysis.findings) reasons.append(node('li', finding.text));
            for (const note of analysis.notes) reasons.append(node('li', note));
            if (analysis.reviewed && analysis.findings.length) reasons.prepend(node('li', t('ghosts_ui.die_folgenden_kriterien_bleiben_sichtbar')));
            card.append(reasons);
            const selectLabel = node('label', t('ghosts_ui.fuer_soft_block_auswaehlen')), check = node('input'); check.type = 'checkbox'; check.checked = !!user.selected; check.disabled = analysis.reviewed || user.status === 'unfollowed';
            check.setAttribute('aria-label', t('ghosts_ui.fuer_soft_block_auswaehlen_2', { handle: user.handle })); check.addEventListener('change', () => { user.selected = check.checked; stats(); }); selectLabel.prepend(check); card.append(selectLabel);
            if (user.status === 'unfollowed') card.append(node('p', t('ghosts_ui.soft_block_abgeschlossen')));
            const review = node('button', analysis.reviewed ? t('ghosts_ui.bewertung_aufheben') : t('ghosts_ui.als_unauffaellig_markieren')); review.type = 'button'; review.className = 'btn btn-small btn-secondary'; review.addEventListener('click', () => setReviewed(user, !analysis.reviewed)); card.append(review);
            DOM.ghostsListGrid.append(card);
        }
    }
    function refresh() { render(); stats(); }
    form.addEventListener('submit', event => {
        event.preventDefault();
        try { sync(); const next = GhostAnalysis.validate({ ...Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, Number(input.value)])), sparseProfile: sparse.checked }); write('rules', next); config = next; ghostsState.followers.forEach(u => { u.selected = false; }); refresh(); message.textContent = t('ghosts_ui.kriterien_gespeichert_und_geladene_konte'); }
        catch (error) { message.textContent = error.message; }
    });
    filter.addEventListener('change', refresh); DOM.checkboxGhostsInactivity.addEventListener('change', refresh);
    window.addEventListener('storage', event => { if (event.key?.startsWith('cthulhu_audit_v1_')) { currentScope = null; refresh(); } });
    setInterval(() => { if (currentScope !== storageKey('rules')) { ghostsState.followers = []; refresh(); } }, 500);
    sync();
    return { render, stats, filtered, isReviewed: user => result(user).reviewed };
})();
