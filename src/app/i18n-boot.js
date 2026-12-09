// Sprache der Oberfläche: wird als erstes Modul geladen, damit alle anderen
// Module die Bedienelemente bereits in der gewählten Sprache vorfinden.
import { language, LANGUAGES, setLanguage, t, translatePage } from '../shared/i18n.js';
import { state } from '../shared/state.js';

translatePage();

const wrapper = document.createElement('label');
wrapper.className = 'language-switch';
const caption = document.createElement('span');
caption.textContent = t('i18n.label');
const select = document.createElement('select');
select.id = 'language-select';
select.title = t('i18n.reload_hint');
for (const { code, label } of LANGUAGES) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = label;
    option.lang = code;
    select.append(option);
}
select.value = language;
select.addEventListener('change', () => {
    // Ohne Anmeldung geht beim Neuladen nichts verloren; sonst vorher fragen.
    if (state.session && !window.confirm(t('i18n.reload_confirm'))) {
        select.value = language;
        return;
    }
    setLanguage(select.value);
});
wrapper.append(caption, select);
document.querySelector('.app-header')?.append(wrapper);
