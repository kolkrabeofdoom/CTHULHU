/* Shared, durable execution for account batch actions. No credentials are persisted. */
'use strict';
const SafetyCore = (() => {
    const labels = { block: 'Blockieren', unblock: 'Entblocken', mute: 'Stummschalten', unmute: 'Stummschaltung aufheben', follow: 'Folgen', unfollow: 'Entfolgen', softblock: 'Soft-Block', convert: 'Block in Stummschaltung umwandeln' };
    const defaults = () => Object.fromEntries(Object.keys(labels).map(action => [action, {
        whitelist: action !== 'follow', mutual: ['block', 'unfollow', 'softblock'].includes(action),
        following: action === 'block', follower: action === 'block'
    }]));
    function reasons(action, did, rules, contacts) {
        const actions = action === 'convert' ? ['convert', 'mute', 'unblock'] : action === 'softblock' ? ['softblock', 'block'] : [action];
        const found = new Set();
        for (const name of actions) {
            const rule = rules[name];
            if (rule.whitelist && contacts.whitelist.has(did)) found.add('Whitelist');
            if (rule.mutual && contacts.following.has(did) && contacts.followers.has(did)) found.add('Gegenseitiger Kontakt');
            if (rule.following && contacts.following.has(did)) found.add('Gefolgtes Konto');
            if (rule.follower && contacts.followers.has(did)) found.add('Folgt dir');
        }
        return [...found];
    }
    function createJob(owner, server, action, users, simulation) {
        if (!labels[action]) throw new Error('Unbekannte Aktion');
        return { version: 1, id: crypto.randomUUID(), owner, server, action, simulation, status: 'paused', createdAt: new Date().toISOString(),
            items: [...new Map(users.map(u => [u.did, u])).values()].map(u => ({ did: u.did, handle: u.handle || u.did,
                status: 'pending', key: 'cth-' + crypto.randomUUID(), phase: 'initial' })) };
    }
    class Runner {
        constructor({ request, save, protect, beforeItem = async () => {}, onChange = () => {}, onDone = () => {} }) {
            Object.assign(this, { request, save, protect, beforeItem, onChange, onDone });
            this.running = false;
        }
        persist(job) { this.save(job); this.onChange(job); }
        async records(collection) {
            const records = [];
            const cursors = new Set();
            let cursor = '';
            do {
                const data = await this.request('com.atproto.repo.listRecords', { repo: this.job.owner, collection, limit: 100, ...(cursor ? { cursor } : {}) });
                records.push(...(data.records || []));
                cursor = data.cursor;
                if (cursor && cursors.has(cursor)) throw new Error('Wiederholter Cursor beim Kontoabgleich');
                cursors.add(cursor);
            } while (cursor);
            return records;
        }
        async refresh() {
            this.blocks = await this.records('app.bsky.graph.block');
            this.follows = await this.records('app.bsky.graph.follow');
        }
        async create(collection, item, records) {
            if (records.some(r => r.value.subject === item.did)) return false;
            this.changed(item, this.job.action === 'softblock' ? 'softblock' : collection.endsWith('.block') ? 'block' : 'follow');
            const value = { $type: collection, subject: item.did, createdAt: this.job.createdAt };
            const result = await this.request('com.atproto.repo.createRecord', { repo: this.job.owner, collection, rkey: item.key, record: value }, true);
            records.push({ uri: result.uri, value });
            return true;
        }
        async remove(collection, item, records, onlyKey) {
            for (const record of [...records].filter(r => r.value.subject === item.did && (!onlyKey || r.uri.split('/').pop() === onlyKey))) {
                if (!onlyKey) this.changed(item, collection.endsWith('.block') ? 'unblock' : 'unfollow');
                await this.request('com.atproto.repo.deleteRecord', { repo: this.job.owner, collection, rkey: record.uri.split('/').pop() }, true);
                records.splice(records.indexOf(record), 1);
            }
        }
        changed(item, type) {
            item.changes ||= [];
            if (!item.changes.includes(type)) { item.changes.push(type); this.persist(this.job); }
        }
        async execute(item) {
            const action = this.job.action;
            if (this.job.simulation) { await new Promise(resolve => setTimeout(resolve, 150)); return; }
            const block = 'app.bsky.graph.block', follow = 'app.bsky.graph.follow';
            if (action === 'block') await this.create(block, item, this.blocks);
            if (action === 'follow') await this.create(follow, item, this.follows);
            if (action === 'unblock') await this.remove(block, item, this.blocks);
            if (action === 'unfollow') await this.remove(follow, item, this.follows);
            if (action === 'mute' || action === 'convert' || action === 'unmute') {
                const profile = await this.request('app.bsky.actor.getProfile', { actor: item.did });
                if (action === 'unmute') {
                    if (profile.viewer?.muted) { this.changed(item, 'unmute'); await this.request('app.bsky.graph.unmuteActor', { actor: item.did }, true); }
                } else if (!profile.viewer?.muted) {
                    this.changed(item, 'mute'); await this.request('app.bsky.graph.muteActor', { actor: item.did }, true);
                }
                if (action === 'convert') await this.remove(block, item, this.blocks);
            }
            if (action === 'softblock') {
                // A pre-existing block belongs to the user; never remove it as a temporary block.
                const existing = this.blocks.filter(r => r.value.subject === item.did);
                if (existing.some(r => r.uri.split('/').pop() !== item.key)) throw new Error('Bereits blockiert: bestehenden Block unverändert gelassen.');
                if (item.phase === 'initial') { item.phase = 'creating'; this.persist(this.job); }
                if (item.phase === 'creating') {
                    await this.create(block, item, this.blocks);
                    item.phase = 'deleting'; this.persist(this.job);
                }
                await this.remove(block, item, this.blocks, item.key);
            }
        }
        async run(job) {
            if (this.running) return;
            this.running = true; this.job = job; this.pauseRequested = false;
            try {
                job.status = 'running'; job.error = ''; this.persist(job);
                if (!job.simulation) await this.refresh();
                for (const item of job.items) {
                    if (this.pauseRequested) break;
                    if (['done', 'skipped'].includes(item.status)) continue;
                    const protectedBy = await this.protect(job.action, item.did);
                    if (protectedBy.length) {
                        // Temporary blocks must be cleaned up even if protection changed after interruption.
                        if (!job.simulation && job.action === 'softblock' && item.phase !== 'initial') await this.remove('app.bsky.graph.block', item, this.blocks, item.key);
                        item.status = 'skipped'; item.error = protectedBy.join(', '); this.persist(job); continue;
                    }
                    item.status = 'running'; item.error = ''; this.persist(job);
                    try {
                        await this.beforeItem(job, item);
                        await this.execute(item);
                        item.status = 'done'; this.persist(job);
                    } catch (error) {
                        item.status = 'error'; item.error = error.message; this.persist(job);
                        throw error; // Stop on uncertainty; resume always reconciles first.
                    }
                    await new Promise(resolve => setTimeout(resolve, 100));
                }
                job.status = job.items.every(i => ['done', 'skipped'].includes(i.status)) ? 'complete' : 'paused';
                this.persist(job);
                if (job.status === 'complete') this.onDone(job);
            } catch (error) {
                job.status = 'paused'; job.error = error.message;
                try { this.persist(job); } catch (_) { this.onChange(job); }
            } finally { this.running = false; this.onChange(job); }
        }
        pause() { this.pauseRequested = true; }
    }
    return { labels, defaults, reasons, createJob, Runner };
})();
if (typeof module !== 'undefined') module.exports = SafetyCore;
