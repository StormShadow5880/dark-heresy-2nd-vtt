import test from 'node:test';
import assert from 'node:assert/strict';
import { rowView } from '../src/module/rules/market/row-view.mjs';
import { buildEntry } from '../src/module/rules/market/catalog.mjs';
import { emptyAvailability, entryKey, record } from '../src/module/rules/market/availability-store.mjs';

const entry = (o = {}) => buildEntry({ uuid: 'u1', name: 'Thing', type: 'tool', system: { price: 100, availability: 'Scarce', craftsmanship: 'Common', ...o } });
const ctx = (o = {}) => ({ trade: { ok: true, profile: 'agrarian' }, stored: emptyAvailability(), areaId: 'w', visitId: 'v1', now: 10, routesOpen: true, buyFactor: 100, ...o });

test('no location / no trade', () => {
    assert.equal(rowView(entry(), ctx({ trade: { ok: false, reason: 'no-location' } })).status, 'noLocation');
    assert.equal(rowView(entry(), ctx({ trade: { ok: false, reason: 'trade-disabled' } })).status, 'tradeDisabled');
});
test('unchecked, found, failed with wait, retry after a new visit', () => {
    assert.equal(rowView(entry(), ctx()).status, 'unchecked');
    const e = entry();
    const key = entryKey(e.key, e.variant);
    const ok = record(emptyAvailability(), 'w', key, { success: true, visitId: 'v1', attemptedAt: 1 });
    assert.equal(rowView(e, ctx({ stored: ok })).status, 'found');
    const bad = record(emptyAvailability(), 'w', key, { success: false, visitId: 'v1', attemptedAt: 1 });
    assert.equal(rowView(e, ctx({ stored: bad })).status, 'outOfStock');
    assert.equal(rowView(e, ctx({ stored: bad, visitId: 'v2' })).status, 'retryPossible');
});
test('GM sees always / exotic; a player without a result sees unchecked', () => {
    assert.equal(rowView(entry({ availability: 'Ubiquitous' }), ctx()).status, 'always');
    assert.equal(rowView(entry({ availability: 'Unique' }), ctx()).status, 'exotic');
    assert.equal(rowView(entry({ availability: 'Ubiquitous' }), ctx({ hidden: true })).status, 'unchecked');
    assert.equal(rowView(entry({ availability: 'Unique' }), ctx({ hidden: true })).status, 'unchecked');
});
test('missing data and price at the place', () => {
    assert.equal(rowView(entry({ availability: 'Strange' }), ctx()).status, 'missingData');
    assert.equal(rowView(entry({ price: 0 }), ctx()).status, 'missingData');
    assert.equal(rowView(entry({ price: 101 }), ctx({ buyFactor: 150 })).price, 152);
    assert.equal(rowView(entry({ craftsmanship: 'Poor' }), ctx()).price, 50);
});
