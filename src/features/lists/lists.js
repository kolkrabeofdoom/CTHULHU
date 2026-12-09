// Listen-Manager: Laden, Klonen, Verschmelzen, Import/Export, Starter Packs.
import { populateBlockerListsDropdown } from '../blocker/blocker.js';
import { cancelListBatch, compareSelectedLists, handleSubscription, handleUnsubscribe, importListFromUrl, pauseListBatch, resumeListBatch, startListBatch } from './list-tools.js';
import { apiFetch, getErrorMessage } from '../../shared/api.js';
import { DOM } from '../../shared/dom.js';
import { html, safeUrl } from '../../shared/html.js';
import { log } from '../../shared/log.js';
import { fetchDetailedProfiles } from '../../shared/profiles.js';
import { state } from '../../shared/state.js';

// --- TAB 6: LIST MANAGER LOGIC ---

export function initListsTab() {
    DOM.btnLoadListMembers.addEventListener('click', fetchListMembers);
    DOM.btnListsClone.addEventListener('click', cloneSelectedList);
    DOM.btnListsMerge.addEventListener('click', mergeSelectedLists);
    DOM.btnListsCreateStarterpack.addEventListener('click', createStarterpackFromSelectedList);
    
    // Backup & Restore for lists
    DOM.btnListsExportJson.addEventListener('click', exportListJSON);
    DOM.btnListsExportCsv.addEventListener('click', exportListCSV);
    DOM.btnListsImportBackup.addEventListener('click', () => DOM.inputListsImportFile.click());
    DOM.inputListsImportFile.addEventListener('change', handleListImport);

    // Modal Events
    DOM.importModeNew.addEventListener('change', () => {
        if (DOM.importModeNew.checked) {
            DOM.importNewNameContainer.classList.remove('hidden');
            DOM.importExistingContainer.classList.add('hidden');
        }
    });
    DOM.importModeMerge.addEventListener('change', () => {
        if (DOM.importModeMerge.checked) {
            DOM.importNewNameContainer.classList.add('hidden');
            DOM.importExistingContainer.classList.remove('hidden');
        }
    });
    DOM.btnModalCancel.addEventListener('click', () => {
        DOM.listImportModal.classList.add('hidden');
    });

    // Selection buttons
    if (DOM.btnListsSelectAll) {
        DOM.btnListsSelectAll.addEventListener('click', () => {
            state.selectedListMembers.forEach(m => {
                m.selected = !m.isProtected;
            });
            renderListMembers();
            updateListsStats();
        });
    }
    if (DOM.btnListsDeselectAll) {
        DOM.btnListsDeselectAll.addEventListener('click', () => {
            state.selectedListMembers.forEach(m => m.selected = false);
            renderListMembers();
            updateListsStats();
        });
    }

    // Mass Action Buttons
    if (DOM.btnListsBatchBlock) DOM.btnListsBatchBlock.addEventListener('click', () => startListBatch('block'));
    if (DOM.btnListsBatchMute) DOM.btnListsBatchMute.addEventListener('click', () => startListBatch('mute'));
    if (DOM.btnListsBatchUnfollow) DOM.btnListsBatchUnfollow.addEventListener('click', () => startListBatch('unfollow'));

    // Batch Execution Controls
    if (DOM.btnListsPause) DOM.btnListsPause.addEventListener('click', pauseListBatch);
    if (DOM.btnListsResume) DOM.btnListsResume.addEventListener('click', resumeListBatch);
    if (DOM.btnListsCancel) DOM.btnListsCancel.addEventListener('click', cancelListBatch);

    // List Compare
    if (DOM.btnListsCompare) DOM.btnListsCompare.addEventListener('click', compareSelectedLists);

    // URL Import
    if (DOM.btnListsImportUrl) DOM.btnListsImportUrl.addEventListener('click', importListFromUrl);

    // Subscription buttons
    if (DOM.btnListsSubMute) DOM.btnListsSubMute.addEventListener('click', () => handleSubscription('mute'));
    if (DOM.btnListsSubBlock) DOM.btnListsSubBlock.addEventListener('click', () => handleSubscription('block'));
    if (DOM.btnListsUnsub) DOM.btnListsUnsub.addEventListener('click', handleUnsubscribe);
}
async function createStarterpackFromSelectedList() {
    const packName = DOM.inputStarterpackName.value.trim();
    const packDesc = DOM.inputStarterpackDesc.value.trim();
    const listUri = DOM.selectUserListsPrimary.value;
    
    if (!listUri) {
        alert('Bitte wähle zuerst eine primäre Liste im Dropdown oben aus!');
        return;
    }
    if (!packName) {
        alert('Bitte gib einen Namen für das Starter Pack ein!');
        return;
    }
    
    const members = [...state.selectedListMembers];
    if (members.length === 0) {
        alert('Die ausgewählte Liste hat keine Mitglieder.');
        return;
    }
    
    DOM.btnListsCreateStarterpack.disabled = true;
    log(`Erstelle Starter Pack "${packName}"...`, 'system');
    
    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            log(`[Mock] Starter Pack "${packName}" erfolgreich erstellt!`, 'success');
            alert(`[Mock] Starter Pack "${packName}" wurde erfolgreich mit ${members.length} Mitgliedern erstellt!`);
            DOM.inputStarterpackName.value = '';
            DOM.inputStarterpackDesc.value = '';
        } else {
            log('Schritt 1: Erstelle Referenzliste...', 'info');
            const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.list',
                    record: {
                        $type: 'app.bsky.graph.list',
                        name: packName,
                        purpose: 'app.bsky.graph.defs#referencelist',
                        description: packDesc || 'Erstellt mit C.T.H.U.L.H.U.',
                        createdAt: new Date().toISOString()
                    }
                })
            });
            const newListUri = createListRes.uri;
            log(`Referenzliste erstellt: ${newListUri}. Füge Mitglieder hinzu...`, 'info');
            
            let count = 0;
            for (const item of members) {
                await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                    method: 'POST',
                    body: JSON.stringify({
                        repo: state.session.did,
                        collection: 'app.bsky.graph.listitem',
                        record: {
                            $type: 'app.bsky.graph.listitem',
                            subject: item.did,
                            list: newListUri,
                            createdAt: new Date().toISOString()
                        }
                    })
                });
                count++;
                log(`Füge hinzu (${count}/${members.length}): @${item.handle}`, 'success');
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            
            log('Schritt 3: Erstelle Starter-Pack-Eintrag...', 'info');
            await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.starterpack',
                    record: {
                        $type: 'app.bsky.graph.starterpack',
                        list: newListUri,
                        name: packName,
                        description: packDesc || '',
                        createdAt: new Date().toISOString()
                    }
                })
            });
            
            log(`Starter Pack "${packName}" erfolgreich erstellt!`, 'success');
            alert(`Starter Pack "${packName}" wurde erfolgreich mit ${members.length} Mitgliedern auf deinem Bluesky-Profil erstellt.`);
            DOM.inputStarterpackName.value = '';
            DOM.inputStarterpackDesc.value = '';
            fetchMyLists();
        }
    } catch (err) {
        log(`Fehler beim Erstellen des Starter Packs: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    } finally {
        DOM.btnListsCreateStarterpack.disabled = false;
    }
}
export async function fetchMyLists() {
    if (!state.session) return;
    
    DOM.selectUserListsPrimary.innerHTML = html`<option value="" disabled selected>Listen werden geladen...</option>`;
    DOM.selectUserListsSecondary.innerHTML = html`<option value="" disabled selected>Wähle zweite Liste...</option>`;
    
    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            state.userLists = [
                { uri: 'at://did:plc:testuser123/app.bsky.graph.list/list1', rkey: 'list1', name: '👥 Meine Kontakte', purpose: 'app.bsky.graph.defs#curatelist', subscriptionKinds: [] },
                { uri: 'at://did:plc:moderator1/app.bsky.graph.list/list2', rkey: 'list2', name: '🚫 Beispiel-Moderationsliste', purpose: 'app.bsky.graph.defs#modlist', subscriptionKinds: ['block'] },
                { uri: 'at://did:plc:moderator2/app.bsky.graph.list/list3', rkey: 'list3', name: '🔇 Ruhigere Timeline', purpose: 'app.bsky.graph.defs#modlist', subscriptionKinds: ['mute'] }
            ];
        } else {
            const fetchListPages = async (method, params = '') => {
                const result = [];
                const seenCursors = new Set();
                let cursor = '';
                do {
                    let url = `${state.session.serverUrl}/xrpc/${method}?limit=100${params}`;
                    if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
                    const page = await apiFetch(url);
                    result.push(...(page.lists || []));
                    cursor = page.cursor || '';
                    if (cursor && seenCursors.has(cursor)) throw new Error(`${method} lieferte wiederholt dieselbe Seite.`);
                    seenCursors.add(cursor);
                } while (cursor);
                return result;
            };
            const ownLists = await fetchListPages('app.bsky.graph.getLists', `&actor=${encodeURIComponent(state.session.did)}`);
            const lists = ownLists.map(list => ({ ...list, subscriptionKinds: [] }));
            
            // Fetch muted lists (subscriptions)
            try {
                const muteLists = await fetchListPages('app.bsky.graph.getListMutes');
                lists.push(...muteLists.map(list => ({ ...list, subscriptionKinds: ['mute'] })));
            } catch (muteErr) {
                log(`Konnte stummgeschaltete Listen-Abonnements nicht laden: ${getErrorMessage(muteErr)}`, 'warning');
            }
            
            // Fetch blocked lists (subscriptions)
            try {
                const blockLists = await fetchListPages('app.bsky.graph.getListBlocks');
                lists.push(...blockLists.map(list => ({ ...list, subscriptionKinds: ['block'] })));
            } catch (blockErr) {
                log(`Konnte blockierte Listen-Abonnements nicht laden: ${getErrorMessage(blockErr)}`, 'warning');
            }
            
            // Deduplicate lists by URI
            const seenUris = new Set();
            const uniqueLists = [];
            for (const l of lists) {
                if (!seenUris.has(l.uri)) {
                    seenUris.add(l.uri);
                    uniqueLists.push({ ...l, subscriptionKinds: [...(l.subscriptionKinds || [])] });
                } else {
                    const existing = uniqueLists.find(list => list.uri === l.uri);
                    existing.subscriptionKinds = [...new Set([...(existing.subscriptionKinds || []), ...(l.subscriptionKinds || [])])];
                }
            }
            
            state.userLists = uniqueLists.map(l => ({
                uri: l.uri,
                rkey: l.uri.split('/').pop(),
                name: l.name,
                purpose: l.purpose,
                description: l.description || '',
                subscriptionKinds: l.subscriptionKinds || []
            }));
        }
        
        DOM.selectUserListsPrimary.innerHTML = '';
        DOM.selectUserListsSecondary.innerHTML = html`<option value="" disabled selected>Wähle zweite Liste...</option>`;
        if (DOM.selectUserListsCompare) {
            DOM.selectUserListsCompare.innerHTML = html`<option value="" disabled selected>Wähle Vergleichsliste...</option>`;
        }
        
        if (state.userLists.length === 0) {
            DOM.selectUserListsPrimary.innerHTML = html`<option value="" disabled>Keine Listen auf deinem Konto gefunden</option>`;
            return;
        }
        
        const modLists = state.userLists.filter(l => l.purpose === 'app.bsky.graph.defs#modlist');
        const curateLists = state.userLists.filter(l => l.purpose === 'app.bsky.graph.defs#curatelist');
        
        function appendGroupedOptions(dropdown, defaultOptionHtml) {
            if (defaultOptionHtml) dropdown.innerHTML = defaultOptionHtml;
            else dropdown.innerHTML = '';
            
            if (modLists.length > 0) {
                const group = document.createElement('optgroup');
                group.label = '🛡️ Moderationslisten (Block/Mute)';
                modLists.forEach(l => {
                    const opt = document.createElement('option');
                    opt.value = l.uri;
                    opt.textContent = l.name;
                    group.appendChild(opt);
                });
                dropdown.appendChild(group);
            }
            
            if (curateLists.length > 0) {
                const group = document.createElement('optgroup');
                group.label = '🗂️ Kurationslisten (Starter Packs)';
                curateLists.forEach(l => {
                    const opt = document.createElement('option');
                    opt.value = l.uri;
                    opt.textContent = l.name;
                    group.appendChild(opt);
                });
                dropdown.appendChild(group);
            }
        }
        
        appendGroupedOptions(DOM.selectUserListsPrimary);
        appendGroupedOptions(DOM.selectUserListsSecondary, html`<option value="" disabled selected>Wähle zweite Liste...</option>`);
        if (DOM.selectUserListsCompare) {
            appendGroupedOptions(DOM.selectUserListsCompare, html`<option value="" disabled selected>Wähle Vergleichsliste...</option>`);
        }
        
        populateBlockerListsDropdown();
        window.dispatchEvent(new CustomEvent('cthulhu:lists-loaded'));
    } catch (err) {
        log(`Fehler beim Laden deiner Listen: ${getErrorMessage(err)}`, 'warning');
        DOM.selectUserListsPrimary.innerHTML = html`<option value="" disabled>Fehler beim Laden</option>`;
        populateBlockerListsDropdown();
    }
}
async function fetchListMembers() {
    const listUri = DOM.selectUserListsPrimary.value;
    if (!listUri) {
        alert('Bitte wähle zuerst eine primäre Liste aus!');
        return;
    }
    
    DOM.btnLoadListMembers.disabled = true;
    DOM.loadingLists.classList.remove('hidden');
    DOM.emptyLists.classList.add('hidden');
    DOM.listsListGrid.classList.add('hidden');
    
    const selectedList = state.userLists.find(l => l.uri === listUri);
    DOM.listMembersTitle.textContent = selectedList ? `Mitglieder der Liste: ${selectedList.name}` : 'Mitglieder der Liste';
    
    try {
        state.selectedListMembers = [];
        
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 600));
            
            let mockMembers = [];
            if (listUri.endsWith('list1')) {
                mockMembers = [
                    { did: 'did:plc:protected1', handle: 'protected-user.bsky.social', displayName: 'Protected Account 🛡️', relation: 'blocked', rkey: 'item1' },
                    { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social', displayName: 'Regular Troll', relation: 'mutual', rkey: 'item2' }
                ];
            } else {
                mockMembers = [
                    { did: 'did:plc:target3', handle: 'target-none.bsky.social', displayName: 'Target None (Bot)', relation: 'none', rkey: 'item3' }
                ];
            }
            
            state.selectedListMembers = mockMembers.map(m => {
                if (!state.detailedProfilesMap.has(m.did)) {
                    state.detailedProfilesMap.set(m.did, {
                        did: m.did,
                        description: 'List member description.',
                        postsCount: 120,
                        followersCount: 50,
                        followsCount: 10
                    });
                }
                const isProtected = state.whitelist.has(m.did) || m.relation === 'mutual' || m.relation === 'following';
                return {
                    did: m.did,
                    handle: m.handle,
                    displayName: m.displayName,
                    avatar: '',
                    relation: m.relation,
                    status: 'idle',
                    selected: false,
                    isProtected: isProtected,
                    rkey: m.rkey
                };
            });
            
        } else {
            let cursor = '';
            const items = [];
            do {
                let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(listUri)}&limit=100`;
                if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
                const res = await apiFetch(url);
                if (res.items) {
                    items.push(...res.items);
                }
                cursor = res.cursor;
            } while (cursor);
            
            const uniqueDids = items.map(it => it.subject.did);
            const profiles = await fetchDetailedProfiles(uniqueDids);
            
            const blockedDids = new Set(state.blockedUsers.filter(u => u.status !== 'unblocked').map(u => u.did));
            
            state.selectedListMembers = items.map(item => {
                const p = profiles.find(profile => profile.did === item.subject.did) || item.subject;
                
                let relation = 'none';
                if (blockedDids.has(p.did)) relation = 'blocked';
                else if (state.myFollows.has(p.did) && state.myFollowers.has(p.did)) relation = 'mutual';
                else if (state.myFollows.has(p.did)) relation = 'following';
                else if (state.myFollowers.has(p.did)) relation = 'follower';
                
                state.detailedProfilesMap.set(p.did, {
                    did: p.did,
                    description: p.description || '',
                    postsCount: p.postsCount || 0,
                    followersCount: p.followersCount || 0,
                    followsCount: p.followsCount || 0
                });
                
                const isProtected = state.whitelist.has(p.did) || relation === 'mutual' || relation === 'following';
                
                return {
                    did: p.did,
                    handle: p.handle,
                    displayName: p.displayName || p.handle,
                    avatar: p.avatar || '',
                    relation: relation,
                    status: 'idle',
                    selected: false,
                    isProtected: isProtected,
                    rkey: item.uri.split('/').pop()
                };
            });
        }
        
        updateListsStats();
        renderListMembers();
        
    } catch (err) {
        log(`Fehler beim Abrufen der Listenmitglieder: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    } finally {
        DOM.btnLoadListMembers.disabled = false;
        DOM.loadingLists.classList.add('hidden');
    }
}
export function updateListsStats() {
    DOM.statListsMembersCount.textContent = state.selectedListMembers.length;
    DOM.statListsSelected.textContent = state.selectedListMembers.filter(m => m.selected).length;
}
export function renderListMembers() {
    DOM.listsListGrid.innerHTML = '';
    DOM.listsVisibleCountBadge.textContent = `${state.selectedListMembers.length} geladen`;
    
    if (state.selectedListMembers.length === 0) {
        DOM.listsListGrid.classList.add('hidden');
        DOM.emptyLists.classList.remove('hidden');
        if (DOM.listsBatchControls) DOM.listsBatchControls.classList.add('hidden');
        return;
    }
    
    DOM.emptyLists.classList.add('hidden');
    DOM.listsListGrid.classList.remove('hidden');
    if (DOM.listsBatchControls) DOM.listsBatchControls.classList.remove('hidden');
    
    const hasProtected = state.selectedListMembers.some(m => m.isProtected);
    if (DOM.listsProtectionWarning) {
        if (hasProtected) {
            DOM.listsProtectionWarning.classList.remove('hidden');
        } else {
            DOM.listsProtectionWarning.classList.add('hidden');
        }
    }
    
    state.selectedListMembers.forEach((user, index) => {
        const card = document.createElement('div');
        
        let cardClass = 'block-item fade-in';
        let protectedBadge = '';
        
        if (user.isProtected) {
            cardClass += ' protected';
            protectedBadge = html`${protectedBadge}${html` <span class="block-status-badge protected">🔒 Geschützt</span>`}`;
        }
        if (user.diffStatus === 'added') {
            cardClass += ' diff-added';
            protectedBadge = html`${protectedBadge}${html` <span class="diff-badge added">Neu</span>`}`;
        } else if (user.diffStatus === 'removed') {
            cardClass += ' diff-removed';
            protectedBadge = html`${protectedBadge}${html` <span class="diff-badge removed">Entfernt</span>`}`;
        }
        
        let relationLabel = 'Keine';
        let badgeClass = 'block-status-badge none';
        if (user.relation === 'blocked') {
            relationLabel = 'Blockiert';
            badgeClass = 'block-status-badge blocked';
        } else if (user.relation === 'mutual') {
            relationLabel = 'Mutual';
            badgeClass = 'block-status-badge mutual';
        } else if (user.relation === 'following') {
            relationLabel = 'Folge ich';
            badgeClass = 'block-status-badge following';
        } else if (user.relation === 'follower') {
            relationLabel = 'Folgt mir';
            badgeClass = 'block-status-badge follower';
        }
        
        if (user.status === 'processing') {
            cardClass += ' processing';
            relationLabel = 'Verarbeite...';
            badgeClass = 'block-status-badge processing';
        } else if (user.status === 'error') {
            cardClass += ' error';
            relationLabel = 'Fehler';
            badgeClass = 'block-status-badge error';
        }
        
        card.className = cardClass;
        
        const details = state.detailedProfilesMap.get(user.did) || {};
        const bioHtml = details.description ? html`<div class="follower-bio" title="${details.description}">${details.description}</div>` : '';
        const statsHtml = html`
            <div class="follower-stats">
                <span>📝 ${details.postsCount || 0} Posts</span>
                <span>👤 ${details.followersCount || 0} Follower</span>
            </div>
        `;
        
        const avatarSrc = user.avatar || '';
        const avatarEl = avatarSrc 
            ? html`<img src="${safeUrl(avatarSrc)}" alt="Avatar" class="block-avatar" data-fallback="avatar">`
            : html`<div class="block-avatar avatar-placeholder"></div>`;
            
        const isCheckboxDisabled = state.isListsProcessing || user.status === 'processing';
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
function exportListJSON() {
    const listUri = DOM.selectUserListsPrimary.value;
    if (!listUri || state.selectedListMembers.length === 0) {
        alert('Keine Mitglieder geladen oder keine Liste ausgewählt.');
        return;
    }
    
    const selectedList = state.userLists.find(l => l.uri === listUri);
    const listName = selectedList ? selectedList.name : 'liste';
    
    const dataToExport = state.selectedListMembers.map(m => ({
        did: m.did,
        handle: m.handle,
        displayName: m.displayName
    }));
    
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().split('T')[0];
    
    a.href = url;
    a.download = `bluesky-list-${listName}-${date}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    log(`Liste "${listName}" mit ${dataToExport.length} Mitgliedern erfolgreich als JSON exportiert.`, 'success');
}
function exportListCSV() {
    const listUri = DOM.selectUserListsPrimary.value;
    if (!listUri || state.selectedListMembers.length === 0) {
        alert('Keine Mitglieder geladen oder keine Liste ausgewählt.');
        return;
    }
    
    const selectedList = state.userLists.find(l => l.uri === listUri);
    const listName = selectedList ? selectedList.name : 'liste';
    
    let csvContent = 'did,handle,displayName\n';
    state.selectedListMembers.forEach(m => {
        const did = m.did || '';
        const handle = m.handle || '';
        const displayName = (m.displayName || '').replace(/"/g, '""');
        csvContent += `"${did}","${handle}","${displayName}"\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().split('T')[0];
    
    a.href = url;
    a.download = `bluesky-list-${listName}-${date}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    log(`Liste "${listName}" mit ${state.selectedListMembers.length} Mitgliedern erfolgreich als CSV exportiert.`, 'success');
}
export function parseListContent(content, format) {
    let validEntries = [];
    if (format === 'json') {
        const imported = JSON.parse(content);
        if (!Array.isArray(imported)) {
            throw new Error('Ungültiges Dateiformat. Backup muss ein JSON-Array sein.');
        }
        validEntries = imported
            .filter(u => u && typeof u === 'object')
            .map(u => ({
                did: u.did || '',
                handle: u.handle || '',
                displayName: u.displayName || u.handle || ''
            }))
            .filter(u => u.did || u.handle);
    } else if (format === 'csv') {
        const lines = content.split(/\r?\n/);
        if (lines.length > 1) {
            const hasHeader = lines[0].toLowerCase().includes('did') || lines[0].toLowerCase().includes('handle');
            const startIdx = hasHeader ? 1 : 0;
            
            for (let i = startIdx; i < lines.length; i++) {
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
                    } else if ((char === ',' || char === ';') && !inQuotes) {
                        parts.push(current.trim());
                        current = '';
                    } else {
                        current += char;
                    }
                }
                parts.push(current.trim());
                
                if (parts.length > 0) {
                    let did = '';
                    let handle = '';
                    let displayName = '';
                    
                    for (const part of parts) {
                        if (part.startsWith('did:')) {
                            did = part;
                        } else if (part.includes('.') && !part.includes(' ') && !handle) {
                            handle = part.replace(/^@/, '');
                        } else if (part && !displayName && part !== did && part !== handle) {
                            displayName = part;
                        }
                    }
                    
                    if (!did && !handle) {
                        if (parts[0].startsWith('did:')) {
                            did = parts[0];
                            handle = parts[1] || '';
                        } else {
                            handle = parts[0].replace(/^@/, '');
                            did = parts[1] && parts[1].startsWith('did:') ? parts[1] : '';
                        }
                    }
                    
                    if (did || handle) {
                        validEntries.push({
                            did: did,
                            handle: handle || did,
                            displayName: displayName || handle || did
                        });
                    }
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
            
            validEntries.push({
                did: did,
                handle: handle || did,
                displayName: handle || did
            });
        }
    }
    return validEntries;
}
export async function executeImportFlow(validEntries, defaultListName) {
    if (validEntries.length === 0) {
        throw new Error('Keine gültigen Accounts im Backup gefunden.');
    }
    
    let resolvedCount = 0;
    let resolveFailedCount = 0;
    const entriesToProcess = [];
    const isMock = state.session && state.session.did === 'did:plc:testuser123';
    
    if (validEntries.some(e => !e.did)) {
        log('Einige Einträge haben keine DID. Löse Handles auf...', 'system');
        for (const entry of validEntries) {
            if (!entry.did && entry.handle) {
                if (isMock) {
                    entry.did = 'did:plc:mock_' + Math.random().toString(36).substr(2, 8);
                    resolvedCount++;
                    entriesToProcess.push(entry);
                } else {
                    try {
                        const res = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(entry.handle)}`);
                        entry.did = res.did;
                        resolvedCount++;
                        entriesToProcess.push(entry);
                    } catch (err) {
                        log(`Konnte Handle @${entry.handle} nicht auflösen: ${getErrorMessage(err)}`, 'warning');
                        resolveFailedCount++;
                    }
                }
            } else if (entry.did) {
                entriesToProcess.push(entry);
            }
        }
        log(`Handle-Auflösung abgeschlossen: ${resolvedCount} erfolgreich, ${resolveFailedCount} fehlgeschlagen.`, 'info');
    } else {
        entriesToProcess.push(...validEntries);
    }
    
    if (entriesToProcess.length === 0) {
        throw new Error('Keine gültigen Einträge mit auflösbaren DIDs vorhanden.');
    }
    
    // Check Vampirpflock protection for imported items
    let protectedCount = 0;
    const itemsToVerifyProtection = entriesToProcess.map(e => {
        let relation = 'none';
        if (state.myFollows.has(e.did) && state.myFollowers.has(e.did)) relation = 'mutual';
        else if (state.myFollows.has(e.did)) relation = 'following';
        else if (state.myFollowers.has(e.did)) relation = 'follower';
        
        const isProtected = state.whitelist.has(e.did) || relation === 'mutual' || relation === 'following';
        if (isProtected) protectedCount++;
        return { ...e, isProtected };
    });

    if (protectedCount > 0) {
        log(`Vampirpflock-Schutz: ${protectedCount} geschützte Accounts in der Importliste entdeckt.`, 'warning');
    }

    // Populate Modal Options
    DOM.importExistingListSelect.innerHTML = '';
    const myOwnLists = state.userLists.filter(l => l.uri.includes(state.session.did));
    if (myOwnLists.length === 0) {
        DOM.importModeMerge.disabled = true;
        const opt = document.createElement('option');
        opt.value = "";
        opt.textContent = "Keine eigenen Listen vorhanden";
        DOM.importExistingListSelect.appendChild(opt);
        DOM.importModeNew.checked = true;
        DOM.importNewNameContainer.classList.remove('hidden');
        DOM.importExistingContainer.classList.add('hidden');
    } else {
        DOM.importModeMerge.disabled = false;
        myOwnLists.forEach(l => {
            const opt = document.createElement('option');
            opt.value = l.uri;
            opt.textContent = l.name;
            DOM.importExistingListSelect.appendChild(opt);
        });
    }
    
    DOM.importNewListName.value = defaultListName || 'Importierte Liste';
    
    // Show Modal and wait for confirm/cancel
    const result = await new Promise((resolve) => {
        const onConfirm = () => {
            const mode = DOM.importModeNew.checked ? 'new' : 'merge';
            if (mode === 'new') {
                const newName = DOM.importNewListName.value.trim();
                if (!newName) {
                    alert('Bitte gib einen Namen für die neue Liste ein!');
                    return;
                }
                cleanup();
                resolve({ mode: 'new', name: newName });
            } else {
                const listUri = DOM.importExistingListSelect.value;
                if (!listUri) {
                    alert('Bitte wähle eine Liste aus!');
                    return;
                }
                cleanup();
                resolve({ mode: 'merge', uri: listUri });
            }
        };
        
        const onCancel = () => {
            cleanup();
            resolve(null);
        };
        
        const cleanup = () => {
            DOM.btnModalConfirm.removeEventListener('click', onConfirm);
            DOM.btnModalCancel.removeEventListener('click', onCancel);
            DOM.listImportModal.classList.add('hidden');
        };
        
        DOM.btnModalConfirm.addEventListener('click', onConfirm);
        DOM.btnModalCancel.addEventListener('click', onCancel);
        DOM.listImportModal.classList.remove('hidden');
    });
    
    if (!result) {
        log('Import abgebrochen durch den Benutzer.', 'warning');
        return;
    }
    
    let listUri = '';
    let listName = '';
    let existingDids = new Set();
    
    const isModlistPurpose = DOM.importNewListPurpose.value === 'app.bsky.graph.defs#modlist';
    let entriesToImport = [...itemsToVerifyProtection];
    if (protectedCount > 0 && isModlistPurpose) {
        if (!confirm(`Achtung: Die Liste enthält ${protectedCount} geschützte Profile. Möchtest du diese wirklich importieren (sie werden dann blockiert/stummgewählt)?`)) {
            entriesToImport = itemsToVerifyProtection.filter(e => !e.isProtected);
            log('Geschützte Profile aus Importliste entfernt.', 'info');
        }
    }
    
    if (result.mode === 'new') {
        listName = result.name;
        const purpose = DOM.importNewListPurpose.value;
        log(`Erstelle neue Liste "${listName}" mit ${entriesToImport.length} Mitgliedern auf deinem Account...`, 'system');
        
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            log(`[Mock] Liste "${listName}" erfolgreich erstellt.`, 'success');
            alert(`[Mock] Liste "${listName}" wurde erfolgreich mit ${entriesToImport.length} Mitgliedern erstellt!`);
            fetchMyLists();
            return;
        } else {
            const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.list',
                    record: {
                        $type: 'app.bsky.graph.list',
                        name: listName,
                        purpose: purpose,
                        description: 'Importiert mit C.T.H.U.L.H.U. aus Backup',
                        createdAt: new Date().toISOString()
                    }
                })
            });
            listUri = createListRes.uri;
            log(`Neue Liste erstellt: ${listUri}. Füge Mitglieder hinzu...`, 'info');
        }
    } else {
        listUri = result.uri;
        const foundList = state.userLists.find(l => l.uri === listUri);
        listName = foundList ? foundList.name : 'Bestehende Liste';
        const isList2Mod = foundList && foundList.purpose === 'app.bsky.graph.defs#modlist';
        
        if (protectedCount > 0 && isList2Mod) {
            if (!confirm(`Achtung: Du importierst in eine bestehende Moderationsliste. Möchtest du die ${protectedCount} geschützten Profile wirklich hinzufügen?`)) {
                entriesToImport = itemsToVerifyProtection.filter(e => !e.isProtected);
                log('Geschützte Profile aus Importliste entfernt.', 'info');
            }
        }
        
        log(`Führe Backup-Import mit bestehender Liste "${listName}" zusammen...`, 'system');
        
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            log(`[Mock] ${entriesToImport.length} Konten mit Liste "${listName}" zusammengeführt.`, 'success');
            alert(`[Mock] ${entriesToImport.length} Konten wurden erfolgreich mit der Liste "${listName}" zusammengeführt!`);
            return;
        }
        
        log('Lese bestehende Mitglieder ein, um Duplikate zu vermeiden...', 'info');
        try {
            let cursor = '';
            do {
                let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(listUri)}&limit=100`;
                if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
                const getRes = await apiFetch(url);
                if (getRes.items) {
                    getRes.items.forEach(it => existingDids.add(it.subject.did));
                }
                cursor = getRes.cursor;
            } while (cursor);
        } catch (getErr) {
            log(`Konnte bestehende Mitglieder nicht laden: ${getErrorMessage(getErr)}. Führe Import fort.`, 'warning');
        }
    }
    
    const toAdd = entriesToImport.filter(e => !existingDids.has(e.did));
    if (toAdd.length === 0) {
        log('Alle Konten aus dem Backup sind bereits in dieser Liste vorhanden.', 'info');
        alert('Alle Konten aus dem Backup sind bereits in dieser Liste vorhanden.');
        return;
    }
    
    log(`Füge ${toAdd.length} Konten zu "${listName}" hinzu...`, 'info');
    
    let successCount = 0;
    for (const item of toAdd) {
        try {
            await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.listitem',
                    record: {
                        $type: 'app.bsky.graph.listitem',
                        subject: item.did,
                        list: listUri,
                        createdAt: new Date().toISOString()
                    }
                })
            });
            log(`Hinzugefügt zu Liste: @${item.handle || item.did}`, 'success');
            successCount++;
            await new Promise(resolve => setTimeout(resolve, 100));
        } catch (itemErr) {
            log(`Fehler beim Hinzufügen von @${item.handle || item.did}: ${getErrorMessage(itemErr)}`, 'error');
        }
    }
    
    log(`Import erfolgreich beendet! ${successCount} von ${toAdd.length} Konten der Liste hinzugefügt.`, 'success');
    alert(`${successCount} Konten wurden erfolgreich der Liste "${listName}" hinzugefügt.`);
    fetchMyLists();
}
async function handleListImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (evt) => {
        try {
            const content = evt.target.result;
            let format = 'txt';
            if (file.name.endsWith('.json')) format = 'json';
            else if (file.name.endsWith('.csv')) format = 'csv';
            
            const validEntries = parseListContent(content, format);
            log(`Backup geladen: ${validEntries.length} Einträge gefunden.`, 'info');
            
            const defaultListName = file.name.split('.')[0].replace(/-/g, ' ');
            await executeImportFlow(validEntries, defaultListName);
            
        } catch (err) {
            alert(`Fehler beim Importieren: ${err.message}`);
            log(`Fehler beim Listen-Backup-Import: ${err.message}`, 'error');
        } finally {
            DOM.inputListsImportFile.value = '';
        }
    };
    reader.readAsText(file);
}
async function cloneSelectedList() {
    const listUri = DOM.selectUserListsPrimary.value;
    const newName = DOM.inputCloneListName.value.trim();
    
    if (!listUri) {
        alert('Bitte wähle zuerst eine primäre Liste zum Klonen aus!');
        return;
    }
    if (!newName) {
        alert('Bitte gib einen Namen für die neue geklonte Liste ein!');
        return;
    }
    
    DOM.btnListsClone.disabled = true;
    log(`Klone Liste auf Bluesky...`, 'system');
    
    try {
        const members = [...state.selectedListMembers];
        if (members.length === 0) {
            log('Die Liste hat keine Mitglieder zum Klonen.', 'warning');
            alert('Die Liste hat keine Mitglieder zum Klonen.');
            DOM.btnListsClone.disabled = false;
            return;
        }
        
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            log(`[Mock] Liste geklont unter dem Namen "${newName}" mit ${members.length} Mitgliedern.`, 'success');
            alert(`[Mock] Liste "${newName}" erfolgreich erstellt und geklont!`);
            DOM.inputCloneListName.value = '';
            
        } else {
            const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.list',
                    record: {
                        $type: 'app.bsky.graph.list',
                        name: newName,
                        purpose: 'app.bsky.graph.defs#curatelist',
                        description: 'Geklont mit C.T.H.U.L.H.U.',
                        createdAt: new Date().toISOString()
                    }
                })
            });
            const newListUri = createListRes.uri;
            log(`Neue Liste erstellt: ${newListUri}. Füge Mitglieder hinzu...`, 'info');
            
            for (const item of members) {
                await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                    method: 'POST',
                    body: JSON.stringify({
                        repo: state.session.did,
                        collection: 'app.bsky.graph.listitem',
                        record: {
                            $type: 'app.bsky.graph.listitem',
                            subject: item.did,
                            list: newListUri,
                            createdAt: new Date().toISOString()
                        }
                    })
                });
                log(`Füge hinzu: @${item.handle}`, 'success');
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            
            log(`Liste erfolgreich geklont!`, 'success');
            alert(`Liste "${newName}" wurde erfolgreich mit ${members.length} Mitgliedern geklont.`);
            DOM.inputCloneListName.value = '';
            fetchMyLists();
        }
    } catch (err) {
        log(`Fehler beim Klonen: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    } finally {
        DOM.btnListsClone.disabled = false;
    }
}
async function mergeSelectedLists() {
    const listUri1 = DOM.selectUserListsPrimary.value;
    const listUri2 = DOM.selectUserListsSecondary.value;
    const newName = DOM.inputMergeListName.value.trim();
    
    if (!listUri1 || !listUri2) {
        alert('Bitte wähle zwei Listen zum Zusammenführen aus!');
        return;
    }
    if (listUri1 === listUri2) {
        alert('Bitte wähle zwei unterschiedliche Listen aus!');
        return;
    }
    if (!newName) {
        alert('Bitte gib einen Namen für die zusammengeführte Liste ein!');
        return;
    }
    
    DOM.btnListsMerge.disabled = true;
    log(`Führe Listen zusammen...`, 'system');
    
    try {
        const isMock = state.session && state.session.did === 'did:plc:testuser123';
        let membersToMerge = [];
        
        if (isMock) {
            await new Promise(resolve => setTimeout(resolve, 800));
            membersToMerge = [
                { did: 'did:plc:protected1', handle: 'protected-user' },
                { did: 'did:plc:regular3', handle: 'regular-troll' },
                { did: 'did:plc:target3', handle: 'target-none' }
            ];
            log(`[Mock] Listen zusammengeführt unter dem Namen "${newName}" mit ${membersToMerge.length} Mitgliedern.`, 'success');
            alert(`[Mock] Liste "${newName}" erfolgreich zusammengeführt!`);
            DOM.inputMergeListName.value = '';
            
        } else {
            const items1 = [];
            let cursor = '';
            do {
                let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(listUri1)}&limit=100`;
                if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
                const res = await apiFetch(url);
                if (res.items) items1.push(...res.items);
                cursor = res.cursor;
            } while (cursor);
            
            const items2 = [];
            cursor = '';
            do {
                let url = `${state.session.serverUrl}/xrpc/app.bsky.graph.getList?list=${encodeURIComponent(listUri2)}&limit=100`;
                if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
                const res = await apiFetch(url);
                if (res.items) items2.push(...res.items);
                cursor = res.cursor;
            } while (cursor);
            
            const unionMap = new Map();
            items1.forEach(it => unionMap.set(it.subject.did, it.subject));
            items2.forEach(it => unionMap.set(it.subject.did, it.subject));
            
            membersToMerge = Array.from(unionMap.values());
            log(`${membersToMerge.length} einzigartige Mitglieder gefunden. Erstelle Liste...`, 'info');
            
            const createListRes = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                method: 'POST',
                body: JSON.stringify({
                    repo: state.session.did,
                    collection: 'app.bsky.graph.list',
                    record: {
                        $type: 'app.bsky.graph.list',
                        name: newName,
                        purpose: 'app.bsky.graph.defs#curatelist',
                        description: 'Zusammengeführt mit C.T.H.U.L.H.U.',
                        createdAt: new Date().toISOString()
                    }
                })
            });
            const newListUri = createListRes.uri;
            log(`Neue Liste erstellt: ${newListUri}. Füge Mitglieder hinzu...`, 'info');
            
            for (const item of membersToMerge) {
                await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.repo.createRecord`, {
                    method: 'POST',
                    body: JSON.stringify({
                        repo: state.session.did,
                        collection: 'app.bsky.graph.listitem',
                        record: {
                            $type: 'app.bsky.graph.listitem',
                            subject: item.did,
                            list: newListUri,
                            createdAt: new Date().toISOString()
                        }
                    })
                });
                log(`Füge hinzu: @${item.handle}`, 'success');
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            
            log(`Listen erfolgreich zusammengeführt!`, 'success');
            alert(`Liste "${newName}" wurde erfolgreich mit ${membersToMerge.length} Mitgliedern zusammengeführt.`);
            DOM.inputMergeListName.value = '';
            fetchMyLists();
        }
    } catch (err) {
        log(`Fehler beim Zusammenführen: ${getErrorMessage(err)}`, 'error');
        alert(`Fehler: ${getErrorMessage(err)}`);
    } finally {
        DOM.btnListsMerge.disabled = false;
    }
}