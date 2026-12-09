// Update-Hinweis der Desktop-App. Im Browser passiert nichts.
import { createUpdater } from './updater-core.js';
import { isDesktop, openExternal } from '../../shared/platform.js';
import { log } from '../../shared/log.js';
import { t } from '../../shared/i18n.js';

const RELEASES = 'https://github.com/kolkrabeofdoom/CTHULHU/releases/latest';

function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
}

export function initUpdater() {
    if (!isDesktop) return null;
    const bar = make('div', null, 'update-bar hidden');
    bar.setAttribute('role', 'status');
    const text = make('span');
    const install = make('button', t('updater.jetzt_installieren'), 'btn btn-primary btn-small');
    const manual = make('button', t('updater.download_seite'), 'btn btn-secondary btn-small');
    const later = make('button', t('updater.spaeter'), 'btn btn-secondary btn-small');
    for (const button of [install, manual, later]) button.type = 'button';
    bar.append(text, install, manual, later);
    document.querySelector('.app-header')?.after(bar);

    const show = view => {
        bar.classList.remove('hidden');
        install.hidden = view.state !== 'available';
        install.disabled = false;
        manual.hidden = view.state !== 'failed';
        later.hidden = !['available', 'failed', 'current', 'error'].includes(view.state);
        if (view.state === 'available') text.textContent = t('updater.version_verfuegbar', { version: view.version });
        if (view.state === 'downloading') text.textContent = view.percent === null
            ? t('updater.wird_geladen', { version: view.version })
            : t('updater.wird_geladen_prozent', { version: view.version, percent: view.percent });
        if (view.state === 'restarting') text.textContent = t('updater.startet_neu');
        if (view.state === 'current') text.textContent = t('updater.aktuell');
        if (view.state === 'error') text.textContent = t('updater.pruefung_fehlgeschlagen', { error: view.error });
        if (view.state === 'failed') {
            // Etwa bei .deb/.rpm-Installationen, die der Updater nicht ersetzen kann: dann die Download-Seite anbieten.
            text.textContent = t('updater.installation_fehlgeschlagen', { error: view.error });
            log(text.textContent, 'error');
        }
    };

    const updater = createUpdater({
        check: async () => (await import('@tauri-apps/plugin-updater')).check(),
        relaunch: async () => (await import('@tauri-apps/plugin-process')).relaunch(),
        show,
        // Unterbrochene Schutzcenter-Aufträge lassen sich nach dem Neustart abgleichen und fortsetzen.
        confirmInstall: version => confirm(t('updater.installieren_bestaetigen', { version }))
    });

    install.addEventListener('click', async () => {
        install.disabled = true;
        // Abgebrochene Bestätigung: install() liefert false ohne show(), also wieder freigeben.
        if (!await updater.install()) install.disabled = false;
    });
    manual.addEventListener('click', () => openExternal(RELEASES));
    later.addEventListener('click', () => bar.classList.add('hidden'));

    // Einmal kurz nach dem Start still prüfen; ohne Netz oder Update bleibt alles ruhig.
    setTimeout(() => updater.check({ quiet: true }), 3000);
    return updater;
}
