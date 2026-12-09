// Follower-Abgleich: Beziehungen, Filter, Karten und Zähler.
import { followersState } from './followers-state.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { state } from '../../shared/state.js';
import { onStoresReset } from '../../shared/store.js';
import { t } from '../../shared/i18n.js';

export function updateFollowerStats() {
    const loadedCount = followersState.targetFollowers.length;
    const filtered = getFilteredTargetFollowers();
    
    if (followersState.mode === 'copy') {
        const selectedCount = filtered.filter(f => f.selected && f.relation !== 'following' && f.relation !== 'mutual' && f.relation !== 'blocked' && f.status !== 'followed').length;
        const mutualCount = followersState.targetFollowers.filter(f => f.relation === 'mutual' || f.status === 'followed').length;
        const blockedCount = followersState.targetFollowers.filter(f => f.relation === 'blocked').length;
        
        DOM.statTargetLoaded.textContent = loadedCount;
        DOM.statTargetSelected.textContent = selectedCount;
        DOM.statTargetMutual.textContent = mutualCount;
        DOM.statTargetBlocked.textContent = blockedCount;
    } else {
        // Cleaner mode: show mutual backfollows vs non-mutuals
        const selectedCount = filtered.filter(f => f.selected && f.status !== 'unfollowed').length;
        const backfollowsCount = followersState.targetFollowers.filter(f => f.relation === 'mutual').length;
        const nonMutualsCount = followersState.targetFollowers.filter(f => f.relation === 'following').length;
        
        DOM.statTargetLoaded.textContent = loadedCount;
        DOM.statTargetSelected.textContent = selectedCount;
        DOM.statTargetMutual.textContent = backfollowsCount;
        DOM.statTargetBlocked.textContent = nonMutualsCount;
    }
}
export function recalculateRelationships() {
    const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
    followersState.targetFollowers.forEach(f => {
        if (blockedDids.has(f.did)) {
            f.relation = 'blocked';
        } else if (state.myFollows.has(f.did) && state.myFollowers.has(f.did)) {
            f.relation = 'mutual';
        } else if (state.myFollows.has(f.did)) {
            f.relation = 'following';
        } else if (state.myFollowers.has(f.did)) {
            f.relation = 'follower';
        } else {
            f.relation = 'none';
        }
    });
    updateFollowerStats();
}
export function getFilteredTargetFollowers() {
    const query = DOM.followerSearchInput.value.toLowerCase().trim();
    const filterRel = DOM.selectRelationshipFilter.value;
    const filterQuality = DOM.selectQualityFilter.value;
    
    return followersState.targetFollowers.filter(f => {
        const details = state.detailedProfilesMap.get(f.did) || {};
        const matchesSearch = f.handle.toLowerCase().includes(query) || 
                              (f.displayName || '').toLowerCase().includes(query) ||
                              (details.description || '').toLowerCase().includes(query);
        if (!matchesSearch) return false;
        
        // 1. Relationship filter
        let matchesRel = true;
        if (filterRel === 'all') matchesRel = true;
        else if (filterRel === 'not-following') matchesRel = (f.relation === 'none' || f.relation === 'follower') && f.status !== 'followed';
        else if (filterRel === 'following') matchesRel = f.relation === 'following' || f.relation === 'mutual' || f.status === 'followed';
        else if (filterRel === 'mutual') matchesRel = f.relation === 'mutual' || (f.relation === 'follower' && f.status === 'followed');
        else if (filterRel === 'blocked') matchesRel = f.relation === 'blocked';
        
        if (!matchesRel) return false;
        
        // 2. Quality filter
        if (filterQuality === 'all') return true;
        
        if (!details.did) return false; // Hide from quality filters if details not loaded
        
        const isBot = (details.postsCount === 0 && !f.avatar && !details.description) || 
                      (details.followsCount > 500 && details.followersCount < 50 && (details.followsCount / Math.max(1, details.followersCount)) > 5);
        const isActive = details.postsCount > 0;
        const isInactive = details.postsCount === 0;
        
        if (filterQuality === 'active') return isActive;
        if (filterQuality === 'inactive') return isInactive;
        if (filterQuality === 'spambot') return isBot;
        
        return true;
    });
}
export function renderTargetFollowers() {
    const filtered = getFilteredTargetFollowers();
    DOM.followerListGrid.innerHTML = '';
    
    DOM.followerVisibleCountBadge.textContent = `${filtered.length} von ${followersState.targetFollowers.length} angezeigt`;
    
    if (filtered.length === 0) {
        DOM.followerListGrid.classList.add('hidden');
        DOM.emptyFollowers.classList.remove('hidden');
        if (followersState.targetFollowers.length > 0) {
            DOM.emptyFollowers.querySelector('p').textContent = t('fol_view.keine_profile_entsprechen_deiner_filteru');
        } else {
            DOM.emptyFollowers.querySelector('p').textContent = followersState.mode === 'copy' 
                ? t('fol_view.gib_einen_ziel_account_ein')
                : t('fol_view.klicke_auf_eigene_follows_analysieren');
        }
        return;
    }
    
    DOM.emptyFollowers.classList.add('hidden');
    DOM.followerListGrid.classList.remove('hidden');
    
    filtered.forEach(user => {
        const card = document.createElement('div');
        
        // Build card classes
        let statusClass = user.status;
        if (user.status === 'followed') statusClass = 'success';
        if (user.status === 'unfollowed') statusClass = 'inactive';
        card.className = `block-item fade-in ${statusClass} ${user.relation === 'blocked' ? 'error' : ''}`;
        card.id = `follower-card-${user.did.replace(':', '_')}`;
        
        let relationLabel = t('fol_view.keine');
        let badgeClass = 'block-status-badge none';
        
        if (user.relation === 'blocked') {
            relationLabel = t('fol_view.blockiert');
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = t('fol_view.mutual');
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = followersState.mode === 'clean' ? t('fol_view.abonniert') : t('fol_view.folge_ich');
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = t('fol_view.folgt_mir');
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            relationLabel = followersState.mode === 'clean' ? 'Entfolge...' : 'Folge...';
            badgeClass = 'block-status-badge processing';
        } else if (user.status === 'followed') {
            relationLabel = user.relation === 'follower' ? t('fol_view.mutual_2') : t('fol_view.gefolgt');
            badgeClass = 'block-status-badge mutual';
        } else if (user.status === 'unfollowed') {
            relationLabel = t('fol_view.entfolgt');
            badgeClass = 'block-status-badge none';
        } else if (user.status === 'error') {
            relationLabel = t('fol_view.fehler');
            badgeClass = 'block-status-badge error';
        }
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        // Interactive state check
        let isInteractive = false;
        if (followersState.mode === 'copy') {
            isInteractive = user.relation !== 'following' && user.relation !== 'mutual' && user.relation !== 'blocked' && user.status !== 'followed' && !followersState.isProcessing;
        } else {
            isInteractive = user.status !== 'unfollowed' && !followersState.isProcessing;
        }
        
        const disabledAttr = isInteractive ? '' : 'disabled';
        
        // Enrich details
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
        
        const checkbox = card.querySelector('input[type="checkbox"]');
        if (isInteractive) {
            checkbox.addEventListener('change', (e) => {
                user.selected = e.target.checked;
                updateFollowerStats();
            });
        }
        
        DOM.followerListGrid.appendChild(card);
    });
}

export function updateFollowerCardUI(user) {
    const card = document.getElementById(`follower-card-${user.did.replace(':', '_')}`);
    if (card) {
        let relationLabel = t('fol_view.keine');
        let badgeClass = 'block-status-badge none';
        
        if (user.relation === 'blocked') {
            relationLabel = t('fol_view.blockiert');
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = t('fol_view.mutual');
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = followersState.mode === 'clean' ? t('fol_view.abonniert') : t('fol_view.folge_ich');
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = t('fol_view.folgt_mir');
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            relationLabel = followersState.mode === 'clean' ? 'Entfolge...' : 'Folge...';
            badgeClass = 'block-status-badge processing';
            card.className = 'block-item fade-in processing';
        } else if (user.status === 'followed') {
            relationLabel = user.relation === 'follower' ? t('fol_view.mutual_2') : t('fol_view.gefolgt');
            badgeClass = 'block-status-badge mutual';
            card.className = 'block-item fade-in success';
        } else if (user.status === 'unfollowed') {
            relationLabel = t('fol_view.entfolgt');
            badgeClass = 'block-status-badge none';
            card.className = 'block-item fade-in inactive';
        } else if (user.status === 'error') {
            relationLabel = t('fol_view.fehler');
            badgeClass = 'block-status-badge error';
            card.className = 'block-item fade-in error';
        } else {
            let statusClass = user.status;
            if (user.status === 'unfollowed') statusClass = 'inactive';
            card.className = `block-item fade-in ${statusClass} ${user.relation === 'blocked' ? 'error' : ''}`;
        }
        
        const badge = card.querySelector('.block-status-badge');
        if (badge) {
            badge.className = badgeClass;
            badge.textContent = relationLabel;
        }
        
        const checkbox = card.querySelector('input[type="checkbox"]');
        if (checkbox) {
            checkbox.checked = user.selected;
            let isInteractive = false;
            if (followersState.mode === 'copy') {
                isInteractive = user.relation !== 'following' && user.relation !== 'mutual' && user.relation !== 'blocked' && user.status !== 'followed' && !followersState.isProcessing;
            } else {
                isInteractive = user.status !== 'unfollowed' && !followersState.isProcessing;
            }
            checkbox.disabled = !isInteractive;
        }
    }
}

// Nach dem Abmelden leere Ansicht zeigen.
onStoresReset(() => { renderTargetFollowers(); updateFollowerStats(); });
