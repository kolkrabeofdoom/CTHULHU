'use strict';
const GhostAnalysis = (() => {
    const defaults = { minFollows: 500, minRatio: 5, inactiveDays: 90, sparseProfile: true };
    function validate(value) {
        const result = { ...defaults, ...value };
        for (const [key, min, max] of [['minFollows', 1, 1000000], ['minRatio', 1, 10000], ['inactiveDays', 1, 36500]]) {
            if (!Number.isFinite(result[key]) || result[key] < min || result[key] > max) throw Error('Ungültiger Schwellenwert: ' + key);
        }
        result.sparseProfile = !!result.sparseProfile;
        return result;
    }
    function analyze(profile, details = {}, options = defaults, checkActivity = false, reviewed = false, now = Date.now()) {
        const rules = validate(options), findings = [], notes = [];
        const numeric = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
        const postsKnown = numeric(details.postsCount), followsKnown = numeric(details.followsCount), followersKnown = numeric(details.followersCount);
        if (!postsKnown || !followsKnown || !followersKnown) notes.push('Profildaten unvollständig; fehlende Zahlen gelten nicht als null.');
        if (rules.sparseProfile && postsKnown && details.postsCount === 0 && !profile.avatar && details.description === '') {
            findings.push({ code: 'sparse', text: '0 Beiträge, kein Profilbild und keine Bio. Das kann auch ein neues oder nur lesendes Konto sein.' });
        }
        if (followsKnown && followersKnown) {
            const ratio = details.followsCount / Math.max(1, details.followersCount);
            if (details.followsCount > rules.minFollows && ratio > rules.minRatio) findings.push({ code: 'ratio', text: `${details.followsCount} gefolgte Konten / ${details.followersCount} folgende Konten: Verhältnis ${ratio.toFixed(1)} (Schwellen: mehr als ${rules.minFollows} und Verhältnis über ${rules.minRatio}; Nenner mindestens 1).` });
        }
        if (postsKnown && details.postsCount === 0) notes.push('Keine eigenen Beiträge: kein Nachweis für Inaktivität oder Automatisierung.');
        if (checkActivity && (!postsKnown || details.postsCount > 0)) {
            const timestamp = Date.parse(details.lastPostDate);
            if (!Number.isFinite(timestamp) || timestamp > now) notes.push('Zeitpunkt des abgerufenen Feed-Eintrags unbekannt. Daraus wird keine Inaktivität abgeleitet.');
            else {
                const days = Math.floor((now - timestamp) / 86400000);
                if (now - timestamp > rules.inactiveDays * 86400000) findings.push({ code: 'activity', text: `Abgerufener Feed-Eintrag vor ${days} Tagen (Schwelle: mehr als ${rules.inactiveDays} Tage). Lesen und andere Aktivitäten sind damit nicht erfasst.` });
                else notes.push(`Abgerufener Feed-Eintrag vor ${days} Tagen; innerhalb der eingestellten Schwelle.`);
            }
        }
        return { findings, notes, reviewed, flagged: !reviewed && findings.length > 0 };
    }
    return { defaults, validate, analyze };
})();
if (typeof module !== 'undefined') module.exports = GhostAnalysis;
