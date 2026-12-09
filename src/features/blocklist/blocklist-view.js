// Block-Entferner: Zähler, Kartenliste und Kartenzustand.
import { toggleWhitelist } from '../whitelist/whitelist.js';
import { blocklistState, blockTime, isPhantomBlock } from './blocklist-state.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { state } from '../../shared/state.js';
import { onStoresReset } from '../../shared/store.js';
import { t } from '../../shared/i18n.js';

// Update global stats display
export function updateStats() {
    blocklistState.stats.total = state.blockedUsers.length;
    blocklistState.stats.selected = state.blockedUsers.filter(u => u.selected && u.status !== 'unblocked').length;
    blocklistState.stats.success = state.blockedUsers.filter(u => u.status === 'unblocked').length;
    blocklistState.stats.error = state.blockedUsers.filter(u => u.status === 'error').length;
    
    DOM.statTotal.textContent = blocklistState.stats.total;
    DOM.statSelected.textContent = blocklistState.stats.selected;
    DOM.statSuccess.textContent = blocklistState.stats.success;
    DOM.statError.textContent = blocklistState.stats.error;
    
    // Update progress bar
    if (blocklistState.isProcessing) {
        const processed = blocklistState.stats.success + blocklistState.stats.error;
        const totalToProcess = processed + blocklistState.queue.length;
        const percentage = totalToProcess > 0 ? (processed / totalToProcess) * 100 : 0;
        
        DOM.progressBar.style.width = `${percentage}%`;
        DOM.progressText.textContent = t('bl_view.verarbeitet', { processed, totalToProcess, round: Math.round(percentage) });
    }
}
// Render the block list grid
export function renderBlocklist() {
    const query = DOM.searchInput.value.toLowerCase().trim();
    const showOnlyInactive = DOM.chkFilterInactive.checked;
    DOM.blockListGrid.innerHTML = '';
    
    const filtered = state.blockedUsers.filter(user => {
        const handleMatch = user.handle.toLowerCase().includes(query);
        const nameMatch = (user.displayName || '').toLowerCase().includes(query);
        if (!(handleMatch || nameMatch)) return false;
        
        if (showOnlyInactive) {
            const isInvalid = user.handle === 'handle.invalid' || !user.displayName || user.handle.toLowerCase().includes('invalid');
            return isInvalid;
        }
        return true;
    });
    
    // Sort blocklist
    const sortVal = DOM.selectSort.value;
    filtered.sort((a, b) => {
        if (sortVal === 'date-desc') {
            const dateA = blockTime(a) ? new Date(blockTime(a)) : new Date(0);
            const dateB = blockTime(b) ? new Date(blockTime(b)) : new Date(0);
            return dateB - dateA;
        } else if (sortVal === 'date-asc') {
            const dateA = blockTime(a) ? new Date(blockTime(a)) : new Date(0);
            const dateB = blockTime(b) ? new Date(blockTime(b)) : new Date(0);
            return dateA - dateB;
        } else if (sortVal === 'name-asc') {
            const nameA = (a.displayName || a.handle).toLowerCase();
            const nameB = (b.displayName || b.handle).toLowerCase();
            return nameA.localeCompare(nameB);
        } else if (sortVal === 'name-desc') {
            const nameA = (a.displayName || a.handle).toLowerCase();
            const nameB = (b.displayName || b.handle).toLowerCase();
            return nameB.localeCompare(nameA);
        }
        return 0;
    });
    
    DOM.visibleCountBadge.textContent = `${filtered.length} von ${state.blockedUsers.length} geladen`;
    
    if (filtered.length === 0) {
        DOM.blockListGrid.classList.add('hidden');
        if (state.blockedUsers.length > 0) {
            // Searched but no results
            DOM.emptyBlocks.classList.remove('hidden');
            DOM.emptyBlocks.querySelector('p').textContent = t('bl_view.keine_konten_entsprechen_deiner_suche');
        } else {
            // Truly empty blocklist
            DOM.emptyBlocks.classList.remove('hidden');
            DOM.emptyBlocks.querySelector('p').textContent = t('bl_view.keine_blockierten_konten_gefunden');
        }
        return;
    }
    
    DOM.emptyBlocks.classList.add('hidden');
    DOM.blockListGrid.classList.remove('hidden');
    
    filtered.forEach(user => {
        const isPhantom = isPhantomBlock(user);
        const isWhitelisted = state.whitelist && state.whitelist.has(user.did);
        const card = document.createElement('div');
        card.className = `block-item fade-in ${user.status} ${isPhantom ? 'phantom' : ''} ${isWhitelisted ? 'whitelisted' : ''}`;
        card.id = `block-card-${user.did.replace(':', '_')}`;
        
        // Selection is reviewed against the action-specific policy in the shared preview.
        const isInteractive = user.status === 'blocked' && !blocklistState.isProcessing;
        const disabledAttr = isInteractive ? '' : 'disabled';
        
        let statusLabel = t('bl_view.blockiert');
        let badgeClass = 'block-status-badge';
        if (user.status === 'processing') statusLabel = t('bl_view.loest');
        if (user.status === 'unblocked') statusLabel = t('bl_view.entfernt');
        if (user.status === 'error') statusLabel = t('bl_view.fehler');
        if (user.status === 'blocked') {
            if (isWhitelisted) {
                statusLabel = t('bl_view.geschuetzt');
                badgeClass = 'block-status-badge protected';
            } else if (isPhantom) {
                statusLabel = t('bl_view.phantom');
                badgeClass = 'block-status-badge phantom';
            }
        }
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        const blockDate = blockTime(user) ? new Date(blockTime(user)).toLocaleString(t.locale, {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }) : t('bl_view.unbekannt');
            
        card.innerHTML = html`
            <label class="checkbox-container">
                <input type="checkbox" ${user.selected ? 'checked' : ''} ${disabledAttr} data-did="${user.did}">
                <span class="checkmark"></span>
            </label>
            ${avatarEl}
            <div class="block-user-details">
                <div class="block-name" title="${user.displayName || user.handle}">${user.displayName || user.handle}</div>
                <div class="block-handle">
                    <a href="https://bsky.app/profile/${user.handle}" target="_blank" rel="noopener noreferrer">@${user.handle}</a>
                </div>
                <div class="block-date" style="font-size: 0.7rem; color: var(--text-muted); margin-top: 2px;">${t('bl_view.blockiert_am', { date: blockDate })}</div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
                <button type="button" class="btn-whitelist-toggle ${isWhitelisted ? 'active' : ''}" data-did="${user.did}" title="${isWhitelisted ? t('bl_view.schutz_aufheben_whitelist') : t('bl_view.schutz_aktivieren_whitelist')}" ${blocklistState.isProcessing ? 'disabled' : ''}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="${isWhitelisted ? '#60a5fa' : 'none'}" stroke="${isWhitelisted ? '#60a5fa' : 'currentColor'}" stroke-width="2" style="vertical-align: middle;">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                    </svg>
                </button>
                <span class="${badgeClass}">${statusLabel}</span>
            </div>
        `;
        
        // Event listener for checkbox
        const checkbox = card.querySelector('input[type="checkbox"]');
        if (isInteractive) {
            checkbox.addEventListener('change', (e) => {
                user.selected = e.target.checked;
                updateStats();
            });
        }

        // Event listener for whitelist toggle
        const whitelistToggleBtn = card.querySelector('.btn-whitelist-toggle');
        if (whitelistToggleBtn) {
            whitelistToggleBtn.addEventListener('click', () => {
                if (blocklistState.isProcessing) return;
                toggleWhitelist(user.did, user.handle);
            });
        }
        
        DOM.blockListGrid.appendChild(card);
    });
}
// Handle action buttons disabled state
export function setActionButtonsDisabled(disabled) {
    DOM.btnSelectAll.disabled = disabled;
    DOM.btnSelect24h.disabled = disabled;
    DOM.btnSelect48h.disabled = disabled;
    DOM.btnSelectPhantoms.disabled = disabled || !blocklistState.repoComplete;
    DOM.btnSelectCustom.disabled = disabled;
    DOM.inputCustomTime.disabled = disabled;
    DOM.selectCustomUnit.disabled = disabled;
    DOM.btnDeselectAll.disabled = disabled;
    DOM.btnUnblockSelected.disabled = disabled;
    DOM.btnUnblockAll.disabled = disabled;
    DOM.btnMuteSelected.disabled = disabled;
    DOM.btnCleanInactives.disabled = disabled;
    DOM.searchInput.disabled = disabled;
    DOM.selectSort.disabled = disabled;
    DOM.chkFilterInactive.disabled = disabled;
    DOM.btnRescan.disabled = disabled;
    DOM.btnExportJson.disabled = disabled;
    DOM.btnExportCsv.disabled = disabled;
    DOM.btnImportJson.disabled = disabled;
    DOM.btnExportList.disabled = disabled;
    DOM.btnImportList.disabled = disabled;
    DOM.chkDryRun.disabled = disabled;
    
    // Also disable individual checkboxes in DOM
    const checkboxes = DOM.blockListGrid.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(cb => cb.disabled = disabled);
}
// Fetch all existing block rkeys in the repo to identify phantom blocks

export function updateUserCardUI(user) {
    const safeId = user.did.replace(':', '_');
    const card = document.getElementById(`block-card-${safeId}`);
    if (card) {
        const isPhantom = isPhantomBlock(user);
        card.className = `block-item fade-in ${user.status} ${isPhantom ? 'phantom' : ''}`;
        
        const badge = card.querySelector('.block-status-badge');
        if (badge) {
            let statusLabel = t('bl_view.blockiert');
            badge.className = 'block-status-badge';
            if (user.status === 'processing') statusLabel = t('bl_view.loest');
            if (user.status === 'unblocked') statusLabel = t('bl_view.entfernt');
            if (user.status === 'error') statusLabel = t('bl_view.fehler');
            if (user.status === 'blocked' && isPhantom) {
                statusLabel = t('bl_view.phantom');
                badge.className = 'block-status-badge phantom';
            }
            badge.textContent = statusLabel;
        }
        
        const checkbox = card.querySelector('input[type="checkbox"]');
        if (checkbox) {
            checkbox.checked = user.selected;
            checkbox.disabled = !(!blocklistState.isProcessing && user.status === 'blocked');
        }
    }
}

// Nach dem Abmelden Zähler auf null setzen.
onStoresReset(() => updateStats());
