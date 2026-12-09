// Anpassungen, die nur in der Desktop-App greifen.
import { isDesktop, onDownloadFinished, openExternal } from '../shared/platform.js';
import { log } from '../shared/log.js';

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
        openExternal(url.href).catch(error => log(`Link konnte nicht geöffnet werden: ${error}`, 'error'));
    });

    onDownloadFinished((success, path) => {
        if (success) log(`Datei gespeichert: ${path}`, 'success');
        else log('Speichern der Datei ist fehlgeschlagen.', 'error');
    });
}
