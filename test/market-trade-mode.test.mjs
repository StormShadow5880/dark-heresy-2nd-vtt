import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/module/rules/market/trade-mode.mjs';
import { activate, deactivate, emptyState, startVisit, removeLocation, addLocation, newLocation } from '../src/module/rules/market/location-model.mjs';

const market = { locationId: 'L1', visitId: 'V1' };
const eff = (over) => T.effectiveMode({ trade: { mode: 'open', exceptions: [] }, hasLocation: true, gmPresent: true, market, ...over });

test('the matrix of the order: what each mode allows', () => {
    const rows = {
        browse: [1, 1, 1], preview: [1, 1, 1], order: [0, 1, 1], buy: [0, 0, 1], sell: [0, 0, 1],
        requisitionPrepare: [0, 1, 1], requisitionExecute: [0, 0, 1], gmRequest: [0, 1, 1], cancelOrder: [1, 1, 1],
    };
    for (const [action, want] of Object.entries(rows)) assert.deepEqual(T.MODES.map((m) => (T.mayDo(m, action) ? 1 : 0)), want, action);
});

test('no location or a broken mode: closed; open without a GM: orders; closed stays closed without a GM', () => {
    assert.equal(eff({ hasLocation: false }), 'closed');
    assert.equal(eff({ trade: { mode: 'nonsense' } }), 'closed');
    assert.equal(eff({ trade: undefined }), 'closed');
    assert.equal(eff({ gmPresent: false }), 'orders');
    assert.equal(eff({ trade: { mode: 'closed' }, gmPresent: false }), 'closed');
    assert.equal(eff({ trade: { mode: 'orders' }, gmPresent: false }), 'orders');
});

test('an exception is for one character, one market and one visit, and only raises', () => {
    const closed = { mode: 'closed', exceptions: [] };
    const t = T.grantException(closed, { id: 'e1', actorId: 'A', mode: 'open', locationId: 'L1', visitId: 'V1' });
    assert.equal(eff({ trade: t, actorId: 'A' }), 'open');
    assert.equal(eff({ trade: t, actorId: 'B' }), 'closed');
    assert.equal(eff({ trade: t, actorId: 'A', market: { locationId: 'L2', visitId: 'V1' } }), 'closed');
    assert.equal(eff({ trade: t, actorId: 'A', market: { locationId: 'L1', visitId: 'V2' } }), 'closed');
    assert.equal(eff({ trade: t, actorId: 'A', gmPresent: false }), 'orders', 'direct trade still needs a GM');
    const lower = T.grantException({ mode: 'open', exceptions: [] }, { id: 'e2', actorId: 'A', mode: 'orders', locationId: 'L1', visitId: 'V1' });
    assert.equal(eff({ trade: lower, actorId: 'A' }), 'open', 'an exception never lowers');
    assert.deepEqual(T.revokeException(t, 'e1').exceptions, []);
    assert.deepEqual(T.grantException(closed, { id: 'x', actorId: 'A', mode: 'closed', locationId: 'L1', visitId: 'V1' }), closed, 'invalid exception ignored');
});

test('every client request type has an action', () => {
    for (const type of ['market-check', 'market-order', 'market-service', 'sale-search', 'sale-push', 'sale-accept', 'sale-cancel', 'acq-request', 'acq-approve', 'acq-decline', 'market-preroll', 'market-undo']) assert.ok(T.ACTION_OF_REQUEST[type], type);
    assert.equal(T.mayDo('closed', T.ACTION_OF_REQUEST['market-order']), false);
    assert.equal(T.mayDo('orders', T.ACTION_OF_REQUEST['market-order']), false, 'a direct purchase is not an order');
});

test('a change of place or visit closes the trade and drops every exception; editing does not', () => {
    let s = emptyState();
    assert.equal(s.trade.mode, 'closed');
    s = addLocation(s, newLocation('L1'));
    s = addLocation(s, newLocation('L2'));
    s = activate(s, 'L1', { newVisitId: 'V1' });
    s = { ...s, trade: T.grantException(T.setMode(s.trade, 'open'), { id: 'e', actorId: 'A', mode: 'open', locationId: 'L1', visitId: 'V1' }) };
    const same = activate(s, 'L1', { newVisitId: 'V9' });
    assert.equal(same.trade.mode, 'open', 'the same place, the same visit');
    assert.equal(activate(s, 'L2', { newVisitId: 'V2' }).trade.mode, 'closed');
    assert.deepEqual(activate(s, 'L2', { newVisitId: 'V2' }).trade.exceptions, []);
    assert.equal(startVisit(s, 'V3').trade.mode, 'closed');
    assert.equal(deactivate(s).trade.mode, 'closed');
    assert.equal(removeLocation(s, 'L1').trade.mode, 'closed');
    assert.equal(removeLocation(s, 'L2').trade.mode, 'open', 'another place was removed: nothing changed');
});

test('no new availability roll while the trade is closed; the requisition is only prepared in orders mode and executed when open', () => {
    assert.equal(T.mayDo('closed', T.ACTION_OF_REQUEST['market-check']), false);
    assert.equal(T.mayDo('orders', T.ACTION_OF_REQUEST['market-check']), true);
    assert.equal(T.mayDo('orders', T.ACTION_OF_REQUEST['acq-request']), true);
    assert.equal(T.mayDo('orders', T.ACTION_OF_REQUEST['acq-approve']), false);
    assert.equal(T.mayDo('open', T.ACTION_OF_REQUEST['acq-approve']), true);
    assert.equal(T.refusedKey('check'), 'orders');
});

test('a requisition release is bound to character, item, quality, quantity and visit', async () => {
    const R = await import('../src/module/rules/market/release.mjs');
    let loc = R.release({}, { key: 'U', actorId: 'A', once: true, id: 'r1', quality: 'good', qty: 2, visitId: 'V1' });
    const f = (over) => R.findRelease(loc, { uuid: 'U', quality: 'good', qty: 1, visitId: 'V1', ...over }, 'A');
    assert.ok(f({}));
    assert.equal(f({ quality: 'best' }), null);
    assert.equal(f({ qty: 3 }), null);
    assert.equal(f({ visitId: 'V2' }), null);
    assert.equal(R.findRelease(loc, { uuid: 'U', quality: 'good', qty: 1, visitId: 'V1' }, 'B'), null);
    assert.equal(R.findRelease(loc, { uuid: 'X', quality: 'good', qty: 1, visitId: 'V1' }, 'A'), null);
    loc = R.release({}, { key: 'U', actorId: null, once: false, id: 'r2' });
    assert.ok(R.findRelease(loc, { uuid: 'U', quality: 'best', qty: 9, visitId: 'V9' }, 'B'), 'a plain GM release has no binding');
});
