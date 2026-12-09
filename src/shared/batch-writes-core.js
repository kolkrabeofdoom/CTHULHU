/*
 * Gebündelte Schreibzugriffe über com.atproto.repo.applyWrites.
 *
 * Statt jeden Block, Follow oder Listeneintrag einzeln zu senden, gehen bis zu
 * MAX_BATCH Änderungen in einer Anfrage an den Server. Der Server führt ein
 * Bündel ganz oder gar nicht aus; nach einem Fehler ist also klar, dass von
 * diesem Bündel nichts angekommen ist – es sei denn, die Antwort ging verloren.
 * Deshalb gleicht die Warteschlange vor dem Fortsetzen immer erst ab.
 *
 * Das Ratenlimit zählt weiterhin jede einzelne Änderung (Erstellen 3 Punkte,
 * Löschen 1 Punkt). writeCost liefert die Summe, damit die Vorab-Bremse ein
 * ganzes Bündel berücksichtigt.
 *
 * Reine Logik ohne DOM und ohne fetch, damit sie in Node getestet werden kann.
 */

// applyWrites erlaubt 200 Änderungen; 50 halten Fortschritt und Wiederholung kleinteilig.
export const MAX_BATCH = 50;

const POINTS = { create: 3, update: 2, delete: 1 };

export function createWrite(collection, value, rkey) {
    return { $type: 'com.atproto.repo.applyWrites#create', collection, ...(rkey ? { rkey } : {}), value };
}

export function deleteWrite(collection, rkey) {
    return { $type: 'com.atproto.repo.applyWrites#delete', collection, rkey };
}

export function writeCost(writes) {
    return writes.reduce((sum, write) => sum + (POINTS[write.$type.split('#')[1]] || 1), 0);
}

export function chunk(items, size = MAX_BATCH) {
    const chunks = [];
    for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
    return chunks;
}

export const BatchWritesCore = { MAX_BATCH, createWrite, deleteWrite, writeCost, chunk };
