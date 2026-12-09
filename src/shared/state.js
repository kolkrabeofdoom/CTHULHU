// Gemeinsamer Anwendungszustand: nur, was mehrere Arbeitsbereiche brauchen.
// Zustand, der nur einem Bereich gehört, liegt in dessen *-state.js (siehe store.js).

export const state = {
    session: null,              // { did, accessJwt, handle, displayName, avatar, serverUrl }
    abortController: null,      // bricht laufende Ladevorgänge ab (Abmelden, Abbrechen)
    isDryRun: false,            // Simulationsmodus für alle Massenaktionen

    // Eigenes Konto
    blockedUsers: [],           // [{ did, handle, displayName, avatar, rkey, status, selected }]
    whitelist: new Set(),       // DIDs geschützter Konten
    myFollows: new Set(),       // DIDs, denen das Konto folgt
    myFollowers: new Set(),     // DIDs, die dem Konto folgen
    myFollowsRkeys: new Map(),  // DID -> rkey des Follow-Eintrags
    myFollowsLoaded: false,
    myFollowersLoaded: false,
    userLists: [],              // [{ uri, rkey, name, purpose, description }]

    // Zwischenspeicher und Verlauf
    detailedProfilesMap: new Map(), // DID -> Profildetails (Bio, Zähler)
    actionHistory: [],          // [{ id, type, description, timestamp, targets: [] }]
    savedProfiles: []           // gespeicherte Profile für den Kontowechsel
};
