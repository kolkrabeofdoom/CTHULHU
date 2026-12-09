// Anmeldung, Abmeldung und Passwortanzeige.
import { switchTab } from '../../app/tabs.js';
import { renderSavedProfilesWidget, saveProfileOnLogin } from './saved-profiles.js';
import { fetchAllBlocks } from '../blocklist/blocklist.js';
import { fetchMyLists } from '../lists/lists.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { loadWhitelist } from '../../shared/whitelist-store.js';

// --- UI UPDATERS ---

// Toggle password visibility
DOM.togglePasswordBtn.addEventListener('click', () => {
    const isPassword = DOM.passwordInput.getAttribute('type') === 'password';
    DOM.passwordInput.setAttribute('type', isPassword ? 'text' : 'password');
    const icon = DOM.togglePasswordBtn.querySelector('svg');
    if (isPassword) {
        icon.innerHTML = html`<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>`;
    } else {
        icon.innerHTML = html`<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>`;
    }
});
// --- LOGGING OUT ---
DOM.btnLogout.addEventListener('click', logout);
function logout() {
    log('Verbindung getrennt.', 'system');
    // Refresh-Token serverseitig ungültig machen (best effort, blockiert die Abmeldung nicht)
    const endingSession = state.session;
    if (endingSession && endingSession.refreshJwt && endingSession.did !== 'did:plc:testuser123') {
        fetch(`${endingSession.serverUrl}/xrpc/com.atproto.server.deleteSession`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${endingSession.refreshJwt}` }
        }).catch(() => { /* offline oder Server weg: Token läuft ohnehin ab */ });
    }
    state.session = null;
    state.blockedUsers = [];
    state.whitelist = new Set();
    state.isProcessing = false;
    state.isPaused = false;
    if (state.abortController) {
        state.abortController.abort();
    }
    
    // Clear follower copier state
    state.myFollows = new Set();
    state.myFollowers = new Set();
    state.myFollowsLoaded = false;
    state.myFollowersLoaded = false;
    state.targetFollowers = [];
    state.targetCursor = '';
    state.isFetchingFollowers = false;
    state.followQueue = [];
    state.isFollowProcessing = false;
    state.isFollowPaused = false;
    
    DOM.targetIdentifierInput.value = '';
    DOM.ownDataStatusText.textContent = 'Nicht geladen';
    DOM.followerSearchInput.value = '';
    DOM.selectRelationshipFilter.value = 'all';
    DOM.followerListGrid.innerHTML = '';
    DOM.emptyFollowers.classList.remove('hidden');
    DOM.emptyFollowers.querySelector('p').textContent = 'Gib einen Ziel-Account ein und klicke auf "Follower laden".';
    if (DOM.btnLoadMoreTarget) DOM.btnLoadMoreTarget.classList.add('hidden');
    if (DOM.btnLoadAllTarget) DOM.btnLoadAllTarget.classList.add('hidden');
    
    // Clear lists state
    state.userLists = [];
    state.selectedListMembers = [];
    DOM.selectUserListsPrimary.innerHTML = html`<option value="" disabled selected>Listen werden geladen...</option>`;
    DOM.selectUserListsSecondary.innerHTML = html`<option value="" disabled selected>Wähle zweite Liste...</option>`;
    if (DOM.blockerListSelect) {
        DOM.blockerListSelect.innerHTML = html`<option value="" disabled selected>Wähle Liste...</option>`;
    }
    
    // Switch to blocklist tab by default for next login
    switchTab('blocklist');
    
    DOM.workspaceSection.classList.add('hidden');
    DOM.loginSection.classList.remove('hidden');
    DOM.finishedControls.classList.add('hidden');
    DOM.identifierInput.value = '';
    DOM.passwordInput.value = '';
    DOM.loginError.classList.add('hidden');
    
    // Clear analysis panel state
    DOM.analysisContent.classList.add('hidden');
    DOM.analysisArrow.style.transform = 'rotate(0deg)';
    DOM.chartContainer.innerHTML = html`<div class="info-text-small" style="color: var(--text-muted);">Keine Daten zum Analysieren geladen.</div>`;
    
    // Clear list
    DOM.blockListGrid.innerHTML = '';
    
    // Refresh saved profiles widget visibility
    renderSavedProfilesWidget();
}
// --- LOGIN HANDLER ---
DOM.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    let serverUrl = DOM.serverUrlInput.value.trim() || 'https://bsky.social';
    if (!/^https?:\/\//i.test(serverUrl)) {
        serverUrl = 'https://' + serverUrl;
    }
    const identifier = DOM.identifierInput.value.trim();
    const password = DOM.passwordInput.value.trim();
    
    DOM.btnLogin.disabled = true;
    DOM.btnLogin.querySelector('span').classList.add('hidden');
    DOM.btnLogin.querySelector('.spinner').classList.remove('hidden');
    DOM.loginError.classList.add('hidden');
    
    log(`Verbinde mit ${serverUrl}...`, 'system');
    
    try {
        state.abortController = new AbortController();
        
        // 1. Create Session
        const sessionData = await apiFetch(`${serverUrl}/xrpc/com.atproto.server.createSession`, {
            method: 'POST',
            body: JSON.stringify({ identifier, password })
        });
        
        state.session = {
            serverUrl,
            did: sessionData.did,
            accessJwt: sessionData.accessJwt,
            refreshJwt: sessionData.refreshJwt,
            handle: sessionData.handle,
            displayName: sessionData.handle, // Fallback
            avatar: ''
        };
        
        DOM.passwordInput.value = '';
        log(`Erfolgreich angemeldet als ${sessionData.handle}`, 'success');
        
        // 2. Load User Profile details (for avatar/name in header)
        try {
            const profileData = await apiFetch(`${serverUrl}/xrpc/app.bsky.actor.getProfile?actor=${sessionData.did}`);
            state.session.displayName = profileData.displayName || sessionData.handle;
            state.session.avatar = profileData.avatar || '';
        } catch (profileError) {
            log('Profilinformationen konnten nicht vollständig geladen werden, verwende Standardwerte.', 'warning');
        }
        
        // Update user profile card
        DOM.userDisplayName.textContent = state.session.displayName;
        DOM.userHandle.textContent = `@${state.session.handle}`;
        if (state.session.avatar) {
            DOM.userAvatar.src = state.session.avatar;
            DOM.userAvatar.classList.remove('hidden');
            DOM.userAvatarPlaceholder.classList.add('hidden');
        } else {
            DOM.userAvatar.classList.add('hidden');
            DOM.userAvatarPlaceholder.classList.remove('hidden');
        }
        
        // Save profile locally if selected
        saveProfileOnLogin(serverUrl, identifier, {
            did: sessionData.did,
            displayName: state.session.displayName,
            avatar: state.session.avatar
        });

        state.whitelist = loadWhitelist(sessionData.did);
        
        // Switch section
        DOM.loginSection.classList.add('hidden');
        DOM.workspaceSection.classList.remove('hidden');
        
        // Load Blocklist & User Lists
        await fetchAllBlocks();
        try {
            await fetchMyLists();
        } catch (listErr) {
            log(`Konnte Listen nicht laden: ${getErrorMessage(listErr)}`, 'warning');
        }
        
    } catch (err) {
        log(`Verbindungsfehler: ${getErrorMessage(err)}`, 'error');
        DOM.loginError.textContent = `Verbindung fehlgeschlagen: ${getErrorMessage(err)}`;
        DOM.loginError.classList.remove('hidden');
    } finally {
        DOM.btnLogin.disabled = false;
        DOM.btnLogin.querySelector('span').classList.remove('hidden');
        DOM.btnLogin.querySelector('.spinner').classList.add('hidden');
        state.abortController = null;
    }
});