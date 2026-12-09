import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SafetyCore as Core } from '../src/features/safety/safety-core.js';
const owner = 'did:plc:owner', user = { did: 'did:plc:target', handle: 'target.test' };
const makeJob = (action = 'block', users = [user]) => Core.createJob(owner, 'https://pds.test', action, users, false);
function harness(options = {}) {
    const records = { 'app.bsky.graph.block': [], 'app.bsky.graph.follow': [] }, calls = [], snapshots = [];
    let muted = false;
    const request = async (method, body, write) => {
        calls.push({ method, body: structuredClone(body), write });
        if (method.endsWith('listRecords')) return { records: structuredClone(records[body.collection]) };
        if (method.endsWith('getProfile')) return { viewer: { muted } };
        if (method.endsWith('createRecord')) {
            const record = { uri: `at://${owner}/${body.collection}/${body.rkey}`, value: body.record };
            records[body.collection].push(record);
            if (options.afterCreate) { const fn = options.afterCreate; options.afterCreate = null; fn(); }
            return { uri: record.uri };
        }
        if (method.endsWith('deleteRecord')) {
            records[body.collection] = records[body.collection].filter(r => !r.uri.endsWith('/' + body.rkey));
            if (options.afterDelete) { const fn = options.afterDelete; options.afterDelete = null; fn(); }
            return {};
        }
        if (method.endsWith('muteActor')) { muted = !method.endsWith('unmuteActor'); return {}; }
        throw new Error('Unexpected method ' + method);
    };
    const makeRunner = (extra = {}) => new Core.Runner({ request, save: job => { if (options.failSave) throw Error('Quota exceeded'); snapshots.push(structuredClone(job)); }, protect: () => [], ...extra });
    return { records, calls, snapshots, makeRunner, request, options };
}
test('protection varies by action and composes for convert and soft-block', () => {
    const rules = Core.defaults(), contacts = { whitelist: new Set([user.did]), following: new Set(), followers: new Set() };
    assert.deepEqual(Core.reasons('block', user.did, rules, contacts), ['Whitelist']);
    assert.deepEqual(Core.reasons('follow', user.did, rules, contacts), []);
    rules.convert.whitelist = false;
    assert.deepEqual(Core.reasons('convert', user.did, rules, contacts), ['Whitelist']);
    contacts.whitelist.clear(); contacts.following.add(user.did); contacts.followers.add(user.did);
    assert(Core.reasons('softblock', user.did, rules, contacts).includes('Gegenseitiger Kontakt'));
});
test('job deduplicates DIDs and persists no session secrets', () => {
    const job = makeJob('block', [user, { ...user, accessJwt: 'SECRET' }]);
    assert.equal(job.items.length, 1); assert(!JSON.stringify(job).includes('SECRET'));
});
test('server committed create but response lost: reload reconciles without duplicate', async () => {
    const h = harness({ afterCreate: () => { throw Error('Connection lost'); } });
    const job = makeJob(); await h.makeRunner().run(job);
    assert.equal(job.status, 'paused'); assert.equal(job.items[0].status, 'error');
    const recovered = structuredClone(h.snapshots.at(-1));
    await h.makeRunner().run(recovered);
    assert.equal(recovered.status, 'complete');
    assert.equal(h.calls.filter(c => c.method.endsWith('createRecord')).length, 1);
});
test('soft-block recovers after uncertain create and deletes only its temporary block', async () => {
    const h = harness({ afterCreate: () => { throw Error('Connection lost'); } }), job = makeJob('softblock');
    await h.makeRunner().run(job); assert.equal(job.items[0].phase, 'creating');
    await h.makeRunner().run(structuredClone(h.snapshots.at(-1)));
    assert.equal(h.records['app.bsky.graph.block'].length, 0);
    assert.equal(h.calls.filter(c => c.method.endsWith('createRecord')).length, 1);
});
test('soft-block recovers after uncertain deletion without blocking again', async () => {
    const h = harness({ afterDelete: () => { throw Error('Response lost'); } }), job = makeJob('softblock');
    await h.makeRunner().run(job); assert.equal(job.items[0].phase, 'deleting');
    await h.makeRunner().run(job); assert.equal(job.status, 'complete');
    assert.equal(h.calls.filter(c => c.method.endsWith('createRecord')).length, 1);
});
test('soft-block preserves pre-existing block', async () => {
    const h = harness(), job = makeJob('softblock');
    h.records['app.bsky.graph.block'].push({ uri: 'at://owner/app.bsky.graph.block/original', value: { subject: user.did } });
    await h.makeRunner().run(job); assert.equal(job.status, 'paused');
    assert.equal(h.calls.filter(c => c.write).length, 0);
});
test('changed protection on resume cleans temporary block before skipping', async () => {
    const h = harness({ afterCreate: () => { throw Error('Lost'); } }), job = makeJob('softblock');
    await h.makeRunner().run(job);
    await h.makeRunner({ protect: () => ['Whitelist'] }).run(job);
    assert.equal(job.items[0].status, 'skipped'); assert.equal(h.records['app.bsky.graph.block'].length, 0);
});
test('no writes if durable storage is unavailable', async () => {
    const h = harness({ failSave: true }); const job = makeJob();
    await h.makeRunner().run(job); assert.equal(h.calls.length, 0); assert.equal(job.status, 'paused');
});
test('simulation never contacts the API', async () => {
    const h = harness(), job = makeJob(); job.simulation = true;
    await h.makeRunner().run(job); assert.equal(h.calls.length, 0); assert.equal(job.status, 'complete');
});
test('a one-shot test hook pauses before execution and a clean resume completes', async () => {
    const h = harness(), job = makeJob(); job.simulation = true;
    let armed = true;
    await h.makeRunner({ beforeItem: async () => { if (armed) { armed = false; throw Error('Simulated timeout'); } } }).run(job);
    assert.equal(job.status, 'paused'); assert.equal(job.items[0].status, 'error'); assert.equal(h.calls.length, 0);
    await h.makeRunner().run(job);
    assert.equal(job.status, 'complete'); assert.equal(job.items[0].status, 'done');
});
test('pagination reconciles records beyond the first page', async () => {
    const h = harness(); let page = 0;
    const runner = h.makeRunner({ request: async (method, body, write) => {
        if (method.endsWith('listRecords') && body.collection.endsWith('.block')) {
            page++; return body.cursor ? { records: [{ uri: 'at://owner/app.bsky.graph.block/existing', value: { subject: user.did } }] } : { records: [], cursor: 'next' };
        }
        return h.request(method, body, write);
    } });
    await runner.run(makeJob()); assert.equal(page, 2); assert.equal(h.calls.filter(c => c.write).length, 0);
});
test('pause finishes current item; protected next item is skipped on resume', async () => {
    const h = harness(), job = makeJob('block', [user, { did: 'did:plc:second' }]); let runner;
    runner = h.makeRunner({ onChange: data => { if (data.items[0].status === 'done') runner.pause(); } });
    await runner.run(job); assert.equal(job.status, 'paused'); assert.equal(job.items[1].status, 'pending');
    await h.makeRunner({ protect: (_, did) => did.endsWith('second') ? ['Whitelist'] : [] }).run(job);
    assert.equal(job.status, 'complete'); assert.equal(job.items[1].status, 'skipped');
});
test('convert mutes before deleting the block; existing mute is not recorded as new', async () => {
    const h = harness(), job = makeJob('convert');
    h.records['app.bsky.graph.block'].push({ uri: 'at://owner/app.bsky.graph.block/original', value: { subject: user.did } });
    await h.makeRunner().run(job);
    const writes = h.calls.filter(c => c.write).map(c => c.method);
    assert.deepEqual(writes, ['app.bsky.graph.muteActor', 'com.atproto.repo.deleteRecord']);
    assert.deepEqual(job.items[0].changes, ['mute', 'unblock']);
    const second = makeJob('mute'); await h.makeRunner().run(second); assert.equal(second.items[0].changes, undefined);
});
