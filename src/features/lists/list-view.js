// Listen-Manager: Mitgliederliste und Zähler anzeigen.
import { listsState } from './lists-state.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { state } from '../../shared/state.js';
import { onStoresReset } from '../../shared/store.js';
import { t } from '../../shared/i18n.js';

export function updateListsStats() {
    DOM.statListsMembersCount.textContent = listsState.members.length;
    DOM.statListsSelected.textContent = listsState.members.filter(m => m.selected).length;
}
export function renderListMembers() {
    DOM.listsListGrid.innerHTML = '';
    DOM.listsVisibleCountBadge.textContent = `${listsState.members.length} geladen`;
    
    if (listsState.members.length === 0) {
        DOM.listsListGrid.classList.add('hidden');
        DOM.emptyLists.classList.remove('hidden');
        if (DOM.listsBatchControls) DOM.listsBatchControls.classList.add('hidden');
        return;
    }
    
    DOM.emptyLists.classList.add('hidden');
    DOM.listsListGrid.classList.remove('hidden');
    if (DOM.listsBatchControls) DOM.listsBatchControls.classList.remove('hidden');
    
    const hasProtected = listsState.members.some(m => m.isProtected);
    if (DOM.listsProtectionWarning) {
        if (hasProtected) {
            DOM.listsProtectionWarning.classList.remove('hidden');
        } else {
            DOM.listsProtectionWarning.classList.add('hidden');
        }
    }
    
    listsState.members.forEach((user, index) => {
        const card = document.createElement('div');
        
        let cardClass = 'block-item fade-in';
        let protectedBadge = '';
        
        if (user.isProtected) {
            cardClass += ' protected';
            protectedBadge = html`${protectedBadge}${html` <span class="block-status-badge protected">${t('lists_view.geschuetzt')}</span>`}`;
        }
        if (user.diffStatus === 'added') {
            cardClass += ' diff-added';
            protectedBadge = html`${protectedBadge}${html` <span class="diff-badge added">${t('lists_view.neu')}</span>`}`;
        } else if (user.diffStatus === 'removed') {
            cardClass += ' diff-removed';
            protectedBadge = html`${protectedBadge}${html` <span class="diff-badge removed">${t('lists_view.entfernt')}</span>`}`;
        }
        
        let relationLabel = t('lists_view.keine');
        let badgeClass = 'block-status-badge none';
        if (user.relation === 'blocked') {
            relationLabel = t('lists_view.blockiert');
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = t('lists_view.mutual');
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = t('lists_view.folge_ich');
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = t('lists_view.folgt_mir');
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            cardClass += ' processing';
            relationLabel = t('lists_view.verarbeite');
            badgeClass = 'block-status-badge processing';
        } else if (user.status === 'error') {
            cardClass += ' error';
            relationLabel = t('lists_view.fehler');
            badgeClass = 'block-status-badge error';
        }
        
        card.className = cardClass;
        
        const details = state.detailedProfilesMap.get(user.did) || {};
        const bioHtml = details.description ? html`<div class="follower-bio" title="${details.description}">${details.description}</div>` : '';
        const statsHtml = html`
            <div class="follower-stats">
                <span>${t('lists_view.posts', { count: details.postsCount || 0 })}</span>
                <span>${t('lists_view.follower', { count: details.followersCount || 0 })}</span>
            </div>
        `;
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        const isCheckboxDisabled = listsState.isProcessing || user.status === 'processing';
        const disabledAttr = isCheckboxDisabled ? 'disabled' : '';
            
        card.innerHTML = html`
            <label class="checkbox-container">
                <input type="checkbox" ${user.selected ? 'checked' : ''} ${disabledAttr} data-index="${index}">
                <span class="checkmark"></span>
            </label>
            ${avatarEl}
            <div class="follower-item-detail">
                <div class="block-name" title="${user.displayName}">${user.displayName}</div>
                <div class="block-handle">
                    <a href="https://bsky.app/profile/${user.handle}" target="_blank" rel="noopener noreferrer">@${user.handle}</a>
                </div>
                ${bioHtml}
                ${statsHtml}
                <div style="display: flex; gap: 5px; flex-wrap: wrap;">
                    <span class="${badgeClass}">${relationLabel}</span>
                    ${protectedBadge}
                </div>
            </div>
        `;
        
        const cb = card.querySelector('input[type="checkbox"]');
        if (cb) {
            cb.addEventListener('change', () => {
                user.selected = cb.checked;
                updateListsStats();
            });
        }
        
        DOM.listsListGrid.appendChild(card);
    });
}

// Nach dem Abmelden leere Ansicht zeigen.
onStoresReset(() => { renderListMembers(); updateListsStats(); });
