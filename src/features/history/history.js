// Verlauf der Massenaktionen und Undo.
import { batchSafety } from '../safety/safety-ui.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { state } from '../../shared/state.js';

// --- NEW FUNCTIONS FOR C.T.H.U.L.H.U. v1.3.0 ---

// --- 1. UNDO LOG (ACTION HISTORY) LOGIC ---
export function addActionToHistory(type, description, targets) {
    const id = 'action_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    const action = {
        id,
        type, // 'follow' | 'unfollow' | 'block' | 'unblock' | 'softblock' | 'mute'
        description,
        timestamp: new Date().toISOString(),
        targets // array of { did, handle }
    };
    state.actionHistory.unshift(action);
    if (state.actionHistory.length > 50) state.actionHistory.pop();
    
    if (state.session && state.session.did) {
        localStorage.setItem('cthulhu_action_history_' + state.session.did, JSON.stringify(state.actionHistory));
    }
    
    renderActionHistory();
}
export function loadActionHistory() {
    state.actionHistory = [];
    if (state.session && state.session.did) {
        try {
            state.actionHistory = JSON.parse(localStorage.getItem('cthulhu_action_history_' + state.session.did) || '[]');
        } catch (_) {
            state.actionHistory = [];
        }
    }
}
export function renderActionHistory() {
    DOM.undoHistoryList.innerHTML = '';
    
    if (state.actionHistory.length === 0) {
        DOM.historyEmptyState.classList.remove('hidden');
        DOM.undoHistoryList.classList.add('hidden');
        return;
    }
    
    DOM.historyEmptyState.classList.add('hidden');
    DOM.undoHistoryList.classList.remove('hidden');
    
    state.actionHistory.forEach(action => {
        const card = document.createElement('div');
        card.className = 'undo-item fade-in';
        
        const dateStr = new Date(action.timestamp).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + new Date(action.timestamp).toLocaleDateString('de-DE');
        
        let typeBadge = '⚙️ Aktion';
        if (action.type === 'follow') typeBadge = '👥 Gefolgt';
        if (action.type === 'unfollow') typeBadge = '🧹 Entfolgt';
        if (action.type === 'block') typeBadge = '🚫 Blockiert';
        if (action.type === 'unblock') typeBadge = '🛡️ Entblockiert';
        if (action.type === 'softblock') typeBadge = '👻 Soft-Block';
        if (action.type === 'mute') typeBadge = '🔇 Stumm';
        
        card.innerHTML = html`
            <div class="undo-item-header">
                <span class="undo-item-title">${typeBadge}</span>
                <span class="undo-item-time">${dateStr}</span>
            </div>
            <div class="undo-item-details">
                ${action.description} (${action.targets.length} Accounts)
            </div>
            <div class="undo-item-actions">
                <button type="button" class="btn btn-small btn-secondary btn-undo-rollback" data-id="${action.id}">↩️ Rückgängig</button>
            </div>
        `;
        
        card.querySelector('.btn-undo-rollback').addEventListener('click', () => {
            rollbackAction(action.id);
        });
        
        DOM.undoHistoryList.appendChild(card);
    });
}
async function rollbackAction(actionId) {
    const action = state.actionHistory.find(a => a.id === actionId);
    if (!action) return;
    const inverse = { block: 'unblock', unblock: 'block', follow: 'unfollow', unfollow: 'follow', mute: 'unmute', softblock: 'follow' };
    if (action.type === 'softblock') alert('Entfernte Abonnements anderer Konten lassen sich nicht wiederherstellen. Die Vorschau ermöglicht nur eigenes erneutes Folgen.');
    return batchSafety.preview(inverse[action.type], action.targets);
}