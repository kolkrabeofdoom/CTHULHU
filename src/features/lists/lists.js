// Listen-Manager: Verdrahtung der Bedienelemente.
import { exportListCSV, exportListJSON, handleListImport } from './list-backup.js';
import { cloneSelectedList, createStarterpackFromSelectedList, mergeSelectedLists } from './list-copy.js';
import { fetchListMembers } from './list-loading.js';
import { cancelListBatch, compareSelectedLists, handleSubscription, handleUnsubscribe, importListFromUrl, pauseListBatch, resumeListBatch, startListBatch } from './list-tools.js';
import { renderListMembers, updateListsStats } from './list-view.js';
import { DOM } from '../../shared/dom.js';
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
