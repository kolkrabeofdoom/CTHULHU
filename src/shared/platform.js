// Unterschiede zwischen Browser- und Desktop-Version (Tauri) an einer Stelle.
//
// Im Browser sind alle Desktop-Funktionen wirkungslos; der Rest der Anwendung
// muss nicht wissen, wo er läuft.
import { invoke } from '@tauri-apps/api/core';

export const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

// Bluesky-Sitzung im Betriebssystem-Tresor (Windows: Anmeldeinformations-Manager,
// Linux: Secret Service wie GNOME Schlüsselbund oder KWallet).
// Gespeichert werden Server, DID, Handle und Refresh-Token – nie das Passwort.
export const secureSession = {
    available: isDesktop,
    async load() {
        if (!isDesktop) return null;
        return invoke('session_load');
    },
    async save({ serverUrl, did, handle, refreshJwt }) {
        if (!isDesktop) return;
        await invoke('session_save', { session: { serverUrl, did, handle, refreshJwt } });
    },
    async clear() {
        if (!isDesktop) return;
        await invoke('session_clear');
    }
};

export async function openExternal(url) {
    if (!/^https:\/\//i.test(url)) return;
    if (isDesktop) {
        const { openUrl } = await import('@tauri-apps/plugin-opener');
        await openUrl(url);
    } else {
        window.open(url, '_blank', 'noopener,noreferrer');
    }
}

export async function onDownloadFinished(callback) {
    if (!isDesktop) return () => {};
    const { listen } = await import('@tauri-apps/api/event');
    return listen('cthulhu://download', event => {
        const [success, path] = event.payload || [];
        callback(Boolean(success), path || '');
    });
}
