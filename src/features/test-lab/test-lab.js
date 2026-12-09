import { TestLabCore } from './test-lab-core.js';
import { safetyPanelSlots } from '../safety/safety-panel.js';

export const cthulhuTestLab = (() => {
    const STORAGE_KEY = 'cthulhu_test_lab_v1';
    const enabled = new URLSearchParams(location.search).get('test') === '1';
    const make = (tag, text, className) => {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        if (className) node.className = className;
        return node;
    };
    let status;
    function load() {
        try {
            const raw = sessionStorage.getItem(STORAGE_KEY);
            return TestLabCore.normalize(raw ? JSON.parse(raw) : null);
        } catch (_) { return TestLabCore.idle(); }
    }
    function save(value) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(TestLabCore.normalize(value)));
    }
    function describe(value) {
        const scenario = TestLabCore.normalize(value);
        if (!scenario.kind) return 'Kein Szenario aktiv.';
        const suffix = scenario.remaining ? ` Noch ${scenario.remaining} Konto wird vorher erfolgreich simuliert.` : ' Der nächste ausführbare Eintrag löst den Fehler aus.';
        return `Aktiv: ${TestLabCore.scenarios[scenario.kind].label}.${suffix}`;
    }
    function render(value = load()) { if (status) status.textContent = describe(value); }

    if (enabled) {
        const panel = make('details', null, 'test-lab-panel');
        panel.append(make('summary', 'Fehlerlabor · nur Testmodus'));
        panel.append(make('p', 'Das gewählte Szenario beeinflusst genau die nächste simulierte Massenaktion. Nach der kontrollierten Pause ist es verbraucht; „Abgleichen & fortsetzen“ führt den Auftrag anschließend normal zu Ende. Keine Bluesky-Aktion wird gesendet.'));
        const controls = make('div', null, 'test-lab-controls');
        const select = make('select');
        select.setAttribute('aria-label', 'Fehlerszenario wählen');
        for (const [value, scenario] of Object.entries(TestLabCore.scenarios)) {
            const option = make('option', scenario.label); option.value = value; select.append(option);
        }
        const arm = make('button', 'Für nächste Aktion aktivieren', 'btn btn-small btn-secondary'); arm.type = 'button';
        const disarm = make('button', 'Szenario deaktivieren', 'btn btn-small btn-secondary'); disarm.type = 'button';
        status = make('p', '', 'test-lab-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
        arm.addEventListener('click', () => {
            try { const next = TestLabCore.arm(select.value); save(next); render(next); }
            catch (error) { status.textContent = error.message; }
        });
        disarm.addEventListener('click', () => {
            try { const next = TestLabCore.idle(); save(next); render(next); }
            catch (error) { status.textContent = 'Szenario konnte nicht deaktiviert werden: ' + error.message; }
        });
        controls.append(select, arm, disarm); panel.append(controls, status);
        safetyPanelSlots.testLab.append(panel);
        render();
    }

    async function beforeItem(job) {
        if (!enabled || !job?.simulation) return;
        const result = TestLabCore.advance(load());
        try { save(result.next); } catch (error) { throw new Error('Fehlerlabor konnte seinen Zustand nicht speichern: ' + error.message); }
        render(result.next);
        if (result.error) throw new Error('[Fehlerlabor] ' + result.error);
    }
    return { beforeItem, getState: load };
})();
