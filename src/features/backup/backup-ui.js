// „Daten sichern & übernehmen“ auf dem Anmeldebildschirm.
// Damit ziehen Whitelist, Verlauf & Co. aus der Browser-Version in die Desktop-App um.
import { collectAll, combinedStorage, parse, plan, restoreAll } from './backup-core.js';
import { loadSavedProfiles } from '../auth/saved-profiles.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { isDesktop } from '../../shared/platform.js';
import { kv } from '../../shared/kv-store.js';
import { t } from '../../shared/i18n.js';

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
    panel.append(make('summary', isDesktop ? t('backup_ui.daten_aus_der_browser_version') : t('backup_ui.lokale_daten_sichern_uebernehmen')));
    panel.append(make('p', t('backup_ui.whitelist_verlauf_manuelle_bewertungen_w'), 'info-text-small'));

    const status = make('p', '', 'info-text-small');
    status.setAttribute('role', 'status');
    const controls = make('div', null, 'backup-controls');
    const exportButton = make('button', t('backup_ui.sicherung_speichern'), 'btn btn-secondary btn-small');
    exportButton.type = 'button';
    const importButton = make('button', t('backup_ui.sicherung_einlesen'), 'btn btn-secondary btn-small');
    importButton.type = 'button';
    const fileInput = make('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.hidden = true;

    exportButton.addEventListener('click', async () => {
        try {
            const backup = await collectAll(localStorage, kv);
            const count = Object.keys(backup.entries).length;
            if (!count) { status.textContent = t('backup_ui.es_gibt_noch_keine_lokalen'); return; }
            download(`cthulhu-sicherung-${backup.createdAt.slice(0, 10)}.json`, JSON.stringify(backup, null, 2));
            status.textContent = t('backup_ui.eintraege_gesichert', { count });
            log(t('backup_ui.lokale_daten_gesichert_eintraege', { count }), 'success');
        } catch (error) {
            status.textContent = t('backup_ui.sicherung_fehlgeschlagen', { error: error.message });
        }
    });

    importButton.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!file) return;
        try {
            const { entries, skipped, createdAt } = parse(await file.text());
            const preview = plan(await combinedStorage(localStorage, kv), entries);
            const changes = preview.added.length + preview.overwritten.length;
            if (!changes) { status.textContent = t('backup_ui.alle_daten_aus_der_sicherung'); return; }
            const when = createdAt ? ' ' + t('backup_ui.vom', { date: new Date(createdAt).toLocaleString(t.locale) }) : '';
            const question = t('backup_ui.sicherung_uebernehmen_neue_eintraege_vor', { when, count: preview.added.length, count2: preview.overwritten.length, count3: preview.unchanged.length });
            if (!confirm(question)) { status.textContent = t('backup_ui.uebernahme_abgebrochen'); return; }
            await restoreAll(localStorage, kv, entries);
            loadSavedProfiles();
            status.textContent = t('backup_ui.eintraege_uebernommen_sie_gelten_ab', { changes, skipped: skipped.length ? t('backup_ui.unbekannte_uebersprungen', { count: skipped.length }) : '' });
            log(t('backup_ui.sicherung_uebernommen_neu_ersetzt', { count: preview.added.length, count2: preview.overwritten.length }), 'success');
        } catch (error) {
            status.textContent = error.message;
            log(t('backup_ui.sicherung_konnte_nicht_uebernommen_werde', { error: error.message }), 'error');
        }
    });

    controls.append(exportButton, importButton, fileInput);
    panel.append(controls, status);
    DOM.loginSection.append(panel);
}
