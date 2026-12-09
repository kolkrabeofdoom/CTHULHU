// Gespeicherte Profile für den Schnellwechsel (ohne Passwörter).
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

const STORAGE_KEY = 'unblocker_saved_profiles';

// Testmodus (?test): Beispielprofile nur anzeigen, nie in den Speicher schreiben,
// sonst ersetzen sie die echten gespeicherten Profile.
let showingDemoProfiles = false;

export function showDemoProfiles(profiles) {
    showingDemoProfiles = true;
    state.savedProfiles = profiles;
    renderSavedProfilesWidget();
}

function storeSavedProfiles() {
    if (showingDemoProfiles) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.savedProfiles));
}

// Multi-Account Saved Profiles Logic
// Lädt die echten Profile aus dem Speicher (auch nach dem Testmodus).
export function loadSavedProfiles() {
    showingDemoProfiles = false;
    try {
        state.savedProfiles = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch (_) {
        state.savedProfiles = [];
    }
    // Ältere Versionen haben das App-Passwort im Klartext mitgespeichert.
    // Beim ersten Laden wird es entfernt; Handle und Server bleiben erhalten.
    if (state.savedProfiles.some(p => p && Object.prototype.hasOwnProperty.call(p, 'password'))) {
        state.savedProfiles = state.savedProfiles.map(({ password, ...rest }) => rest);
        try {
            storeSavedProfiles();
            log(t('profiles.gespeicherte_app_passwoerter_aus_aeltere'), 'warning');
        } catch (_) { /* Speicher nicht verfügbar: nichts zu tun */ }
    }
    renderSavedProfilesWidget();
}
export function renderSavedProfilesWidget() {
    const list = DOM.savedProfilesList;
    if (!list) return;
    
    if (state.savedProfiles.length === 0) {
        DOM.savedProfilesContainer.classList.add('hidden');
        return;
    }
    
    DOM.savedProfilesContainer.classList.remove('hidden');
    list.innerHTML = '';
    
    state.savedProfiles.forEach((profile, index) => {
        const item = document.createElement('div');
        item.className = 'saved-profile-item';
        
        const avatarSrc = profile.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" class="saved-profile-avatar" alt="Avatar">`
            : html`<div class="saved-profile-avatar avatar-placeholder" style="width:36px; height:36px; margin-bottom:6px;"></div>`;
            
        item.innerHTML = html`
            <button type="button" class="saved-profile-remove" title="Profil löschen" data-index="${index}">×</button>
            ${avatarEl}
            <div class="saved-profile-name">${profile.displayName}</div>
            <div class="saved-profile-handle">@${profile.handle}</div>
        `;
        
        item.addEventListener('click', (e) => {
            if (e.target.classList.contains('saved-profile-remove')) return;
            
            DOM.serverUrlInput.value = profile.serverUrl || 'https://bsky.social';
            DOM.identifierInput.value = profile.handle;
            DOM.passwordInput.value = '';
            DOM.passwordInput.focus();
        });
        
        item.querySelector('.saved-profile-remove').addEventListener('click', (e) => {
            e.stopPropagation();
            state.savedProfiles.splice(index, 1);
            storeSavedProfiles();
            renderSavedProfilesWidget();
        });
        
        list.appendChild(item);
    });
}
export function saveProfileOnLogin(serverUrl, handle, profileData) {
    const chkSave = document.getElementById('chk-save-profile');
    if (!chkSave || !chkSave.checked) return;
    
    const newProfile = {
        did: profileData.did,
        handle: handle,
        displayName: profileData.displayName || handle,
        avatar: profileData.avatar || '',
        serverUrl: serverUrl
    };
    
    state.savedProfiles = state.savedProfiles.filter(p => p.did !== newProfile.did);
    state.savedProfiles.unshift(newProfile);
    state.savedProfiles = state.savedProfiles.slice(0, 5); // Limit 5
    
    storeSavedProfiles();
    renderSavedProfilesWidget();
}