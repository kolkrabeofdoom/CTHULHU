import { GhostAnalysis } from './ghost-analysis.js';
import { DOM } from '../../shared/dom.js';
import { state } from '../../shared/state.js';

export const ghostAuditUI = (() => {
    const node = (tag, text) => { const n = document.createElement(tag); if (text) n.textContent = text; return n; };
    const storageKey = kind => 'cthulhu_audit_v1_' + kind + '_' + encodeURIComponent((state.session?.serverUrl || '') + '|' + (state.session?.did || ''));
    const read = (kind, fallback) => { const value = localStorage.getItem(storageKey(kind)); return value ? JSON.parse(value) : fallback; };
    const write = (kind, value) => localStorage.setItem(storageKey(kind), JSON.stringify(value));
    const message = node('p'); message.setAttribute('role', 'status');
    let config = { ...GhostAnalysis.defaults }, reviewed = {}, currentScope;
    const settings = node('details'); settings.className = 'audit-settings'; settings.append(node('summary', 'Analysekriterien & manuelle Bewertungen'));
    const form = node('form'), fields = {};
    for (const [key, title, min, max, step] of [['minFollows', 'Mindestzahl gefolgter Konten (überschritten)', 1, 1000000, 1], ['minRatio', 'Verhältnis gefolgt / folgende Konten (überschritten)', 1, 10000, 0.1], ['inactiveDays', 'Tage seit abgerufenem Feed-Eintrag (überschritten)', 1, 36500, 1]]) {
        const label = node('label', title), input = node('input'); input.type = 'number'; input.min = min; input.max = max; input.step = step; input.required = true; input.value = config[key]; fields[key] = input; label.append(input); form.append(label);
    }
    const sparseLabel = node('label', 'Hinweis bei leerem Profil anzeigen'), sparse = node('input'); sparse.type = 'checkbox'; sparse.checked = true; sparseLabel.prepend(sparse); form.append(sparseLabel);
    const apply = node('button', 'Kriterien anwenden'); apply.type = 'submit'; apply.className = 'btn btn-secondary'; form.append(apply); settings.append(form, message);
    settings.append(node('p', 'Hinweise sind keine Bot-Erkennung. Schwellenänderungen bewerten geladene Daten neu und wählen keine Konten automatisch aus. Für zusätzliche Aktivitätsdaten das Audit erneut starten.'));
    const reviewList = node('div'); settings.append(reviewList);
    DOM.btnAnalyzeGhosts.before(settings);
    const filter = node('select'); filter.setAttribute('aria-label', 'Analyseergebnisse filtern');
    for (const [value, title] of [['all', 'Alle Ergebnisse'], ['flagged', 'Mit Hinweisen'], ['reviewed', 'Manuell unauffällig'], ['unknown', 'Unvollständige Daten']]) { const option = node('option', title); option.value = value; filter.append(option); }
    DOM.ghostsSearchInput.before(filter);
    function sync() {
        const scope = storageKey('rules');
        if (scope === currentScope) return;
        currentScope = scope;
        try { config = GhostAnalysis.validate(read('rules', GhostAnalysis.defaults)); reviewed = read('reviewed', {}); message.textContent = ''; }
        catch (error) { config = { ...GhostAnalysis.defaults }; reviewed = {}; message.textContent = 'Gespeicherte Analyse-Einstellungen konnten nicht geladen werden: ' + error.message; }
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
            refresh(); renderReviews(); message.textContent = enabled ? 'Als unauffällig gespeichert. Dieses Konto wird im Auditor nicht mehr für Aktionen ausgewählt.' : 'Manuelle Bewertung aufgehoben.';
        } catch (error) { message.textContent = 'Bewertung konnte nicht gespeichert werden: ' + error.message; }
    }
    function renderReviews() {
        reviewList.replaceChildren(node('p', `${Object.keys(reviewed).length} Konten manuell als unauffällig markiert. Diese Bewertung gilt im Auditor, unabhängig von der globalen Whitelist.`));
        for (const [did, value] of Object.entries(reviewed)) {
            const row = node('p', (value.handle || did) + ' '), undo = node('button', 'Bewertung aufheben'); undo.type = 'button'; undo.className = 'btn btn-small btn-secondary';
            undo.addEventListener('click', () => setReviewed({ did, handle: value.handle }, false)); row.append(undo); reviewList.append(row);
        }
    }
    function filtered() {
        sync(); const query = DOM.ghostsSearchInput.value.trim().toLowerCase();
        return state.ghostFollowers.filter(user => {
            const details = state.detailedProfilesMap.get(user.did) || {}, analysis = result(user);
            return [user.handle, user.displayName, details.description].some(v => (v || '').toLowerCase().includes(query)) &&
                (filter.value === 'all' || filter.value === 'flagged' && analysis.flagged || filter.value === 'reviewed' && analysis.reviewed || filter.value === 'unknown' && analysis.notes.some(t => t.includes('unvollständig') || t.includes('unbekannt')));
        });
    }
    function stats() {
        sync(); const analyses = state.ghostFollowers.map(result);
        DOM.statGhostsBots.textContent = analyses.filter(r => r.flagged).length;
        DOM.statGhostsZombies.textContent = analyses.filter(r => r.reviewed).length;
        DOM.statGhostsInactive.textContent = analyses.filter(r => !r.reviewed && r.findings.some(f => f.code === 'activity')).length;
        DOM.statGhostsSelected.textContent = state.ghostFollowers.filter(u => u.selected && !result(u).reviewed).length;
    }
    function render() {
        sync(); DOM.ghostsListGrid.replaceChildren(); const users = filtered();
        DOM.ghostsVisibleCountBadge.textContent = `${users.length} von ${state.ghostFollowers.length} angezeigt${state.ghostAuditPartial ? ' · Teilanalyse: Abrufgrenze erreicht' : ''}`;
        DOM.ghostsListGrid.classList.toggle('hidden', !users.length); DOM.emptyGhosts.classList.toggle('hidden', !!users.length);
        DOM.emptyGhosts.textContent = state.ghostFollowers.length ? 'Keine Konten passen zum aktuellen Filter.' : 'Starte ein Audit, um deine Konten zu prüfen.';
        for (const user of users) {
            const analysis = result(user), details = state.detailedProfilesMap.get(user.did) || {};
            if (analysis.reviewed) user.selected = false;
            const card = node('article'); card.className = 'ghost-card audit-card';
            card.append(node('h4', user.displayName || user.handle), node('p', '@' + user.handle));
            card.append(node('strong', analysis.reviewed ? 'Manuell als unauffällig markiert' : analysis.flagged ? 'Hinweise zur Prüfung' : 'Keine passenden Hinweise'));
            card.append(node('p', `Beiträge: ${details.postsCount ?? 'unbekannt'} · Folgt: ${details.followsCount ?? 'unbekannt'} · Folgende Konten: ${details.followersCount ?? 'unbekannt'}`));
            if (details.description) card.append(node('p', details.description));
            const reasons = node('ul');
            for (const finding of analysis.findings) reasons.append(node('li', finding.text));
            for (const note of analysis.notes) reasons.append(node('li', note));
            if (analysis.reviewed && analysis.findings.length) reasons.prepend(node('li', 'Die folgenden Kriterien bleiben sichtbar; deine manuelle Bewertung unterdrückt die Einstufung als Treffer.'));
            card.append(reasons);
            const selectLabel = node('label', 'Für Soft-Block auswählen'), check = node('input'); check.type = 'checkbox'; check.checked = !!user.selected; check.disabled = analysis.reviewed || user.status === 'unfollowed';
            check.setAttribute('aria-label', user.handle + ' für Soft-Block auswählen'); check.addEventListener('change', () => { user.selected = check.checked; stats(); }); selectLabel.prepend(check); card.append(selectLabel);
            if (user.status === 'unfollowed') card.append(node('p', 'Soft-Block abgeschlossen'));
            const review = node('button', analysis.reviewed ? 'Bewertung aufheben' : 'Als unauffällig markieren'); review.type = 'button'; review.className = 'btn btn-small btn-secondary'; review.addEventListener('click', () => setReviewed(user, !analysis.reviewed)); card.append(review);
            DOM.ghostsListGrid.append(card);
        }
    }
    function refresh() { render(); stats(); }
    form.addEventListener('submit', event => {
        event.preventDefault();
        try { sync(); const next = GhostAnalysis.validate({ ...Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, Number(input.value)])), sparseProfile: sparse.checked }); write('rules', next); config = next; state.ghostFollowers.forEach(u => { u.selected = false; }); refresh(); message.textContent = 'Kriterien gespeichert und geladene Konten neu bewertet. Auswahl zurückgesetzt.'; }
        catch (error) { message.textContent = error.message; }
    });
    filter.addEventListener('change', refresh); DOM.checkboxGhostsInactivity.addEventListener('change', refresh);
    window.addEventListener('storage', event => { if (event.key?.startsWith('cthulhu_audit_v1_')) { currentScope = null; refresh(); } });
    setInterval(() => { if (currentScope !== storageKey('rules')) { state.ghostFollowers = []; refresh(); } }, 500);
    sync();
    return { render, stats, filtered, isReviewed: user => result(user).reviewed };
})();
