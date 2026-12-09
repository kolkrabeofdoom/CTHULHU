// „Angemeldet bleiben“ in der Desktop-App: Refresh-Token im Tresor halten.
import { log } from './log.js';
import { secureSession } from './platform.js';
import { state } from './state.js';
import { t } from './i18n.js';

export async function persistRememberedSession() {
    const session = state.session;
    if (!session || !session.remember || !secureSession.available || !session.refreshJwt) return;
    try {
        await secureSession.save(session);
    } catch (error) {
        log(t('session.sitzung_konnte_nicht_im_tresor', { error }), 'warning');
    }
}

export async function forgetRememberedSession() {
    if (!secureSession.available) return;
    try {
        await secureSession.clear();
    } catch (error) {
        log(t('session.gespeicherte_sitzung_konnte_nicht_entfer', { error }), 'warning');
    }
}
