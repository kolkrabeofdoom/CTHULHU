// Block-Entferner: Blockliste vom Server laden.
import { renderBlocklist, setActionButtonsDisabled, updateStats } from './blocklist-view.js';
import { generateBlocklistChart } from './chart.js';
import { blocklistState } from './blocklist-state.js';
import { getErrorMessage, parseRkey } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { fetchPages } from '../../shared/paginate.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export async function fetchRepoBlockRkeys() {
    blocklistState.repoRkeys = new Set();
    blocklistState.repoComplete = false;
    const createdAt = new Map();
    
    try {
        const url = `${state.session.serverUrl}/xrpc/com.atproto.repo.listRecords?repo=${state.session.did}&collection=app.bsky.graph.block&limit=100`;
        const { truncated } = await fetchPages(url, {
            maxPages: 150,
            onPage: data => {
                (data.records || []).forEach(r => {
                    const rkey = r.uri.split('/').pop();
                    blocklistState.repoRkeys.add(rkey);
                    if (typeof r.value?.createdAt === 'string') createdAt.set(rkey, r.value.createdAt);
                });
            }
        });
        
        // Ein unvollständiger Abgleich würde echte Blocks als Phantome zeigen; dann gar keine markieren.
        blocklistState.repoComplete = !truncated;
        if (truncated) log(t('bl_loading.repository_abgleich_unvollstaendig_keine_phantome'), 'warning');
        else log(t('bl_loading.repository_abgleich_abgeschlossen_aktive', { size: blocklistState.repoRkeys.size }), 'info');
    } catch (err) {
        log(t('bl_loading.warnung_beim_repository_abgleich_einige', { error: getErrorMessage(err) }), 'warning');
        log(t('bl_loading.repository_abgleich_unvollstaendig_keine_phantome'), 'warning');
    }
    // Blockzeitpunkt aus dem Datensatz; getBlocks liefert nur den Indexzeitpunkt des Profils.
    for (const user of state.blockedUsers) {
        if (createdAt.has(user.rkey)) user.blockedAt = createdAt.get(user.rkey);
    }
}
// --- FETCH BLOCKS ---
export async function fetchAllBlocks() {
    DOM.loadingBlocks.classList.remove('hidden');
    DOM.emptyBlocks.classList.add('hidden');
    DOM.blockListGrid.classList.add('hidden');
    setActionButtonsDisabled(true);
    
    state.blockedUsers = [];
    blocklistState.repoComplete = false;
    updateStats();
    
    log(t('bl_loading.rufe_blockierte_konten_ab'), 'system');
    
    try {
        state.abortController = new AbortController();
        DOM.loadingCursorText.textContent = t('bl_loading.hole_seite', { pageCount: 1 });
        
        const { truncated } = await fetchPages(`${state.session.serverUrl}/xrpc/app.bsky.graph.getBlocks?limit=100`, { maxPages: 100, onPage: (data, pageCount) => {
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
                    indexedAt: block.indexedAt, // Indexzeitpunkt des Profils; blockedAt kommt aus dem Repository
                    status: 'blocked',
                    selected: false // Default to unselected
                });
            });
            
            if (data.cursor) DOM.loadingCursorText.textContent = t('bl_loading.hole_seite', { pageCount: pageCount + 1 });
        } });
        if (truncated) log(t('bl_loading.warnung_zu_viele_block_seiten'), 'warning');
        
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
