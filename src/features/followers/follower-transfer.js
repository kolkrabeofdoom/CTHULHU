// Follower-Abgleich: Export, Import und Übernahme in Listen.
import { renderTargetFollowers, updateFollowerStats } from './follower-view.js';
import { followersState } from './followers-state.js';
import { addListItems, apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { log } from '../../shared/log.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

export function exportFollowersCSV() {
    if (followersState.targetFollowers.length === 0) {
        alert(t('fol_transfer.keine_geladenen_accounts_zum_exportieren'));
        return;
    }
    
    let csvContent = 'DID,Handle,Name,Beziehung,Posts,Followers,Bio\n';
    
    followersState.targetFollowers.forEach(f => {
        const details = state.detailedProfilesMap.get(f.did) || {};
        const name = (f.displayName || f.handle).replace(/"/g, '""');
        const relation = f.relation;
        const posts = details.postsCount || 0;
        const followers = details.followersCount || 0;
        const bio = (details.description || '').replace(/"/g, '""').replace(/\r?\n/g, ' ');
        
        csvContent += `"${f.did}","${f.handle}","${name}","${relation}",${posts},${followers},"${bio}"\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluesky-follower-export-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    log(t('fol_transfer.follower_liste_erfolgreich_als_csv'), 'success');
}
export function exportFollowersJSON() {
    if (followersState.targetFollowers.length === 0) {
        alert(t('fol_transfer.keine_geladenen_accounts_zum_exportieren'));
        return;
    }
    
    const dataToExport = followersState.targetFollowers.map(f => {
        const details = state.detailedProfilesMap.get(f.did) || {};
        return {
            did: f.did,
            handle: f.handle,
            displayName: f.displayName,
            avatar: f.avatar,
            relation: f.relation,
            description: details.description || '',
            postsCount: details.postsCount || 0,
            followersCount: details.followersCount || 0,
            followsCount: details.followsCount || 0
        };
    });
    
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluesky-follower-export-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    log(t('fol_transfer.follower_liste_erfolgreich_als_json'), 'success');
}
export async function handleFollowerImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (evt) => {
        try {
            const content = evt.target.result;
            let importedUsers = [];
            
            if (file.name.endsWith('.json')) {
                const parsed = JSON.parse(content);
                if (Array.isArray(parsed)) {
                    parsed.forEach(p => {
                        if (p.did || p.handle) {
                            importedUsers.push({
                                did: p.did || '',
                                handle: p.handle || '',
                                displayName: p.displayName || p.handle || '',
                                avatar: p.avatar || '',
                                relation: p.relation || 'none',
                                status: 'idle',
                                selected: true,
                                postsCount: p.postsCount || 0,
                                followersCount: p.followersCount || 0,
                                followsCount: p.followsCount || 0,
                                description: p.description || ''
                            });
                        }
                    });
                }
            } else if (file.name.endsWith('.csv')) {
                const lines = content.split(/\r?\n/);
                if (lines.length > 1) {
                    for (let i = 1; i < lines.length; i++) {
                        const line = lines[i].trim();
                        if (!line) continue;
                        
                        const parts = [];
                        let inQuotes = false;
                        let current = '';
                        for (let c = 0; c < line.length; c++) {
                            const char = line[c];
                            if (char === '"') {
                                if (inQuotes && line[c + 1] === '"') {
                                    current += '"';
                                    c++;
                                } else {
                                    inQuotes = !inQuotes;
                                }
                            } else if (char === ',' && !inQuotes) {
                                parts.push(current.trim());
                                current = '';
                            } else {
                                current += char;
                            }
                        }
                        parts.push(current.trim());
                        
                        if (parts.length >= 2) {
                            const did = parts[0] || '';
                            const handle = parts[1] || '';
                            const displayName = parts[2] || handle || '';
                            const relation = parts[3] || 'none';
                            const postsCount = parseInt(parts[4]) || 0;
                            const followersCount = parseInt(parts[5]) || 0;
                            const description = parts[6] || '';
                            
                            importedUsers.push({
                                did: did,
                                handle: handle,
                                displayName: displayName,
                                avatar: '',
                                relation: relation,
                                status: 'idle',
                                selected: true,
                                postsCount: postsCount,
                                followersCount: followersCount,
                                followsCount: 0,
                                description: description
                            });
                        }
                    }
                }
            } else {
                const lines = content.split(/\r?\n/);
                for (let line of lines) {
                    line = line.trim();
                    if (!line) continue;
                    
                    let did = '';
                    let handle = '';
                    if (line.startsWith('did:')) {
                        did = line;
                    } else {
                        handle = line.replace(/^@/, '');
                    }
                    
                    importedUsers.push({
                        did: did,
                        handle: handle || did,
                        displayName: handle || did,
                        avatar: '',
                        relation: 'none',
                        status: 'idle',
                        selected: true,
                        postsCount: 0,
                        followersCount: 0,
                        followsCount: 0,
                        description: ''
                    });
                }
            }
            
            if (importedUsers.length === 0) {
                alert(t('fol_transfer.keine_gueltigen_accounts_im_importierten'));
                return;
            }
            
            log(t('fol_transfer.importiere_profile', { count: importedUsers.length }), 'system');
            
            let resolvedCount = 0;
            const updatedFollowers = [];
            
            for (const user of importedUsers) {
                if (!user.did) {
                    if (state.session && state.session.did !== 'did:plc:testuser123') {
                        try {
                            const res = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(user.handle)}`);
                            user.did = res.did;
                        } catch (err) {
                            log(t('fol_transfer.konnte_handle_nicht_aufloesen', { handle: user.handle, error: getErrorMessage(err) }), 'warning');
                            continue;
                        }
                    } else {
                        user.did = `did:plc:imported_${user.handle.replace(/\./g, '_')}`;
                    }
                }
                
                let relation = 'none';
                if (state.blockedUsers.some(u => u.did === user.did && u.status !== 'unblocked')) {
                    relation = 'blocked';
                } else if (state.myFollows.has(user.did) && state.myFollowers.has(user.did)) {
                    relation = 'mutual';
                } else if (state.myFollows.has(user.did)) {
                    relation = 'following';
                } else if (state.myFollowers.has(user.did)) {
                    relation = 'follower';
                }
                
                user.relation = relation;
                
                if (followersState.mode === 'copy') {
                    user.selected = relation !== 'following' && relation !== 'mutual' && relation !== 'blocked';
                } else {
                    user.selected = relation === 'following' || relation === 'mutual';
                }
                
                state.detailedProfilesMap.set(user.did, {
                    did: user.did,
                    description: user.description || '',
                    postsCount: user.postsCount || 0,
                    followersCount: user.followersCount || 0,
                    followsCount: user.followsCount || 0
                });
                
                updatedFollowers.push(user);
                resolvedCount++;
            }
            
            followersState.targetFollowers = updatedFollowers;
            followersState.targetCursor = '';
            
            updateFollowerStats();
            renderTargetFollowers();
            
            DOM.emptyFollowers.classList.add('hidden');
            DOM.followerListGrid.classList.remove('hidden');
            
            log(t('fol_transfer.profile_erfolgreich_importiert', { resolvedCount }), 'success');
            alert(t('fol_transfer.profile_wurden_erfolgreich_importiert_un', { resolvedCount }));
            
        } catch (err) {
            log(t('fol_transfer.fehler_beim_parsen_der_import', { error: err.message }), 'error');
            alert(t('fol_transfer.fehler_beim_parsen', { error: err.message }));
        } finally {
            DOM.inputFollowerImportFile.value = '';
        }
    };
    reader.readAsText(file);
}
export function importFollowersCustom() {
    DOM.inputFollowerImportFile.click();
}
export async function addSelectedToList() {
    const listName = DOM.inputNewListName.value.trim();
    if (!listName) {
        alert(t('fol_transfer.bitte_gib_einen_namen_fuer'));
        return;
    }
    
    const listToExport = followersState.targetFollowers.filter(f => f.selected && f.relation !== 'blocked');
    if (listToExport.length === 0) {
        alert(t('fol_transfer.bitte_waehle_mindestens_einen_account'));
        return;
    }
    
    log(t('fol_transfer.erstelle_benutzerliste_auf_bluesky', { listName }), 'system');
    
    try {
        if (state.isDryRun || (state.session && state.session.did === 'did:plc:testuser123')) {
            const isMock = state.session && state.session.did === 'did:plc:testuser123';
            log(t('fol_transfer.wuerde_liste_mit_mitgliedern_erstellen', { mode: isMock ? '[Mock]' : '[Dry-Run]', listName, count: listToExport.length }), 'success');
            alert(t('fol_transfer.liste_erfolgreich_erstellt', { mode: isMock ? '[Mock]' : '[Dry-Run]', listName }));
            DOM.inputNewListName.value = '';
            return;
        }
        
        const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
            method: 'POST',
            body: JSON.stringify({
                repo: state.session.did,
                collection: 'app.bsky.graph.list',
                record: {
                    $type: 'app.bsky.graph.list',
                    name: listName,
                    purpose: 'app.bsky.graph.defs#curatelist',
                    description: t('fol_transfer.erstellt_mit_c_t_h'),
                    createdAt: new Date().toISOString()
                }
            })
        });
        
        const listUri = createListRes.uri;
        log(t('fol_transfer.liste_auf_bluesky_erstellt', { listUri }), 'success');
        
        log(t('fol_transfer.fuege_mitglieder_zur_liste_hinzu', { count: listToExport.length }), 'info');
        
        await addListItems(listUri, listToExport, { continueOnError: true });
        log(t('fol_transfer.liste_erfolgreich_erstellt_und_gefuellt'), 'success');
        alert(t('fol_transfer.liste_wurde_erfolgreich_mit_mitgliedern', { listName, count: listToExport.length }));
        DOM.inputNewListName.value = '';
    } catch (err) {
        log(t('fol_transfer.fehler_beim_erstellen_der_liste', { error: getErrorMessage(err) }), 'error');
        alert(t('fol_transfer.fehler', { error: getErrorMessage(err) }));
    }
}
