import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/module/rules/market/merchants.mjs';

let n = 0;
const id = () => `r${++n}`;
const merchant = (over = {}, rows = [{ ...M.newRow('a', 'u1', 'Sword'), quantity: 3 }]) => M.cleanMerchant({ id: 'm1', name: 'Trader', open: true, rows, ...over });

test('a merchant is cleaned: unknown fields vanish, numbers are clamped, rows unique', () => {
    const m = M.cleanMerchant({ id: 'm', name: 'x'.repeat(500), priceFactor: -5, rows: [{ id: 'a', quantity: -3, quality: 'legendary', hack: 1 }, { id: 'a' }, null], evil: true });
    assert.equal(m.name.length, 80);
    assert.equal(m.priceFactor, 1);
    assert.equal(m.rows.length, 1);
    assert.deepEqual([m.rows[0].quantity, m.rows[0].quality, m.rows[0].hack], [0, 'common', undefined]);
    assert.equal(m.evil, undefined);
    assert.equal(M.cleanMerchant({}), null);
});

test('prices: central calculation, fixed final price, free', () => {
    const m = merchant({ priceFactor: 150 });
    const row = m.rows[0];
    assert.equal(M.unitPrice(m, row, 100), 150);
    assert.equal(M.unitPrice(m, { ...row, quality: 'good' }, 100), 300, 'quality ×2, then the factor');
    assert.equal(M.unitPrice(m, { ...row, priceMode: 'fixed', fixedPrice: 77 }, 100), 77, 'a fixed price is final: no factor');
    assert.equal(M.unitPrice(m, { ...row, priceMode: 'free' }, 100), 0);
    assert.equal(M.unitPrice(m, { ...row, priceMode: 'fixed', fixedPrice: 0 }, 100), null);
    assert.equal(M.unitPrice(m, row, 0), null, 'an item without a price is not for sale');
});

test('purchase: access, closed, quantity, stock, limits, funds', () => {
    const m = merchant({}, [{ ...M.newRow('a', 'u1', 'Sword'), quantity: 3, perCharLimit: 2 }]);
    const p = (over = {}, mm = m) => M.planPurchase(mm, { rowId: 'a', qty: 1, actorId: 'A', balance: 1000, listPrice: 100, ...over });
    assert.deepEqual([p().ok, p().unit, p().total], [true, 100, 100]);
    assert.equal(p({ qty: 3 }).reason, 'limit');
    assert.equal(p({ qty: 4 }).reason, 'stock');
    assert.equal(p({ qty: 0 }).reason, 'qty');
    assert.equal(p({ qty: 1.5 }).reason, 'qty');
    assert.equal(p({ rowId: 'zzz' }).reason, 'row');
    assert.equal(p({ balance: 50 }).reason, 'funds');
    assert.equal(p({}, merchant({ open: false })).reason, 'closed');
    assert.equal(p({}, merchant({ active: false })).reason, 'closed');
    assert.equal(p({ actorId: 'B' }, merchant({ access: 'selected', actors: ['A'] })).reason, 'access');
    assert.equal(p({}, merchant({ access: 'selected', actors: ['A'] })).ok, true);
});

test('a sale lowers the stock and counts per character; the limit holds; undo restores', () => {
    let m = merchant({}, [{ ...M.newRow('a', 'u1', 'Sword'), quantity: 3, perCharLimit: 2 }]);
    m = M.applySale(m, { rowId: 'a', qty: 2, actorId: 'A', total: 200 });
    assert.deepEqual([m.rows[0].quantity, m.rows[0].sold, m.rows[0].soldBy.A], [1, 2, 2]);
    assert.equal(M.planPurchase(m, { rowId: 'a', qty: 1, actorId: 'A', balance: 999, listPrice: 100 }).reason, 'limit');
    assert.equal(M.planPurchase(m, { rowId: 'a', qty: 1, actorId: 'B', balance: 999, listPrice: 100 }).ok, true, 'another character is not limited by A');
    const back = M.revertSale(m, { rowId: 'a', qty: 2, actorId: 'A', total: 200 });
    assert.deepEqual([back.rows[0].quantity, back.rows[0].sold, back.rows[0].soldBy.A], [3, 0, undefined]);
    const unlimited = merchant({}, [{ ...M.newRow('a', 'u'), unlimited: true, quantity: 0 }]);
    assert.equal(M.planPurchase(unlimited, { rowId: 'a', qty: 50, actorId: 'A', balance: 1e6, listPrice: 5 }).ok, true);
    assert.equal(M.applySale(unlimited, { rowId: 'a', qty: 50, actorId: 'A' }).rows[0].quantity, 0);
});

test('a merchant has its own stock: sold out stays sold out; two merchants do not share', () => {
    const one = M.applySale(merchant({ id: 'm1' }, [{ ...M.newRow('a', 'u1'), quantity: 1 }]), { rowId: 'a', qty: 1, actorId: 'A' });
    const two = merchant({ id: 'm2' }, [{ ...M.newRow('a', 'u1'), quantity: 1 }]);
    assert.equal(M.planPurchase(one, { rowId: 'a', qty: 1, actorId: 'B', balance: 99, listPrice: 5 }).reason, 'stock');
    assert.equal(M.planPurchase(two, { rowId: 'a', qty: 1, actorId: 'B', balance: 99, listPrice: 5 }).ok, true);
});

test('a duplicate is independent: new ids, no history, no limits used, closed', () => {
    let m = merchant({}, [{ ...M.newRow('a', 'u1', 'Sword'), quantity: 3, perCharLimit: 2 }]);
    m = M.applySale(m, { rowId: 'a', qty: 1, actorId: 'A' });
    const c = M.duplicate(m, 'm9', id);
    assert.notEqual(c.id, m.id);
    assert.notEqual(c.rows[0].id, m.rows[0].id);
    assert.deepEqual([c.rows[0].sold, c.rows[0].soldBy, c.open, c.rows[0].quantity], [0, {}, false, 2], 'the stock stays as set, the history does not');
    const all = M.withMerchant(M.withMerchant(M.emptyMerchants(), m), c);
    assert.equal(Object.keys(M.withoutMerchant(all, m.id).byId).length, 1);
});

test('buy-in only when allowed and from the merchant\'s own budget', () => {
    assert.equal(M.mayBuyIn(merchant(), 10).reason, 'noBuyIn');
    assert.equal(M.mayBuyIn(merchant({ buyIn: true }), 10).reason, 'noBudget');
    assert.equal(M.mayBuyIn(merchant({ buyIn: true, budget: 5 }), 10).reason, 'budget');
    assert.equal(M.mayBuyIn(merchant({ buyIn: true, budget: 50 }), 10).ok, true);
});

test('random assortment: distinct items, exact with an injected generator; distance check', () => {
    const cand = ['a', 'b', 'c', 'd'].map((x) => ({ uuid: x, name: x, img: '' }));
    let k = 0;
    const seq = [0.1, 0.5, 0.2, 0.9, 0.0, 0.3];
    const rng = () => seq[k++ % seq.length];
    const rows = M.randomAssortment(cand, { count: 3, maxQty: 3, rng, newRowId: id });
    assert.equal(new Set(rows.map((r) => r.uuid)).size, 3);
    assert.ok(rows.every((r) => r.quantity >= 1 && r.quantity <= 3));
    assert.equal(M.randomAssortment(cand, { count: 99, rng, newRowId: id }).length, 4);
    assert.equal(M.withinDistance(merchant(), null), true, 'no check, no distance needed');
    const far = merchant({ distanceCheck: true, maxDistance: 2 });
    assert.deepEqual([M.withinDistance(far, 2), M.withinDistance(far, 3), M.withinDistance(far, null)], [true, false, false]);
});

test('buy-in: regular sale offer with the merchant factor, real quality and condition, paid from the purse', () => {
    const m = merchant({ buyIn: true, budget: 5000, buyInFactor: 100 });
    const o = (over = {}, mm = m) => M.buyInOffer(mm, { listPrice: 1000, craftsmanship: 'Common', condition: 'intact', qty: 2, owned: 3, actorId: 'A', ...over });
    assert.deepEqual([o().ok, o().unit, o().total], [true, 500, 1000]);
    assert.equal(o({ craftsmanship: 'Best' }).unit, 2500, 'quality x5, then half');
    assert.equal(o({ condition: 'damaged' }).unit, 150);
    assert.equal(M.buyInOffer(merchant({ buyIn: true, budget: 5000, buyInFactor: 50 }), { listPrice: 1000, qty: 1, owned: 1, actorId: 'A' }).unit, 250);
    assert.equal(o({ qty: 4 }).reason, 'qty');
    assert.equal(o({ equipped: true }).reason, 'equipped');
    assert.equal(o({ listPrice: 0 }).reason, 'price');
    assert.equal(o({}, merchant({ buyIn: false, budget: 5000 })).reason, 'noBuyIn');
    assert.equal(o({}, merchant({ buyIn: true })).reason, 'noBudget');
    assert.equal(o({ craftsmanship: 'Best' }, merchant({ buyIn: true, budget: 100 })).reason, 'budget');
    assert.equal(o({}, merchant({ buyIn: true, budget: 5000, open: false })).reason, 'closed');
    assert.equal(o({ actorId: 'B' }, merchant({ buyIn: true, budget: 5000, access: 'selected', actors: ['A'] })).reason, 'access');
});

test('the purse: paid out, paid back, an unlimited merchant (no budget) is untouched', () => {
    const m = merchant({ buyIn: true, budget: 1000 });
    assert.equal(M.payOut(m, 400).budget, 600);
    assert.equal(M.payBack(M.payOut(m, 400), 400).budget, 1000);
    assert.equal(M.payOut(merchant({ budget: null }), 5).budget, null);
});
