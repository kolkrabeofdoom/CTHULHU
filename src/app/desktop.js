// Anpassungen, die nur in der Desktop-App greifen.
import { isDesktop, onDownloadFinished, openExternal } from '../shared/platform.js';
import { log } from '../shared/log.js';
import { t } from '../shared/i18n.js';

export function initDesktop() {
    if (!isDesktop) return;
    document.documentElement.classList.add('is-desktop');
    document.getElementById('remember-session-group')?.classList.remove('hidden');

    // Externe Links (Bluesky-Profile, Projektseite) im Standardbrowser öffnen statt im App-Fenster.
    document.addEventListener('click', event => {
        const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
        if (!link) return;
        const url = new URL(link.href, window.location.href);
        if (url.origin === window.location.origin) return;
        event.preventDefault();
        openExternal(url.href).catch(error => log(t('desktop.link_konnte_nicht_geoeffnet_werden', { error }), 'error'));
    });

    onDownloadFinished((success, path) => {
        if (success) log(t('desktop.datei_gespeichert', { path }), 'success');
        else log(t('desktop.speichern_der_datei_ist_fehlgeschlagen'), 'error');
    });
}
