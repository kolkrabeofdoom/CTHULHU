import { t } from '../../shared/i18n.js';

export const TestLabCore = (function () {
    const VERSION = 1;
    const scenarios = Object.freeze({
        disconnect_after_one: {
            label: t('testlab.verbindungsabbruch_nach_einem_konto'),
            error: t('testlab.simulierter_verbindungsabbruch_verbindun'),
            passes: 1
        },
        expired_session: {
            label: t('testlab.abgelaufene_sitzung_vor_dem_ersten'),
            error: t('testlab.simulierte_abgelaufene_sitzung_http_401'),
            passes: 0
        },
        rate_limit: {
            label: t('testlab.ratenlimit_vor_dem_ersten_konto'),
            error: t('testlab.simuliertes_ratenlimit_http_429_spaeter'),
            passes: 0
        },
        server_timeout: {
            label: t('testlab.server_zeitueberschreitung_vor_dem_erste'),
            error: t('testlab.simulierte_server_zeitueberschreitung_se'),
            passes: 0
        }
    });

    const idle = () => ({ version: VERSION, kind: '', remaining: 0 });
    function arm(kind) {
        if (!scenarios[kind]) throw new Error(t('testlab.unbekanntes_testszenario'));
        return { version: VERSION, kind, remaining: scenarios[kind].passes };
    }
    function normalize(value) {
        if (!value || value.version !== VERSION || !scenarios[value.kind]) return idle();
        return { version: VERSION, kind: value.kind, remaining: Math.max(0, Number.isInteger(value.remaining) ? value.remaining : scenarios[value.kind].passes) };
    }
    function advance(value) {
        const current = normalize(value);
        if (!current.kind) return { next: current, error: '' };
        if (current.remaining > 0) return { next: { ...current, remaining: current.remaining - 1 }, error: '' };
        return { next: idle(), error: scenarios[current.kind].error, consumedKind: current.kind };
    }
    return { VERSION, scenarios, idle, arm, normalize, advance };
})();
