import test from 'node:test';
import assert from 'node:assert/strict';
import { prerollMarket } from '../src/module/rules/market/preroll.mjs';
import { emptyAvailability, entryKey, lookup } from '../src/module/rules/market/availability-store.mjs';
import { buildEntry } from '../src/module/rules/market/catalog.mjs';
import { evaluate } from '../src/module/rules/market/availability.mjs';

const e = (name, availability, o = {}) => buildEntry({ uuid: `u.${name}`, name, type: 'tool', system: { price: 100, availability, craftsmanship: 'Common', ...o } });
const evalFor = (entry) => ({ evaluation: evaluate({ baseTier: entry.baseTier, craftsmanship: entry.craftsmanship, profile: 'agrarian' }) });
const base = (o) => ({ evaluateEntry: evalFor, stored: emptyAvailability(), areaId: 'w', visitId: 'v1', now: 10, routesOpen: true, roll: () => 10, by: 'u', ...o });

test('one roll per item for everybody: found, failed, always, exotic', () => {
    const entries = [e('A', 'Scarce'), e('B', 'Abundant'), e('C', 'Unique'), e('D', 'Ubiquitous')];
    const r = prerollMarket(base({ entries, roll: () => 90 }));
    assert.equal(lookup(r.state, 'w', entryKey('u.A', 'standard')).success, false); // 45 % vs 90
    assert.equal(lookup(r.state, 'w', entryKey('u.D', 'standard')).success, true); // always
    assert.equal(lookup(r.state, 'w', entryKey('u.C', 'standard')).success, false); // exotic: only by the GM
    assert.equal(r.rolled, 1); // only A needs a roll; B (Abundant) is a sure thing on an agrarian world
    const low = prerollMarket(base({ entries, roll: () => 1 }));
    assert.equal(lookup(low.state, 'w', entryKey('u.A', 'standard')).success, true);
});

test('a second run changes nothing in the same visit; a new visit rolls the failures again; found stays', () => {
    const entries = [e('A', 'Scarce'), e('B', 'Scarce')];
    let n = 0;
    const r1 = prerollMarket(base({ entries, roll: () => (n++ === 0 ? 1 : 99) })); // A found, B failed
    const r2 = prerollMarket(base({ entries, stored: r1.state, roll: () => 1 }));
    assert.equal(r2.rolled, 0);
    assert.deepEqual(r2.state, r1.state);
    const r3 = prerollMarket(base({ entries, stored: r1.state, visitId: 'v2', roll: () => 1 }));
    assert.equal(r3.rolled, 1); // only B
    assert.equal(lookup(r3.state, 'w', entryKey('u.B', 'standard')).success, true);
});

test('items without price or data, and items the executor decides, are skipped', () => {
    const entries = [e('NoPrice', 'Scarce', { price: 0 }), e('NoData', 'Strange'), e('Auth', 'Scarce')];
    const r = prerollMarket(base({ entries, evaluateEntry: (x) => ({ ...evalFor(x), skip: x.name === 'Auth' }) }));
    assert.deepEqual([r.rolled, r.skipped], [0, 3]);
    assert.deepEqual(r.state, emptyAvailability());
});
