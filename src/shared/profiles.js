// Profildetails in Paketen nachladen.
import { apiFetch, getErrorMessage } from './api.js';
import { log } from './log.js';
import { state } from './state.js';
import { t } from './i18n.js';

export async function fetchDetailedProfiles(dids) {
    if (dids.length === 0) return [];
    
    const chunks = [];
    for (let i = 0; i < dids.length; i += 25) {
        chunks.push(dids.slice(i, i + 25));
    }
    
    const allProfiles = [];
    for (const chunk of chunks) {
        try {
            let url = `${state.session.serverUrl}/xrpc/app.bsky.actor.getProfiles?`;
            url += chunk.map(did => `actors=${encodeURIComponent(did)}`).join('&');
            const data = await apiFetch(url);
            if (data && data.profiles) {
                allProfiles.push(...data.profiles);
            }
            await new Promise(resolve => setTimeout(resolve, 100)); // minor throttle
        } catch (err) {
            log(t('profiles.warnung_bei_batch_profilabruf', { error: getErrorMessage(err) }), 'warning');
        }
    }
    return allProfiles;
}