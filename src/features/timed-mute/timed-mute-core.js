import { t } from '../../shared/i18n.js';

export const TimedMuteCore = (() => {
    const VERSION = 1;
    const MAX_ATTEMPTS = 10, RETRY_BASE_MS = 60000, RETRY_MAX_MS = 3600000;
    const empty = () => ({ version: VERSION, entries: [] });
    function validStore(store) {
        return store?.version === VERSION && Array.isArray(store.entries) ? structuredClone(store) : empty();
    }
    function prepare(store, job, now = Date.now()) {
        const result = validStore(store);
        if (!job?.id || !['mute', 'convert'].includes(job.action) || !job.expiresAt) return result;
        const expires = Date.parse(job.expiresAt);
        if (!Number.isFinite(expires) || expires <= now) throw new Error(t('timedmute.der_ablaufzeitpunkt_muss_in_der'));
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
        const completed = new Set(job.items.filter(item => item.status === 'done').map(item => item.did));
        // Aufheben oder dauerhaft stummschalten ersetzt jeden Zeitplan für diese Konten.
        if (job.action === 'unmute' || (['mute', 'convert'].includes(job.action) && !job.expiresAt)) {
            result.entries = result.entries.filter(entry => !completed.has(entry.did));
            return result;
        }
        if (!['mute', 'convert'].includes(job.action)) return result;
        const items = new Map(job.items.map(item => [item.did, item]));
        const finished = ['complete', 'cancelled'].includes(job.status);
        // Der neueste Auftrag gewinnt: ältere Zeitpläne für dasselbe Konto fallen weg.
        const arm = entry => {
            entry.status = 'armed';
            for (const other of result.entries) if (other !== entry && other.did === entry.did) other.status = 'discard';
        };
        for (const entry of result.entries.filter(entry => entry.jobId === job.id && entry.status === 'pending')) {
            const item = items.get(entry.did);
            const mutedByJob = !!item?.changes?.includes('mute');
            // War das Konto schon stummgeschaltet, gilt der neue Zeitpunkt nur, wenn auch die alte
            // Stummschaltung eine zeitlich begrenzte von hier war; eine dauerhafte bleibt dauerhaft.
            const timedBefore = result.entries.some(other => other.did === entry.did && other.jobId !== job.id);
            if (item?.status === 'done' && (mutedByJob || timedBefore)) arm(entry);
            else if (item?.status === 'done' || item?.status === 'skipped') entry.status = 'discard';
            // Abgebrochen nach gesendeter Stummschaltung: lieber später aufheben als dauerhaft lassen.
            else if (finished) { if (mutedByJob) arm(entry); else entry.status = 'discard'; }
        }
        result.entries = result.entries.filter(entry => entry.status !== 'discard');
        return result;
    }
    // Wartezeit nach einem Fehlschlag: 1 Minute, verdoppelt bis höchstens 1 Stunde.
    const retryDelay = attempts => Math.min(RETRY_BASE_MS * 2 ** Math.max(0, attempts - 1), RETRY_MAX_MS);
    function fail(store, id, message, now = Date.now()) {
        const result = validStore(store), entry = result.entries.find(item => item.id === id);
        if (!entry) return result;
        entry.attempts = (entry.attempts || 0) + 1; entry.lastError = message;
        if (entry.attempts >= MAX_ATTEMPTS) { entry.status = 'failed'; delete entry.retryAt; }
        else entry.retryAt = new Date(now + retryDelay(entry.attempts)).toISOString();
        return result;
    }
    function remove(store, id) {
        const result = validStore(store);
        result.entries = result.entries.filter(entry => entry.id !== id);
        return result;
    }
    // Manuell geprüft werden auch Einträge in der Wartezeit und endgültig fehlgeschlagene.
    function due(store, now = Date.now(), { manual = false } = {}) {
        return validStore(store).entries.filter(entry => (entry.status === 'armed' && Date.parse(entry.expiresAt) <= now
            && (manual || !entry.retryAt || Date.parse(entry.retryAt) <= now)) || (manual && entry.status === 'failed'))
            .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
    }
    // Nächster Prüfzeitpunkt (ms) oder null: Ablaufzeit bzw. späterer Wiederholungszeitpunkt.
    function nextRun(store) {
        const times = validStore(store).entries.filter(entry => entry.status === 'armed')
            .map(entry => Math.max(Date.parse(entry.expiresAt), entry.retryAt ? Date.parse(entry.retryAt) : 0))
            .filter(Number.isFinite);
        return times.length ? Math.min(...times) : null;
    }
    return { VERSION, MAX_ATTEMPTS, empty, validStore, prepare, sync, fail, remove, due, nextRun };
})();
