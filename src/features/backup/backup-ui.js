// „Daten sichern & übernehmen“ auf dem Anmeldebildschirm.
// Damit ziehen Whitelist, Verlauf & Co. aus der Browser-Version in die Desktop-App um.
import { collect, parse, plan, restore } from './backup-core.js';
import { loadSavedProfiles } from '../auth/saved-profiles.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { isDesktop } from '../../shared/platform.js';

function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function download(filename, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = make('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function initBackupPanel() {
    const panel = make('details', null, 'backup-panel');
    panel.append(make('summary', isDesktop ? 'Daten aus der Browser-Version übernehmen' : 'Lokale Daten sichern & übernehmen'));
    panel.append(make('p', 'Whitelist, Verlauf, manuelle Bewertungen, Warteschlangen, Listen-Snapshots, Ablaufzeiten, Ansicht und gespeicherte Profile lassen sich als Datei sichern und an anderer Stelle wieder einlesen – zum Beispiel beim Umzug von der Browser- in die Desktop-Version. Passwörter und Sitzungen sind nie enthalten.', 'info-text-small'));

    const status = make('p', '', 'info-text-small');
    status.setAttribute('role', 'status');
    const controls = make('div', null, 'backup-controls');
    const exportButton = make('button', 'Sicherung speichern', 'btn btn-secondary btn-small');
    exportButton.type = 'button';
    const importButton = make('button', 'Sicherung einlesen', 'btn btn-secondary btn-small');
    importButton.type = 'button';
    const fileInput = make('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.hidden = true;

    exportButton.addEventListener('click', () => {
        try {
            const backup = collect(localStorage);
            const count = Object.keys(backup.entries).length;
            if (!count) { status.textContent = 'Es gibt noch keine lokalen Daten zum Sichern.'; return; }
            download(`cthulhu-sicherung-${backup.createdAt.slice(0, 10)}.json`, JSON.stringify(backup, null, 2));
            status.textContent = `${count} Einträge gesichert.`;
            log(`Lokale Daten gesichert (${count} Einträge).`, 'success');
        } catch (error) {
            status.textContent = 'Sicherung fehlgeschlagen: ' + error.message;
        }
    });

    importButton.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!file) return;
        try {
            const { entries, skipped, createdAt } = parse(await file.text());
            const preview = plan(localStorage, entries);
            const changes = preview.added.length + preview.overwritten.length;
            if (!changes) { status.textContent = 'Alle Daten aus der Sicherung sind bereits vorhanden.'; return; }
            const when = createdAt ? ` vom ${new Date(createdAt).toLocaleString('de-DE')}` : '';
            const question = `Sicherung${when} übernehmen?\n\n${preview.added.length} neue Einträge\n${preview.overwritten.length} vorhandene Einträge werden ersetzt\n${preview.unchanged.length} unverändert`;
            if (!confirm(question)) { status.textContent = 'Übernahme abgebrochen.'; return; }
            restore(localStorage, entries);
            loadSavedProfiles();
            status.textContent = `${changes} Einträge übernommen${skipped.length ? `, ${skipped.length} unbekannte übersprungen` : ''}. Sie gelten ab der nächsten Anmeldung.`;
            log(`Sicherung übernommen: ${preview.added.length} neu, ${preview.overwritten.length} ersetzt.`, 'success');
        } catch (error) {
            status.textContent = error.message;
            log(`Sicherung konnte nicht übernommen werden: ${error.message}`, 'error');
        }
    });

    controls.append(exportButton, importButton, fileInput);
    panel.append(controls, status);
    DOM.loginSection.append(panel);
}
