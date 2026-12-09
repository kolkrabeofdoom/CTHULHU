// Anmeldung, Abmeldung und Passwortanzeige.
import { switchTab } from '../../app/tabs.js';
import { loadSavedProfiles, saveProfileOnLogin } from './saved-profiles.js';
import { fetchAllBlocks } from '../blocklist/blocklist-loading.js';
import { fetchMyLists } from '../lists/list-loading.js';
import { apiFetch, getErrorMessage, refreshSessionTokens, resetRateLimits } from '../../shared/api.js';
import { loadActionHistory, renderActionHistory } from '../history/history.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { loadWhitelist } from '../../shared/whitelist-store.js';
import { secureSession } from '../../shared/platform.js';
import { forgetRememberedSession, persistRememberedSession } from '../../shared/session-persistence.js';
import { resetStores } from '../../shared/store.js';
import { t } from '../../shared/i18n.js';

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
    log(t('login.verbindung_getrennt'), 'system');
    // Refresh-Token serverseitig ungültig machen (best effort, blockiert die Abmeldung nicht)
    const endingSession = state.session;
    forgetRememberedSession();
    if (endingSession && endingSession.refreshJwt && endingSession.did !== 'did:plc:testuser123') {
        fetch(`${endingSession.serverUrl}/xrpc/com.atproto.server.deleteSession`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${endingSession.refreshJwt}` }
        }).catch(() => { /* offline oder Server weg: Token läuft ohnehin ab */ });
    }
    if (state.abortController) {
        state.abortController.abort();
    }
    // Kontobezogene Daten leeren, damit beim nächsten Konto nichts stehen bleibt.
    state.session = null;
    // Wartende Anfragen des alten Kontos beenden, seine Ratenlimits vergessen.
    resetRateLimits();
    state.blockedUsers = [];
    state.whitelist = new Set();
    state.myFollows = new Set();
    state.myFollowers = new Set();
    state.myFollowsRkeys = new Map();
    state.myFollowsLoaded = false;
    state.myFollowersLoaded = false;
    state.userLists = [];
    state.detailedProfilesMap = new Map();
    state.actionHistory = [];
    renderActionHistory();
    // Jeder Arbeitsbereich: Anfangszustand, Ansichten zeichnen sich leer neu.
    resetStores();
    
    DOM.targetIdentifierInput.value = '';
    DOM.ownDataStatusText.textContent = t('login.nicht_geladen');
    DOM.followerSearchInput.value = '';
    DOM.selectRelationshipFilter.value = 'all';
    DOM.followerListGrid.innerHTML = '';
    DOM.emptyFollowers.classList.remove('hidden');
    DOM.emptyFollowers.querySelector('p').textContent = t('login.gib_einen_ziel_account_ein');
    if (DOM.btnLoadMoreTarget) DOM.btnLoadMoreTarget.classList.add('hidden');
    if (DOM.btnLoadAllTarget) DOM.btnLoadAllTarget.classList.add('hidden');
    
    // Listen-Auswahlfelder zurücksetzen
    DOM.selectUserListsPrimary.innerHTML = html`<option value="" disabled selected>${t('login.listen_werden_geladen')}</option>`;
    DOM.selectUserListsSecondary.innerHTML = html`<option value="" disabled selected>${t('login.waehle_zweite_liste')}</option>`;
    if (DOM.blockerListSelect) {
        DOM.blockerListSelect.innerHTML = html`<option value="" disabled selected>${t('login.waehle_liste')}</option>`;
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
    DOM.chartContainer.innerHTML = html`<div class="info-text-small" style="color: var(--text-muted);">${t('login.keine_daten_zum_analysieren')}</div>`;
    
    // Clear list
    DOM.blockListGrid.innerHTML = '';
    
    // Gespeicherte Profile neu aus dem Speicher laden (der Testmodus zeigt nur Beispielprofile)
    // und das Widget neu zeichnen.
    loadSavedProfiles();
}
// --- LOGIN HANDLER ---
// Gemeinsamer Teil nach erfolgreicher Anmeldung oder wiederhergestellter Sitzung.
async function enterWorkspace(profileIdentifier = null) {
    const { serverUrl, did, handle } = state.session;

    try {
        const profileData = await apiFetch(`${serverUrl}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`);
        state.session.displayName = profileData.displayName || handle;
        state.session.avatar = profileData.avatar || '';
    } catch (profileError) {
        log(t('login.profilinformationen_konnten_nicht_vollst'), 'warning');
    }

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

    if (profileIdentifier) {
        saveProfileOnLogin(serverUrl, profileIdentifier, {
            did,
            displayName: state.session.displayName,
            avatar: state.session.avatar
        });
    }

    state.whitelist = loadWhitelist(did);
    // Verlauf dieses Kontos laden, bevor eine Aktion ihn ergänzen kann.
    await loadActionHistory();

    DOM.loginSection.classList.add('hidden');
    DOM.workspaceSection.classList.remove('hidden');

    await fetchAllBlocks();
    try {
        await fetchMyLists();
    } catch (listErr) {
        log(t('login.konnte_listen_nicht_laden', { error: getErrorMessage(listErr) }), 'warning');
    }
}

function setLoginBusy(busy) {
    DOM.btnLogin.disabled = busy;
    DOM.btnLogin.querySelector('span').classList.toggle('hidden', busy);
    DOM.btnLogin.querySelector('.spinner').classList.toggle('hidden', !busy);
}

function showLoginError(message) {
    DOM.loginError.textContent = message;
    DOM.loginError.classList.remove('hidden');
}

DOM.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    let serverUrl = DOM.serverUrlInput.value.trim() || 'https://bsky.social';
    if (!/^https?:\/\//i.test(serverUrl)) {
        serverUrl = 'https://' + serverUrl;
    }
    serverUrl = serverUrl.replace(/\/+$/, '');
    const identifier = DOM.identifierInput.value.trim();
    const password = DOM.passwordInput.value.trim();

    setLoginBusy(true);
    DOM.loginError.classList.add('hidden');
    log(t('login.verbinde_mit', { serverUrl }), 'system');

    try {
        state.abortController = new AbortController();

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
            displayName: sessionData.handle,
            avatar: '',
            remember: Boolean(secureSession.available && DOM.chkRememberSession?.checked)
        };

        DOM.passwordInput.value = '';
        log(t('login.erfolgreich_angemeldet_als', { handle: sessionData.handle }), 'success');
        if (state.session.remember) await persistRememberedSession();

        await enterWorkspace(identifier);
    } catch (err) {
        log(t('login.verbindungsfehler', { error: getErrorMessage(err) }), 'error');
        showLoginError(t('login.verbindung_fehlgeschlagen', { error: getErrorMessage(err) }));
    } finally {
        setLoginBusy(false);
        state.abortController = null;
    }
});

// Desktop-App: beim Start eine im Tresor gespeicherte Sitzung wieder aufnehmen.
export async function resumeStoredSession() {
    if (!secureSession.available) return false;
    let stored;
    try {
        stored = await secureSession.load();
    } catch (error) {
        log(t('login.gespeicherte_sitzung_konnte_nicht_gelese', { error }), 'warning');
        return false;
    }
    if (!stored) return false;

    log(t('login.stelle_gespeicherte_sitzung_fuer_wieder', { handle: stored.handle }), 'system');
    setLoginBusy(true);
    state.session = {
        serverUrl: stored.serverUrl,
        did: stored.did,
        handle: stored.handle,
        refreshJwt: stored.refreshJwt,
        accessJwt: null,
        displayName: stored.handle,
        avatar: '',
        remember: true
    };
    try {
        state.abortController = new AbortController();
        await refreshSessionTokens();
        log(t('login.wieder_angemeldet_als', { handle: stored.handle }), 'success');
        await enterWorkspace();
        return true;
    } catch (err) {
        state.session = null;
        DOM.serverUrlInput.value = stored.serverUrl;
        DOM.identifierInput.value = stored.handle;
        // Nur wenn der Server den Refresh-Token ablehnt (400/401), ist die Sitzung wirklich verloren.
        // Offline, Serverfehler oder Ratenlimit: im Tresor behalten, beim nächsten Start neu versuchen.
        if (err && (err.status === 400 || err.status === 401)) {
            await forgetRememberedSession();
            showLoginError(t('login.die_gespeicherte_sitzung_ist_abgelaufen'));
            log(t('login.gespeicherte_sitzung_nicht_mehr_gueltig', { error: getErrorMessage(err) }), 'warning');
        } else {
            showLoginError(t('login.gespeicherte_sitzung_derzeit_nicht_erneuerbar', { error: getErrorMessage(err) }));
            log(t('login.gespeicherte_sitzung_derzeit_nicht_erneuerbar', { error: getErrorMessage(err) }), 'warning');
        }
        return false;
    } finally {
        setLoginBusy(false);
        state.abortController = null;
    }
}