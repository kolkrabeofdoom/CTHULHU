'use strict';
const TimedMuteCore = (() => {
    const VERSION = 1;
    const empty = () => ({ version: VERSION, entries: [] });
    function validStore(store) {
        return store?.version === VERSION && Array.isArray(store.entries) ? structuredClone(store) : empty();
    }
    function prepare(store, job, now = Date.now()) {
        const result = validStore(store);
        if (!job?.id || !['mute', 'convert'].includes(job.action) || !job.expiresAt) return result;
        const expires = Date.parse(job.expiresAt);
        if (!Number.isFinite(expires) || expires <= now) throw new Error('Der Ablaufzeitpunkt muss in der Zukunft liegen.');
        const existing = new Set(result.entries.filter(entry => entry.jobId === job.id).map(entry => entry.did));
        for (const item of job.items) if (!existing.has(item.did)) result.entries.push({
            id: `${job.id}:${item.did}`, jobId: job.id, did: item.did, handle: item.handle,
            expiresAt: new Date(expires).toISOString(), status: 'pending', createdAt: new Date(now).toISOString(), lastError: ''
        });
        return result;
    }
    function sync(store, job) {
        const result = validStore(store);
        if (!job?.id) return result;
        if (job.action === 'unmute') {
            const completed = new Set(job.items.filter(item => item.status === 'done').map(item => item.did));
            result.entries = result.entries.filter(entry => !completed.has(entry.did));
            return result;
        }
        if (job.action === 'mute' && !job.expiresAt) {
            const completed = new Set(job.items.filter(item => item.status === 'done').map(item => item.did));
            result.entries = result.entries.filter(entry => !completed.has(entry.did));
            return result;
        }
        if (!['mute', 'convert'].includes(job.action) || !job.expiresAt) return result;
        const items = new Map(job.items.map(item => [item.did, item]));
        for (const entry of result.entries.filter(entry => entry.jobId === job.id)) {
            const item = items.get(entry.did);
            if (item?.status === 'done' && item.changes?.includes('mute')) entry.status = 'armed';
            if (['skipped'].includes(item?.status)) entry.status = 'discard';
        }
        if (['complete', 'cancelled'].includes(job.status)) {
            for (const entry of result.entries.filter(entry => entry.jobId === job.id && entry.status === 'pending')) entry.status = 'discard';
        }
        result.entries = result.entries.filter(entry => entry.status !== 'discard');
        return result;
    }
    function due(store, now = Date.now()) {
        return validStore(store).entries.filter(entry => entry.status === 'armed' && Date.parse(entry.expiresAt) <= now)
            .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
    }
    return { VERSION, empty, validStore, prepare, sync, due };
})();
if (typeof module !== 'undefined') module.exports = TimedMuteCore;
