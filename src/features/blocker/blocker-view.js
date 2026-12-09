// Blocker: Kandidatenkarten und Zähler.
import { blockerState } from './blocker-state.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { state } from '../../shared/state.js';
import { onStoresReset } from '../../shared/store.js';
import { t } from '../../shared/i18n.js';

export function renderBlockerCandidates() {
    DOM.blockerListGrid.innerHTML = '';
    
    DOM.blockerVisibleCountBadge.textContent = `${blockerState.candidates.length} geladen`;
    
    if (blockerState.candidates.length === 0) {
        DOM.blockerListGrid.classList.add('hidden');
        DOM.emptyBlocker.classList.remove('hidden');
        return;
    }
    
    DOM.emptyBlocker.classList.add('hidden');
    DOM.blockerListGrid.classList.remove('hidden');
    
    blockerState.candidates.forEach(user => {
        const card = document.createElement('div');
        
        let statusClass = user.status;
        if (user.status === 'blocked') statusClass = 'error';
        card.className = `block-item fade-in ${statusClass}`;
        card.id = `blocker-card-${user.did.replace(':', '_')}`;
        
        let relationLabel = t('bk_view.keine');
        let badgeClass = 'block-status-badge none';
        
        if (user.relation === 'blocked') {
            relationLabel = t('bk_view.bereits_blockiert');
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = t('bk_view.mutual_geschuetzt');
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = t('bk_view.folge_ich');
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = t('bk_view.folgt_mir_geschuetzt');
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            relationLabel = 'Blockiere...';
            badgeClass = 'block-status-badge processing';
        } else if (user.status === 'blocked') {
            relationLabel = t('bk_view.blockiert');
            badgeClass = 'block-status-badge blocked';
        } else if (user.status === 'error') {
            relationLabel = t('bk_view.fehler');
            badgeClass = 'block-status-badge error';
        }
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        let isInteractive = user.status !== 'blocked' && user.relation !== 'blocked' && !blockerState.isProcessing;
        const disabledAttr = isInteractive ? '' : 'disabled';
        
        const details = state.detailedProfilesMap.get(user.did);
        let bioHtml = '';
        let statsHtml = '';
        let qualityBadgeHtml = '';
        
        if (details) {
            const isBot = (details.postsCount === 0 && !user.avatar && !details.description) || 
                          (details.followsCount > 500 && details.followersCount < 50 && (details.followsCount / Math.max(1, details.followersCount)) > 5);
            if (isBot) {
                qualityBadgeHtml = html`<span class="block-status-badge spambot" title="${t('fol_view.spam_verdacht')}">${t('fol_view.bot')}</span>`;
            } else if (details.postsCount === 0) {
                qualityBadgeHtml = html`<span class="block-status-badge inactive" title="${t('fol_view.inaktiv_titel')}">${t('fol_view.inaktiv')}</span>`;
            }
            
            if (details.description) {
                bioHtml = html`<div class="follower-bio" title="${details.description}">${details.description}</div>`;
            }
            statsHtml = html`
                <div class="follower-stats">
                    <span>${t('fol_view.posts', { count: details.postsCount })}</span>
                    <span>${t('fol_view.follower', { count: details.followersCount })}</span>
                </div>
            `;
        }
        
        card.innerHTML = html`
            <label class="checkbox-container">
                <input type="checkbox" ${user.selected && isInteractive ? 'checked' : ''} ${disabledAttr} data-did="${user.did}">
                <span class="checkmark"></span>
            </label>
            ${avatarEl}
            <div class="follower-item-detail">
                <div class="block-name" title="${user.displayName || user.handle}">${user.displayName || user.handle}</div>
                <div class="block-handle">
                    <a href="https://bsky.app/profile/${user.handle}" target="_blank" rel="noopener noreferrer">@${user.handle}</a>
                </div>
                ${bioHtml}
                ${statsHtml}
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-direction: column; justify-content: center; flex-shrink: 0;">
                <span class="${badgeClass}">${relationLabel}</span>
                ${qualityBadgeHtml}
            </div>
        `;
        
        const cb = card.querySelector('input[type="checkbox"]');
        if (cb) {
            cb.addEventListener('change', () => {
                user.selected = cb.checked;
                updateBlockerStats();
            });
        }
        
        DOM.blockerListGrid.appendChild(card);
    });
}
export function updateBlockerStats() {
    const loaded = blockerState.candidates.length;
    const selected = blockerState.candidates.filter(u => u.selected && u.status !== 'blocked' && u.relation !== 'blocked' && u.relation !== 'mutual' && u.relation !== 'follower').length;
    const success = blockerState.candidates.filter(u => u.status === 'blocked').length;
    const error = blockerState.candidates.filter(u => u.status === 'error').length;
    
    DOM.statBlockerLoaded.textContent = loaded;
    DOM.statBlockerSelected.textContent = selected;
    DOM.statBlockerSuccess.textContent = success;
    DOM.statBlockerError.textContent = error;
    
    const hasSelectable = blockerState.candidates.some(u => u.status !== 'blocked' && u.relation !== 'blocked' && u.relation !== 'mutual' && u.relation !== 'follower');
    DOM.btnBlockerSelectAll.disabled = !hasSelectable || blockerState.isProcessing;
    DOM.btnBlockerDeselectAll.disabled = !hasSelectable || blockerState.isProcessing;
    DOM.btnBlockerBlockSelected.disabled = selected === 0 || blockerState.isProcessing;
    DOM.btnBlockerBlockAll.disabled = !hasSelectable || blockerState.isProcessing;
}

// Nach dem Abmelden leere Ansicht zeigen.
onStoresReset(() => { renderBlockerCandidates(); updateBlockerStats(); });
