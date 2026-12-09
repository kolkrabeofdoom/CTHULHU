// Demo-Daten für den Testmodus (?test=1).
import { showDemoProfiles } from '../features/auth/saved-profiles.js';
import { renderBlocklist, updateStats } from '../features/blocklist/blocklist-view.js';
import { renderActionHistory } from '../features/history/history.js';
import { blocklistState } from '../features/blocklist/blocklist-state.js';
import { DOM } from '../shared/dom.js';
import { state } from '../shared/state.js';
import { t } from '../shared/i18n.js';

export function startDemoMode() {
    state.session = {
        serverUrl: 'https://bsky.social',
        did: 'did:plc:testuser123',
        handle: 'testuser.bsky.social',
        displayName: 'Test User',
        avatar: ''
    };
    state.whitelist = new Set(['did:plc:protected1']);
    blocklistState.repoRkeys = new Set(['rkey1', 'rkey3']);
    state.blockedUsers = [
        {
            did: 'did:plc:protected1',
            handle: 'protected-user.bsky.social',
            displayName: 'Protected Account 🛡️',
            avatar: '',
            rkey: 'rkey1',
            indexedAt: '2026-06-15T12:00:00.000Z',
            status: 'blocked',
            selected: false
        },
        {
            did: 'did:plc:phantom2',
            handle: 'phantom-spammer.bsky.social',
            displayName: 'Phantom Spammer 👻',
            avatar: '',
            rkey: 'rkey2',
            indexedAt: '2026-05-20T08:30:00.000Z',
            status: 'blocked',
            selected: false
        },
        {
            did: 'did:plc:regular3',
            handle: 'regular-troll.bsky.social',
            displayName: 'Regular Troll',
            avatar: '',
            rkey: 'rkey3',
            indexedAt: '2026-06-22T22:15:00.000Z',
            status: 'blocked',
            selected: false
        },
        {
            did: 'did:plc:inactive4',
            handle: 'handle.invalid',
            displayName: '',
            avatar: '',
            rkey: 'rkey4',
            indexedAt: '2026-04-10T14:00:00.000Z',
            status: 'blocked',
            selected: false
        }
    ];
    
    // Mock follows and followers
    state.myFollows = new Set(['did:plc:protected1', 'did:plc:regular3', 'did:plc:target1', 'did:plc:mutual1']);
    state.myFollowers = new Set(['did:plc:regular3', 'did:plc:target2', 'did:plc:mutual1']);
    state.myFollowsRkeys = new Map([
        ['did:plc:protected1', 'rkey-follow-protected1'],
        ['did:plc:regular3', 'rkey-follow-regular3'],
        ['did:plc:target1', 'rkey-follow-target1']
    ]);
    state.myFollowsLoaded = true;
    state.myFollowersLoaded = true;
    
    // Show workspace
    DOM.loginSection.classList.add('hidden');
    DOM.workspaceSection.classList.remove('hidden');
    DOM.userDisplayName.textContent = state.session.displayName;
    DOM.userHandle.textContent = `@${state.session.handle}`;
    
    // Set status text for owns in test mode
    DOM.ownDataStatusText.textContent = t('demo.bereit', { size: state.myFollowers.size, size2: state.myFollows.size });
    
    // Beispielprofile nur anzeigen; die echten gespeicherten Profile bleiben unangetastet.
    showDemoProfiles([
        { did: 'did:plc:u1', handle: 'alice.bsky.social', displayName: 'Alice', avatar: '', serverUrl: 'https://bsky.social' },
        { did: 'did:plc:u2', handle: 'bob.bsky.social', displayName: 'Bob', avatar: '', serverUrl: 'https://bsky.social' }
    ]);
    
    // Pre-populate mock action history
    state.actionHistory = [
        {
            id: 'action_mock1',
            type: 'unfollow',
            description: t('demo.massen_entfolgen_2_inaktive_accounts'),
            timestamp: new Date(Date.now() - 3600000).toISOString(),
            targets: [
                { did: 'did:plc:regular3', handle: 'regular-troll.bsky.social' },
                { did: 'did:plc:target2', handle: 'target-follower.bsky.social' }
            ]
        },
        {
            id: 'action_mock2',
            type: 'block',
            description: t('demo.massen_block_1_kommentar_spammer'),
            timestamp: new Date(Date.now() - 7200000).toISOString(),
            targets: [
                { did: 'did:plc:phantom2', handle: 'phantom-spammer.bsky.social' }
            ]
        }
    ];
    
    updateStats();
    renderBlocklist();
    renderActionHistory();
}
