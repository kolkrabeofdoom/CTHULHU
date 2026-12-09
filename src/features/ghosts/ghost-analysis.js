import { t } from '../../shared/i18n.js';

export const GhostAnalysis = (() => {
    const defaults = { minFollows: 500, minRatio: 5, inactiveDays: 90, sparseProfile: true };
    function validate(value) {
        const result = { ...defaults, ...value };
        for (const [key, min, max] of [['minFollows', 1, 1000000], ['minRatio', 1, 10000], ['inactiveDays', 1, 36500]]) {
            if (!Number.isFinite(result[key]) || result[key] < min || result[key] > max) throw Error(t('ghosts.ungueltiger_schwellenwert', { key }));
        }
        result.sparseProfile = !!result.sparseProfile;
        return result;
    }
    function analyze(profile, details = {}, options = defaults, checkActivity = false, reviewed = false, now = Date.now()) {
        const rules = validate(options), findings = [], notes = [];
        // Sprachunabhängiges Kennzeichen für unvollständige Daten (Filter "unbekannt").
        let incomplete = false;
        const numeric = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
        const postsKnown = numeric(details.postsCount), followsKnown = numeric(details.followsCount), followersKnown = numeric(details.followersCount);
        if (!postsKnown || !followsKnown || !followersKnown) { incomplete = true; notes.push(t('ghosts.profildaten_unvollstaendig_fehlende_zahl')); }
        if (rules.sparseProfile && postsKnown && details.postsCount === 0 && !profile.avatar && details.description === '') {
            findings.push({ code: 'sparse', text: t('ghosts.0_beitraege_kein_profilbild_und') });
        }
        if (followsKnown && followersKnown) {
            const ratio = details.followsCount / Math.max(1, details.followersCount);
            if (details.followsCount > rules.minFollows && ratio > rules.minRatio) findings.push({ code: 'ratio', text: t('ghosts.gefolgte_konten_folgende_konten_verhaelt', { followsCount: details.followsCount, followersCount: details.followersCount, fixed: ratio.toFixed(1), minFollows: rules.minFollows, minRatio: rules.minRatio }) });
        }
        if (postsKnown && details.postsCount === 0) notes.push(t('ghosts.keine_eigenen_beitraege_kein_nachweis'));
        if (checkActivity && (!postsKnown || details.postsCount > 0)) {
            const timestamp = Date.parse(details.lastPostDate);
            if (!Number.isFinite(timestamp) || timestamp > now) { incomplete = true; notes.push(t('ghosts.zeitpunkt_des_abgerufenen_feed_eintrags')); }
            else {
                const days = Math.floor((now - timestamp) / 86400000);
                if (now - timestamp > rules.inactiveDays * 86400000) findings.push({ code: 'activity', text: t('ghosts.abgerufener_feed_eintrag_vor_tagen', { days, inactiveDays: rules.inactiveDays }) });
                else notes.push(t('ghosts.abgerufener_feed_eintrag_vor_tagen_2', { days }));
            }
        }
        return { findings, notes, reviewed, incomplete, flagged: !reviewed && findings.length > 0 };
    }
    return { defaults, validate, analyze };
})();
