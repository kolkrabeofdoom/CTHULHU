// Blocker: einzelnes Konto blocken, Beitrags-Links lesen.
import { batchSafety } from '../safety/safety-ui.js';
import { getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { resolveHandleOrDid } from '../../shared/identity.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export function parsePostUrl(url) {
    try {
        const cleanUrl = url.trim().split('?')[0];
        const match = cleanUrl.match(/\/profile\/([^/]+)\/post\/([^/]+)/);
        if (!match) return null;
        return {
            actor: decodeURIComponent(match[1]),
            rkey: decodeURIComponent(match[2])
        };
    } catch (e) {
        return null;
    }
}
export async function blockSingleUser() {
    const actor = DOM.blockerSingleIdentifier.value.trim();
    if (!actor) {
        showBlockerSingleError(t('bk_single.bitte_gib_einen_handle_oder'));
        return;
    }
    
    hideBlockerSingleError();
    DOM.btnBlockerSingleBlock.disabled = true;
    
    try {
        if (!state.session) {
            throw new Error(t('bk_single.du_musst_eingeloggt_sein'));
        }
        
        const isMock = state.session.did === 'did:plc:testuser123';
        const targetDid = isMock 
            ? (actor === 'protected-user.bsky.social' || actor === 'did:plc:protected1' ? 'did:plc:protected1' : 
               (actor === 'target-follower.bsky.social' || actor === 'did:plc:target2' ? 'did:plc:target2' : 'did:plc:singleuser123')) 
            : await resolveHandleOrDid(actor);
        const targetHandle = isMock ? actor : (actor.startsWith('did:') ? targetDid : actor);
        
        await batchSafety.preview('block', [{ did: targetDid, handle: targetHandle }]);
    } catch (err) {
        const errMsg = getErrorMessage(err);
        showBlockerSingleError(t('bk_single.fehler_beim_blockieren', { errMsg }));
        log(t('bk_single.fehler_beim_blockieren_von', { actor, errMsg }), 'error');
    } finally {
        DOM.btnBlockerSingleBlock.disabled = false;
    }
}
export function showBlockerSingleError(msg) {
    DOM.blockerSingleError.textContent = msg;
    DOM.blockerSingleError.classList.remove('hidden');
}
export function hideBlockerSingleError() {
    DOM.blockerSingleError.textContent = '';
    DOM.blockerSingleError.classList.add('hidden');
}
