// Block-Entferner: Blockliste vom Server laden.
import { renderBlocklist, setActionButtonsDisabled, updateStats } from './blocklist-view.js';
import { generateBlocklistChart } from './chart.js';
import { apiFetch, getErrorMessage, parseRkey } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export async function fetchRepoBlockRkeys() {
    state.repoRkeys = new Set();
    let cursor = '';
    let pageCount = 1;
    
    try {
        do {
            let url = `${state.session.serverUrl}/xrpc/com.atproto.repo.listRecords?repo=${state.session.did}&collection=app.bsky.graph.block&limit=100`;
            if (cursor) {
                url += `&cursor=${encodeURIComponent(cursor)}`;
            }
            
            const data = await apiFetch(url);
            const records = data.records || [];
            
            records.forEach(r => {
                const rkey = r.uri.split('/').pop();
                state.repoRkeys.add(rkey);
            });
            
            cursor = data.cursor;
            pageCount++;
            
            if (pageCount > 150) break; // safety break
            
        } while (cursor);
        
        log(t('bl_loading.repository_abgleich_abgeschlossen_aktive', { size: state.repoRkeys.size }), 'info');
    } catch (err) {
        log(t('bl_loading.warnung_beim_repository_abgleich_einige', { error: getErrorMessage(err) }), 'warning');
    }
}
// --- FETCH BLOCKS ---
export async function fetchAllBlocks() {
    DOM.loadingBlocks.classList.remove('hidden');
    DOM.emptyBlocks.classList.add('hidden');
    DOM.blockListGrid.classList.add('hidden');
    setActionButtonsDisabled(true);
    
    state.blockedUsers = [];
    updateStats();
    
    log(t('bl_loading.rufe_blockierte_konten_ab'), 'system');
    
    let cursor = '';
    let pageCount = 1;
    
    try {
        state.abortController = new AbortController();
        
        do {
            DOM.loadingCursorText.textContent = t('bl_loading.hole_seite', { pageCount });
            let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getBlocks?limit=100`;
            if (cursor) {
                url += `&cursor=${encodeURIComponent(cursor)}`;
            }
            
            const data = await apiFetch(url);
            const blocks = data.blocks || [];
            
            log(t('bl_loading.seite_block_s_geladen', { pageCount, count: blocks.length }), 'info');
            
            blocks.forEach(block => {
                const rkey = parseRkey(block.viewer?.blocking);
                state.blockedUsers.push({
                    did: block.did,
                    handle: block.handle,
                    displayName: block.displayName || block.handle,
                    avatar: block.avatar || '',
                    rkey: rkey,
                    indexedAt: block.indexedAt, // Save the timestamp!
                    status: 'blocked',
                    selected: false // Default to unselected
                });
            });
            
            cursor = data.cursor;
            pageCount++;
            
            // Safety break just in case
            if (pageCount > 100) {
                log(t('bl_loading.warnung_zu_viele_block_seiten'), 'warning');
                break;
            }
            
        } while (cursor);
        
        log(t('bl_loading.blockliste_vollstaendig_geladen_gesamt_b', { count: state.blockedUsers.length }), 'success');
        
        DOM.loadingCursorText.textContent = t('bl_loading.gleiche_repository_ab_suche_nach');
        await fetchRepoBlockRkeys();
        
    } catch (err) {
        log(t('bl_loading.fehler_beim_laden_der_blockliste', { error: getErrorMessage(err) }), 'error');
    } finally {
        DOM.loadingBlocks.classList.add('hidden');
        state.abortController = null;
        updateStats();
        renderBlocklist();
        if (DOM.analysisContent && !DOM.analysisContent.classList.contains('hidden')) {
            generateBlocklistChart();
        }
        setActionButtonsDisabled(false);
    }
}
