'use strict';
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.TestLabCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const VERSION = 1;
    const scenarios = Object.freeze({
        disconnect_after_one: {
            label: 'Verbindungsabbruch nach einem Konto',
            error: 'Simulierter Verbindungsabbruch. Verbindung wiederherstellen und Aktion fortsetzen.',
            passes: 1
        },
        expired_session: {
            label: 'Abgelaufene Sitzung vor dem ersten Konto',
            error: 'Simulierte abgelaufene Sitzung (HTTP 401). Neu anmelden und Aktion fortsetzen.',
            passes: 0
        },
        rate_limit: {
            label: 'Ratenlimit vor dem ersten Konto',
            error: 'Simuliertes Ratenlimit (HTTP 429). Später erneut fortsetzen.',
            passes: 0
        },
        server_timeout: {
            label: 'Server-Zeitüberschreitung vor dem ersten Konto',
            error: 'Simulierte Server-Zeitüberschreitung. Server prüfen und Aktion fortsetzen.',
            passes: 0
        }
    });

    const idle = () => ({ version: VERSION, kind: '', remaining: 0 });
    function arm(kind) {
        if (!scenarios[kind]) throw new Error('Unbekanntes Testszenario');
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
});
