import { MAX_BATCH, createWrite, deleteWrite, writeCost } from '../../shared/batch-writes-core.js';
import { collectPages } from '../../shared/paginate-core.js';
import { t } from '../../shared/i18n.js';

/* Shared, durable execution for account batch actions. No credentials are persisted. */
export const SafetyCore = (() => {
    // Record-based actions go out in bundles via applyWrites; mutes and soft-blocks stay per account.
    const BATCHED = { block: 'app.bsky.graph.block', unblock: 'app.bsky.graph.block', follow: 'app.bsky.graph.follow', unfollow: 'app.bsky.graph.follow' };
    const rkeyOf = record => record.uri.split('/').pop();
    // Endgültige Antworten zum Zielkonto: deaktiviert, gesperrt oder nicht (mehr) vorhanden.
    // Solche Konten werden übersprungen statt den Auftrag bei jedem Fortsetzen erneut anzuhalten.
    const GONE = ['AccountDeactivated', 'AccountTakedown', 'InvalidRequest', 'NotFound', 'ProfileNotFound'];
    const unavailable = error => (error?.status === 400 || error?.status === 404) && GONE.includes(error.code);
    const labels = { block: t('safety.blockieren'), unblock: t('safety.entblocken'), mute: t('safety.stummschalten'), unmute: t('safety.stummschaltung_aufheben'), follow: t('safety.folgen'), unfollow: t('safety.entfolgen'), softblock: t('safety.soft_block'), convert: t('safety.block_in_stummschaltung_umwandeln') };
    const defaults = () => Object.fromEntries(Object.keys(labels).map(action => [action, {
        whitelist: action !== 'follow', mutual: ['block', 'unfollow', 'softblock'].includes(action),
        following: action === 'block', follower: action === 'block'
    }]));
    function reasons(action, did, rules, contacts) {
        // Soft-Block nutzt nur seine eigene Zeile: Die Block-Regel „folgt mir“ träfe sonst jedes Ziel,
        // denn Soft-Block-Ziele sind immer eigene Follower.
        const actions = action === 'convert' ? ['convert', 'mute', 'unblock'] : [action];
        const found = new Set();
        for (const name of actions) {
            const rule = rules[name];
            if (rule.whitelist && contacts.whitelist.has(did)) found.add(t('safety.reason_whitelist'));
            if (rule.mutual && contacts.following.has(did) && contacts.followers.has(did)) found.add(t('safety.reason_mutual'));
            if (rule.following && contacts.following.has(did)) found.add(t('safety.reason_following'));
            if (rule.follower && contacts.followers.has(did)) found.add(t('safety.reason_follower'));
        }
        return [...found];
    }
    function createJob(owner, server, action, users, simulation) {
        if (!labels[action]) throw new Error(t('safety.unbekannte_aktion'));
        return { version: 1, id: crypto.randomUUID(), owner, server, action, simulation, status: 'paused', createdAt: new Date().toISOString(),
            items: [...new Map(users.map(u => [u.did, u])).values()].map(u => ({ did: u.did, handle: u.handle || u.did,
                ...(typeof u.rkey === 'string' && u.rkey ? { rkey: u.rkey } : {}),
                status: 'pending', key: 'cth-' + crypto.randomUUID(), phase: 'initial' })) };
    }
    class Runner {
        constructor({ request, save, protect, beforeItem = async () => {}, onChange = () => {}, onDone = () => {}, batchSize = MAX_BATCH }) {
            Object.assign(this, { request, save, protect, beforeItem, onChange, onDone, batchSize });
            this.running = false;
        }
        // Erst dauerhaft speichern, dann melden: Schlägt das Speichern fehl, wird nichts gesendet.
        async persist(job) { await this.save(job); this.onChange(job); }
        async records(collection) {
            const { items } = await collectPages(
                cursor => this.request('com.atproto.repo.listRecords', { repo: this.job.owner, collection, limit: 100, ...(cursor ? { cursor } : {}) }),
                'records',
                { repeatedCursorError: () => new Error(t('safety.wiederholter_cursor_beim_kontoabgleich')) });
            return items;
        }
        async refresh() {
            this.blocks = await this.records('app.bsky.graph.block');
            this.follows = await this.records('app.bsky.graph.follow');
        }
        async create(collection, item, records) {
            if (records.some(r => r.value.subject === item.did)) return false;
            await this.changed(item, this.job.action === 'softblock' ? 'softblock' : collection.endsWith('.block') ? 'block' : 'follow');
            const value = { $type: collection, subject: item.did, createdAt: this.job.createdAt };
            const result = await this.request('com.atproto.repo.createRecord', { repo: this.job.owner, collection, rkey: item.key, record: value }, true);
            records.push({ uri: result.uri, value });
            return true;
        }
        async remove(collection, item, records, onlyKey) {
            for (const record of [...records].filter(r => r.value.subject === item.did && (!onlyKey || r.uri.split('/').pop() === onlyKey))) {
                if (!onlyKey) await this.changed(item, collection.endsWith('.block') ? 'unblock' : 'unfollow');
                await this.request('com.atproto.repo.deleteRecord', { repo: this.job.owner, collection, rkey: record.uri.split('/').pop() }, true);
                records.splice(records.indexOf(record), 1);
            }
        }
        async changed(item, type) {
            item.changes ||= [];
            if (!item.changes.includes(type)) { item.changes.push(type); await this.persist(this.job); }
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
                let profile;
                try { profile = await this.request('app.bsky.actor.getProfile', { actor: item.did }); }
                catch (error) {
                    if (!unavailable(error)) throw error;
                    return t('safety.konto_nicht_verfuegbar_uebersprungen', { reason: error.code || error.status });
                }
                if (action === 'unmute') {
                    if (profile.viewer?.muted) { await this.changed(item, 'unmute'); await this.request('app.bsky.graph.unmuteActor', { actor: item.did }, true); }
                } else if (!profile.viewer?.muted) {
                    await this.changed(item, 'mute'); await this.request('app.bsky.graph.muteActor', { actor: item.did }, true);
                }
                if (action === 'convert') await this.remove(block, item, this.blocks);
            }
            if (action === 'softblock') {
                // A pre-existing block belongs to the user; never remove it as a temporary block.
                const existing = this.blocks.filter(r => r.value.subject === item.did);
                if (existing.some(r => r.uri.split('/').pop() !== item.key)) throw new Error(t('safety.bereits_blockiert_bestehenden_block_unve'));
                if (item.phase === 'initial') { item.phase = 'creating'; await this.persist(this.job); }
                if (item.phase === 'creating') {
                    await this.create(block, item, this.blocks);
                    item.phase = 'deleting'; await this.persist(this.job);
                }
                await this.remove(block, item, this.blocks, item.key);
            }
        }
        // One bundle: check protection and test hooks per account, then send all changes at once.
        // A failing hook ends the bundle early; accounts before it are still sent.
        async runBatch(job) {
            const action = job.action, collection = BATCHED[action];
            const records = collection.endsWith('.block') ? this.blocks : this.follows;
            const creating = action === 'block' || action === 'follow';
            const batch = [], writes = [];
            let failure = null;
            for (const item of job.items) {
                if (batch.length >= this.batchSize) break;
                if (['done', 'skipped'].includes(item.status)) continue;
                const protectedBy = await this.protect(action, item.did);
                if (protectedBy.length) { item.status = 'skipped'; item.error = protectedBy.join(', '); continue; }
                try { await this.beforeItem(job, item); } catch (error) { failure = { item, error }; break; }
                const existing = records.filter(r => r.value.subject === item.did);
                let ops;
                if (creating) ops = existing.length ? [] : [createWrite(collection, { $type: collection, subject: item.did, createdAt: job.createdAt }, item.key)];
                else if (existing.length) ops = existing.map(r => deleteWrite(collection, rkeyOf(r)));
                // Phantom-Block (AppView kennt ihn, das Repository nicht): erst anlegen, dann löschen,
                // damit die Löschung im Netzwerk ankommt. Beides im selben Bündel, also ganz oder gar nicht.
                else if (action === 'unblock') {
                    const rkey = item.rkey || item.key;
                    ops = [createWrite(collection, { $type: collection, subject: item.did, createdAt: new Date().toISOString() }, rkey), deleteWrite(collection, rkey)];
                } else ops = [];
                if (ops.length) { item.changes ||= []; if (!item.changes.includes(action)) item.changes.push(action); }
                item.status = 'running'; item.error = '';
                batch.push(item); writes.push(...ops);
            }
            if (!batch.length && !failure) { await this.persist(job); return false; }
            await this.persist(job); // Planned changes are durable before anything is sent.
            if (writes.length) {
                try {
                    await this.request('com.atproto.repo.applyWrites', { repo: job.owner, writes }, true, { rateCost: writeCost(writes) });
                } catch (error) {
                    for (const item of batch) { item.status = 'error'; item.error = error.message; }
                    await this.persist(job);
                    throw error; // Uncertain: resume reconciles with the repository first.
                }
                for (const write of writes) {
                    if (write.$type.endsWith('#create')) records.push({ uri: `at://${job.owner}/${collection}/${write.rkey}`, value: write.value });
                    else { const index = records.findIndex(r => rkeyOf(r) === write.rkey); if (index >= 0) records.splice(index, 1); }
                }
            }
            for (const item of batch) item.status = 'done';
            await this.persist(job);
            if (failure) {
                failure.item.status = 'error'; failure.item.error = failure.error.message; await this.persist(job);
                throw failure.error;
            }
            return true;
        }
        async run(job) {
            if (this.running) return;
            this.running = true; this.job = job; this.pauseRequested = false;
            try {
                job.status = 'running'; job.error = ''; await this.persist(job);
                if (!job.simulation) await this.refresh();
                if (!job.simulation && BATCHED[job.action]) {
                    while (!this.pauseRequested && await this.runBatch(job)) { /* next bundle */ }
                }
                else for (const item of job.items) {
                    if (this.pauseRequested) break;
                    if (['done', 'skipped'].includes(item.status)) continue;
                    const protectedBy = await this.protect(job.action, item.did);
                    if (protectedBy.length) {
                        // Temporary blocks must be cleaned up even if protection changed after interruption.
                        if (!job.simulation && job.action === 'softblock' && item.phase !== 'initial') await this.remove('app.bsky.graph.block', item, this.blocks, item.key);
                        item.status = 'skipped'; item.error = protectedBy.join(', '); await this.persist(job); continue;
                    }
                    item.status = 'running'; item.error = ''; await this.persist(job);
                    try {
                        await this.beforeItem(job, item);
                        const skipped = await this.execute(item);
                        if (skipped) { item.status = 'skipped'; item.error = skipped; } else item.status = 'done';
                        await this.persist(job);
                    } catch (error) {
                        item.status = 'error'; item.error = error.message; await this.persist(job);
                        throw error; // Stop on uncertainty; resume always reconciles first.
                    }
                    await new Promise(resolve => setTimeout(resolve, 100));
                }
                job.status = job.items.every(i => ['done', 'skipped'].includes(i.status)) ? 'complete' : 'paused';
                await this.persist(job);
                if (job.status === 'complete') this.onDone(job);
            } catch (error) {
                job.status = 'paused'; job.error = error.message;
                try { await this.persist(job); } catch (_) { this.onChange(job); }
            } finally { this.running = false; this.onChange(job); }
        }
        pause() { this.pauseRequested = true; }
    }
    return { labels, defaults, reasons, createJob, Runner, BATCHED, unavailable };
})();
