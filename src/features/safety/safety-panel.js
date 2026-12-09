// Das Schutzcenter-Panel als gemeinsamer Einhängepunkt.
//
// Erweiterungen (Ablaufzeiten, Fehlerlabor) hängen sich in feste Steckplätze,
// statt das Panel per querySelector zu suchen. So hängt die Darstellung nicht
// mehr davon ab, in welcher Reihenfolge die Module geladen werden.
import { t } from '../../shared/i18n.js';

export const safetyPanel = document.createElement('section');
safetyPanel.className = 'safety-panel';
safetyPanel.setAttribute('aria-label', t('safety_ui.schutzcenter_und_massenaktionen'));

export const safetyPanelSlots = {
    timedMute: document.createElement('div'),
    testLab: document.createElement('div')
};
for (const slot of Object.values(safetyPanelSlots)) slot.className = 'safety-panel-slot';
