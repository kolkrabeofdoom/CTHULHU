// Handles und DIDs auflösen.
import { apiFetch } from './api.js';
import { state } from './state.js';

export async function resolveHandleOrDid(actor) {
    if (actor.startsWith('did:')) return actor;
    const res = await apiFetch(`${state.session.serverUrl}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`);
    return res.did;
}