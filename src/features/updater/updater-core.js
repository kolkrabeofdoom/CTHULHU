// Ablauf der Update-Prüfung, ohne DOM und ohne Tauri; die Abhängigkeiten kommen von außen.
// So lässt sich jeder Pfad (kein Update, Fehler, Installation) im Test durchspielen.

/** Prozent aus den Fortschrittsereignissen des Updaters, oder null ohne bekannte Größe. */
export function progressTracker() {
    let total = 0, received = 0;
    return event => {
        if (event.event === 'Started') { total = event.data?.contentLength || 0; received = 0; }
        if (event.event === 'Progress') received += event.data?.chunkLength || 0;
        if (event.event === 'Finished') return 100;
        return total ? Math.min(100, Math.round(received / total * 100)) : null;
    };
}

/**
 * @param {object} deps
 * @param {() => Promise<null | { version: string, body?: string, downloadAndInstall(onEvent): Promise<void> }>} deps.check
 * @param {() => Promise<void>} deps.relaunch
 * @param {(view: object) => void} deps.show  Zustand für die Oberfläche
 * @param {(version: string) => boolean} deps.confirmInstall
 */
export function createUpdater({ check, relaunch, show, confirmInstall }) {
    let update = null, installing = false;
    return {
        async check({ quiet = true } = {}) {
            try {
                update = await check();
                if (!update) { if (!quiet) show({ state: 'current' }); return null; }
                show({ state: 'available', version: update.version, notes: update.body || '' });
                return update.version;
            } catch (error) {
                // Beim stillen Start-Check stört ein Netzfehler nicht; auf Nachfrage wird er gemeldet.
                if (!quiet) show({ state: 'error', error: String(error?.message || error) });
                return null;
            }
        },
        async install() {
            if (!update || installing) return false;
            if (!confirmInstall(update.version)) return false;
            installing = true;
            const percent = progressTracker();
            try {
                show({ state: 'downloading', version: update.version, percent: 0 });
                await update.downloadAndInstall(event => show({ state: 'downloading', version: update.version, percent: percent(event) }));
                show({ state: 'restarting', version: update.version });
                await relaunch();
                return true;
            } catch (error) {
                show({ state: 'failed', version: update.version, error: String(error?.message || error) });
                return false;
            } finally { installing = false; }
        }
    };
}
