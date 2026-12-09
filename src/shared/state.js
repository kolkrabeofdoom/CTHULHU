// Gemeinsamer Anwendungszustand.

// Application State
export const state = {
    session: null,       // { did, accessJwt, handle, displayName, avatar, serverUrl }
    blockedUsers: [],    // Array of { did, handle, displayName, avatar, rkey, status, selected }
    repoRkeys: new Set(),// Set of rkeys that actually exist in the PDS repository
    isProcessing: false,
    isPaused: false,
    abortController: null,
    queue: [],           // Queue of user DIDs remaining to unblock
    runTotal: 0,         // Total to unblock in current run
    stats: {
        total: 0,
        selected: 0,
        success: 0,
        error: 0
    },
    isDryRun: false,
    activeWorker: null,
    whitelist: new Set(), // Set of DIDs that are whitelisted and protected
    savedProfiles: [],    // List of saved profiles for Multi-Account manager
    // Follower Copier Feature additions
    myFollows: new Set(),       // Set of DIDs followed by logged-in user
    myFollowers: new Set(),     // Set of DIDs following the logged-in user
    myFollowsRkeys: new Map(),  // Map of DID -> follow record key (rkey)
    myFollowsLoaded: false,
    myFollowersLoaded: false,
    targetFollowers: [],        // Loaded target followers: [{ did, handle, displayName, avatar, relation, status, selected }]
    targetCursor: '',           // Pagination cursor for target followers
    targetSourceTargetDid: '',  // Resolved DID for target followers
    isFetchingFollowers: false,
    followQueue: [],            // Queue of DIDs to follow
    followRunTotal: 0,
    isFollowProcessing: false,
    isFollowPaused: false,
    
    // Advanced Follower Tools Additions
    followerMode: 'copy',       // 'copy' (Follower kopieren) or 'clean' (Unfollow-Cleaner)
    detailedProfilesMap: new Map(), // Map of DID -> detailed profile object

    // Four New Tabs State
    overlapFollowers: [],        // [{ did, handle, displayName, avatar, relation, status, selected, targetsFollowed: [] }]
    ghostFollowers: [],          // [{ did, handle, displayName, avatar, relation, status, selected }]
    authorPosts: [],             // [{ uri, cid, text, createdAt }]
    selectedPostReplies: [],     // [{ did, handle, displayName, avatar, relation, status, selected, replyText, isSpam }]
    userLists: [],               // [{ uri, rkey, name, purpose, description }]
    selectedListMembers: [],     // [{ did, handle, displayName, avatar, relation, status, selected, rkey }]
    listsQueue: [],
    listsRunTotal: 0,
    isListsProcessing: false,
    isListsPaused: false,

    // C.T.H.U.L.H.U. v1.3.0 Additions
    timelineActors: [],          // [{ did, handle, displayName, avatar, relation, status, selected, postsCount, repostCount, quoteCount }]
    actionHistory: [],           // [{ id, type, description, timestamp, targets: [] }]

    // Blocker Tab Additions
    blockerCandidates: [],       // [{ did, handle, displayName, avatar, relation, status, selected }]
    blockerCursor: '',
    isBlockerFetching: false,
    blockerSource: '',           // 'followers' or 'likes'
    blockerSourceTarget: '',     // The target handle or post URL
    blockerQueue: [],
    blockerRunTotal: 0,
    isBlockerProcessing: false,
    isBlockerPaused: false,
    
    // Import/Restore state additions
    usersToRestore: [],
    restoreStats: {
        success: 0,
        error: 0,
        total: 0,
        successfullyBlocked: []
    }
};