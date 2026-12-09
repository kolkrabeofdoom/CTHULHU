import { TestLabCore } from './test-lab-core.js';
import { safetyPanelSlots } from '../safety/safety-panel.js';
import { t } from '../../shared/i18n.js';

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
        if (!scenario.kind) return t('testlab_ui.kein_szenario_aktiv');
        const suffix = scenario.remaining ? ' ' + t('testlab_ui.noch_konto_wird_vorher_erfolgreich', { remaining: scenario.remaining }) : ' ' + t('testlab_ui.der_naechste_ausfuehrbare_eintrag_loest');
        return t('testlab_ui.aktiv', { label: TestLabCore.scenarios[scenario.kind].label, suffix });
    }
    function render(value = load()) { if (status) status.textContent = describe(value); }

    if (enabled) {
        const panel = make('details', null, 'test-lab-panel');
        panel.append(make('summary', t('testlab_ui.fehlerlabor_nur_testmodus')));
        panel.append(make('p', t('testlab_ui.das_gewaehlte_szenario_beeinflusst_genau')));
        const controls = make('div', null, 'test-lab-controls');
        const select = make('select');
        select.setAttribute('aria-label', t('testlab_ui.fehlerszenario_waehlen'));
        for (const [value, scenario] of Object.entries(TestLabCore.scenarios)) {
            const option = make('option', scenario.label); option.value = value; select.append(option);
        }
        const arm = make('button', t('testlab_ui.fuer_naechste_aktion_aktivieren'), 'btn btn-small btn-secondary'); arm.type = 'button';
        const disarm = make('button', t('testlab_ui.szenario_deaktivieren'), 'btn btn-small btn-secondary'); disarm.type = 'button';
        status = make('p', '', 'test-lab-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
        arm.addEventListener('click', () => {
            try { const next = TestLabCore.arm(select.value); save(next); render(next); }
            catch (error) { status.textContent = error.message; }
        });
        disarm.addEventListener('click', () => {
            try { const next = TestLabCore.idle(); save(next); render(next); }
            catch (error) { status.textContent = t('testlab_ui.szenario_konnte_nicht_deaktiviert_werden', { error: error.message }); }
        });
        controls.append(select, arm, disarm); panel.append(controls, status);
        safetyPanelSlots.testLab.append(panel);
        render();
    }

    async function beforeItem(job) {
        if (!enabled || !job?.simulation) return;
        const result = TestLabCore.advance(load());
        try { save(result.next); } catch (error) { throw new Error(t('testlab_ui.fehlerlabor_konnte_seinen_zustand_nicht', { error: error.message })); }
        render(result.next);
        if (result.error) throw new Error('[Fehlerlabor] ' + result.error);
    }
    return { beforeItem, getState: load };
})();
