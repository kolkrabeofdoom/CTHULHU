// „Angemeldet bleiben“ in der Desktop-App: Refresh-Token im Tresor halten.
import { log } from './log.js';
import { secureSession } from './platform.js';
import { state } from './state.js';

export async function persistRememberedSession() {
    const session = state.session;
    if (!session || !session.remember || !secureSession.available || !session.refreshJwt) return;
    try {
        await secureSession.save(session);
    } catch (error) {
        log(`Sitzung konnte nicht im Tresor des Betriebssystems gespeichert werden: ${error}`, 'warning');
    }
}

export async function forgetRememberedSession() {
    if (!secureSession.available) return;
    try {
        await secureSession.clear();
    } catch (error) {
        log(`Gespeicherte Sitzung konnte nicht entfernt werden: ${error}`, 'warning');
    }
}
