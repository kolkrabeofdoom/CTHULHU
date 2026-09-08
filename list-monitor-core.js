'use strict';
const ListMonitorCore = (() => {
    const VERSION = 1;
    function normalizeMembers(members) {
        const result = new Map();
        for (const member of members || []) {
            if (!member || typeof member.did !== 'string' || !member.did.startsWith('did:')) continue;
            result.set(member.did, {
                did: member.did,
                handle: typeof member.handle === 'string' ? member.handle : member.did,
                displayName: typeof member.displayName === 'string' ? member.displayName : ''
            });
        }
        return [...result.values()].sort((a, b) => a.did.localeCompare(b.did));
    }
    function createSnapshot(list, members, capturedAt = new Date().toISOString()) {
        if (!list?.uri || !list?.name) throw new Error('Liste ohne URI oder Namen kann nicht gespeichert werden.');
        return { version: VERSION, listUri: list.uri, listName: list.name, subscriptionKinds: [...new Set(list.subscriptionKinds || [])], capturedAt, members: normalizeMembers(members) };
    }
    function compare(previous, current, contactReasons = () => []) {
        if (!previous || previous.version !== VERSION || previous.listUri !== current.listUri) throw new Error('Vergleichsbasis ist ungültig oder gehört zu einer anderen Liste.');
        const before = new Map(previous.members.map(member => [member.did, member]));
        const after = new Map(current.members.map(member => [member.did, member]));
        const changes = [];
        for (const [did, member] of after) if (!before.has(did)) changes.push({ type: 'added', ...member, contactReasons: [...new Set(contactReasons(did) || [])] });
        for (const [did, member] of before) if (!after.has(did)) changes.push({ type: 'removed', ...member, contactReasons: [...new Set(contactReasons(did) || [])] });
        changes.sort((a, b) => a.type.localeCompare(b.type) || a.did.localeCompare(b.did));
        return { id: `${current.capturedAt}:${current.listUri}`, listUri: current.listUri, listName: current.listName,
            subscriptionKinds: current.subscriptionKinds, from: previous.capturedAt, to: current.capturedAt, changes,
            added: changes.filter(change => change.type === 'added').length,
            removed: changes.filter(change => change.type === 'removed').length,
            contacts: changes.filter(change => change.contactReasons.length).length };
    }
    function record(store, list, members, contactReasons, capturedAt = new Date().toISOString()) {
        const safeStore = store?.version === VERSION && store.lists && typeof store.lists === 'object' ? structuredClone(store) : { version: VERSION, lists: {} };
        const current = createSnapshot(list, members, capturedAt), old = safeStore.lists[list.uri];
        const event = old?.snapshot ? compare(old.snapshot, current, contactReasons) : null;
        const history = old?.history || [];
        if (event?.changes.length) history.unshift(event);
        safeStore.lists[list.uri] = { snapshot: current, history: history.slice(0, 20) };
        return { store: safeStore, baselineCreated: !old?.snapshot, event };
    }
    return { VERSION, normalizeMembers, createSnapshot, compare, record };
})();
if (typeof module !== 'undefined') module.exports = ListMonitorCore;
