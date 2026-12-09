import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { accountLists, clearStoresForTests, defineStore, resetStores } from '../src/shared/store.js';

beforeEach(() => clearStoresForTests());

test('defineStore liefert ein eigenes Zustandsobjekt je Bereich', () => {
    const a = defineStore('a', () => ({ items: [], busy: false }));
    const b = defineStore('b', () => ({ items: [] }));
    a.items.push(1);
    assert.deepEqual(b.items, []);
    assert.throws(() => defineStore('a', () => ({})), /bereits definiert/);
});

test('resetStores setzt alle Bereiche zurück und behält das Objekt', () => {
    const a = defineStore('a', () => ({ items: [], busy: false, seen: new Set() }));
    const sameObject = a;
    a.items.push('x'); a.busy = true; a.seen.add('did'); a.extra = 'vom alten Konto';
    resetStores();
    assert.equal(a, sameObject, 'Importe zeigen weiter auf dasselbe Objekt');
    assert.deepEqual(a, { items: [], busy: false, seen: new Set() });
    assert.equal('extra' in a, false, 'nachträglich gesetzte Felder verschwinden');
});

test('jeder Reset liefert frische Arrays statt geteilter Anfangswerte', () => {
    const a = defineStore('a', () => ({ items: [] }));
    resetStores();
    const first = a.items;
    resetStores();
    assert.notEqual(a.items, first);
});

test('accountLists liefert die aktuellen Kontolisten aller Bereiche', () => {
    const a = defineStore('a', () => ({ candidates: [{ did: 'x' }], queue: [] }), { accountLists: ['candidates'] });
    defineStore('b', () => ({ followers: [] }), { accountLists: ['followers'] });
    assert.equal(accountLists().length, 2);
    a.candidates = [{ did: 'y' }];
    assert.equal(accountLists()[0][0].did, 'y', 'auch nach Neuzuweisung des Felds');
});
