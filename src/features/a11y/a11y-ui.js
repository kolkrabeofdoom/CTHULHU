import { A11yCore } from './a11y-core.js';
import { t } from '../../shared/i18n.js';

export const accessibilityUI = (() => {
    const STORAGE_KEY = 'cthulhu_accessibility_v1';
    const make = (tag, text, className) => {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        if (className) node.className = className;
        return node;
    };
    const systemMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let hasSavedPreferences = localStorage.getItem(STORAGE_KEY) !== null;

    function load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return A11yCore.normalize(raw ? JSON.parse(raw) : null, systemMotion?.matches);
        } catch (_) {
            return A11yCore.normalize(null, systemMotion?.matches);
        }
    }

    let preferences = load();
    function apply() {
        const root = document.documentElement;
        document.body.classList.toggle('a11y-calm', preferences.calm);
        document.body.classList.toggle('a11y-contrast', preferences.highContrast);
        document.body.classList.toggle('a11y-reduced-motion', preferences.reduceMotion);
        document.body.classList.toggle('a11y-compact', preferences.compact);
        root.style.fontSize = preferences.textScale + '%';
    }

    const section = make('section', null, 'a11y-settings');
    section.setAttribute('aria-label', t('a11y.ansicht_und_barrierefreiheit'));
    const details = make('details');
    details.id = 'a11y-settings-panel';
    details.append(make('summary', t('a11y.ansicht_barrierefreiheit')));
    const intro = make('p', t('a11y.passe_bewegung_kontrast_textgroesse_und'));
    const controls = make('div', null, 'a11y-controls');
    const status = make('p', '', 'a11y-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    details.append(intro, controls, status);
    section.append(details);
    document.querySelector('.app-content')?.prepend(section);

    function save(next) {
        preferences = A11yCore.normalize(next);
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
            hasSavedPreferences = true;
            apply();
            status.textContent = t('a11y.ansicht_gespeichert');
        } catch (error) {
            status.textContent = t('a11y.ansicht_konnte_nicht_gespeichert_werden', { error: error.message });
        }
    }

    function checkbox(field, label, help) {
        const row = make('label', null, 'a11y-option');
        const input = make('input');
        input.type = 'checkbox';
        input.checked = preferences[field];
        const text = make('span');
        text.append(make('strong', label), make('small', help));
        row.append(input, text);
        input.addEventListener('change', () => save({ ...preferences, [field]: input.checked }));
        controls.append(row);
    }

    checkbox('calm', t('a11y.ruhige_ansicht'), t('a11y.reduziert_dekoration_leuchteffekte_und_v'));
    checkbox('highContrast', t('a11y.hoher_kontrast'), t('a11y.verstaerkt_text_flaechen_rahmen_und'));
    checkbox('reduceMotion', t('a11y.bewegung_reduzieren'), t('a11y.schaltet_animationen_und_weiche_uebergae'));
    checkbox('compact', t('a11y.kompakte_kontolisten'), t('a11y.zeigt_grosse_kartenverzeichnisse_platzsp'));

    const scaleLabel = make('label', null, 'a11y-scale');
    scaleLabel.append(make('span', t('a11y.textgroesse')));
    const scale = make('select');
    scale.setAttribute('aria-label', t('a11y.textgroesse'));
    for (const value of A11yCore.TEXT_SCALES) {
        const option = make('option', value + ' %');
        option.value = String(value);
        option.selected = value === preferences.textScale;
        scale.append(option);
    }
    scale.addEventListener('change', () => save({ ...preferences, textScale: Number(scale.value) }));
    scaleLabel.append(scale);
    controls.append(scaleLabel);

    function syncTabs() {
        const tablist = document.querySelector('.workspace-tabs');
        if (!tablist) return;
        tablist.setAttribute('role', 'tablist');
        tablist.setAttribute('aria-label', t('a11y.arbeitsbereiche'));
        const tabs = [...tablist.querySelectorAll('.tab-btn[data-tab]')];
        for (const tab of tabs) {
            const active = tab.classList.contains('active');
            const panel = document.getElementById(tab.dataset.tab);
            tab.setAttribute('role', 'tab');
            tab.setAttribute('aria-selected', String(active));
            tab.setAttribute('aria-controls', tab.dataset.tab);
            tab.tabIndex = active ? 0 : -1;
            if (panel) {
                panel.setAttribute('role', 'tabpanel');
                panel.setAttribute('aria-labelledby', tab.id);
                panel.tabIndex = 0;
            }
        }
    }

    const tablist = document.querySelector('.workspace-tabs');
    tablist?.addEventListener('click', () => queueMicrotask(syncTabs));
    tablist?.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        const tabs = [...tablist.querySelectorAll('.tab-btn[data-tab]')];
        const current = tabs.indexOf(document.activeElement);
        if (current < 0) return;
        event.preventDefault();
        const next = tabs[A11yCore.nextTabIndex(tabs.length, current, event.key)];
        next?.click();
        next?.focus();
        syncTabs();
    });

    function enhanceDynamicContent(root = document) {
        for (const grid of root.querySelectorAll?.('.block-grid, .ghost-grid') || []) {
            grid.setAttribute('role', 'list');
            if (!grid.getAttribute('aria-label')) grid.setAttribute('aria-label', t('a11y.konten'));
            for (const child of grid.children) child.setAttribute('role', 'listitem');
        }
        for (const node of root.querySelectorAll?.('.progress-text, [id$="-progress-text"]') || []) {
            node.setAttribute('role', 'status');
            node.setAttribute('aria-live', 'polite');
        }
    }

    const contentObserver = new MutationObserver(records => {
        for (const record of records) {
            for (const node of record.addedNodes) {
                if (!(node instanceof Element)) continue;
                if (node.matches('.block-grid, .ghost-grid')) enhanceDynamicContent(node.parentElement || document);
                else if (node.parentElement?.matches('.block-grid, .ghost-grid')) node.setAttribute('role', 'listitem');
                enhanceDynamicContent(node);
            }
        }
    });
    contentObserver.observe(document.querySelector('.app-content') || document.body, { childList: true, subtree: true });

    const terminal = document.getElementById('log-terminal');
    terminal?.setAttribute('role', 'log');
    terminal?.setAttribute('aria-live', 'polite');
    terminal?.setAttribute('aria-relevant', 'additions');
    syncTabs();
    enhanceDynamicContent();
    apply();

    systemMotion?.addEventListener?.('change', event => {
        if (!hasSavedPreferences) {
            preferences = A11yCore.normalize({ ...preferences, reduceMotion: event.matches });
            apply();
            const motionInput = controls.querySelectorAll('input[type="checkbox"]')[2];
            if (motionInput) motionInput.checked = preferences.reduceMotion;
        }
    });

    return { apply, getPreferences: () => ({ ...preferences }), syncTabs };
})();
