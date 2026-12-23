import test from 'node:test';
import assert from 'node:assert/strict';
import * as U from '../src/module/rules/item-uses.mjs';
import * as T from '../src/module/rules/tarot.mjs';

const kit = U.useSpec('Chirurgeon’s Kit');
const oil = U.useSpec('Sacred Unguents');

test('chirurgeon kit: five uses, every rolled test costs one (also a failure), the sixth is refused, refill costs 250 and only when not full', () => {
    assert.equal(U.usesLeft(kit, null), 5);
    let s = null;
    for (let i = 0; i < 5; i++) { const r = U.spendUse(kit, s); assert.equal(r.ok, true); s = r.state; }
    assert.equal(s.left, 0);
    assert.equal(U.spendUse(kit, s).ok, false);
    const r = U.refill(kit, s);
    assert.deepEqual([r.ok, r.price, r.state.left], [true, 250, 5]);
    assert.equal(U.refill(kit, null).ok, false, 'full');
    assert.equal(U.useSpec("Chirurgeon's Kit").uses, 5, 'plain apostrophe too');
    assert.equal(U.usesLeft(kit, { left: 99 }), 5, 'broken data is capped');
});

test('unguents: five uses, no refill; a success anoints for one day, a failure anoints nothing but costs the use', () => {
    assert.equal(oil.uses, 5);
    assert.equal(U.refill(oil, { left: 0 }).ok, false);
    assert.equal(U.spendUse(oil, { left: 1 }).state.left, 0);
    assert.equal(U.anoint({ success: false, now: 10 }), null);
    const e = U.anoint({ success: true, now: 1000, by: 'X' });
    assert.equal(e.until, 1000 + U.DAY);
    assert.equal(U.anointActive(e, 1000 + U.DAY - 1), true);
    assert.equal(U.anointActive(e, 1000 + U.DAY), false, 'ends after one day');
});

test('the repeat is used once: afterwards the effect is gone; an ended effect gives nothing', () => {
    const e = U.anoint({ success: true, now: 0 });
    assert.deepEqual(U.useRepeat(e, 5), { ok: true, effect: null });
    assert.equal(U.useRepeat(null, 5).ok, false);
    assert.equal(U.useRepeat(e, U.DAY + 1).ok, false);
});

test('tarot: +2, +1, 0, -1, -2 degrees and the fumble', () => {
    const o = (a) => T.evaluate(a).kind;
    assert.equal(o({ success: true, dos: 2 }), 'gain');
    assert.equal(o({ success: true, dos: 1 }), 'none');
    assert.equal(o({ success: true, dos: 0 }), 'none');
    assert.equal(o({ success: false, dof: 1, roll: 80 }), 'none');
    assert.equal(o({ success: false, dof: 2, roll: 90 }), 'loss');
    assert.equal(o({ success: false, dof: 6, roll: 100 }), 'burn', 'the fumble first: burn instead of the loss, no double penalty');
    assert.equal(T.needsGmConfirm({ kind: 'burn' }), true);
    assert.equal(T.needsGmConfirm({ kind: 'loss' }), false);
});

test('tarot fate: gain stops at the maximum; loss at 0 is nothing; burn lowers the maximum and keeps the value inside it', () => {
    assert.deepEqual(T.applyOutcome({ value: 2, max: 3 }, { kind: 'gain', amount: 1 }), { value: 3, max: 3, changed: true });
    assert.equal(T.applyOutcome({ value: 3, max: 3 }, { kind: 'gain', amount: 1 }).changed, false);
    assert.deepEqual(T.applyOutcome({ value: 0, max: 3 }, { kind: 'gain', amount: 1 }), { value: 1, max: 3, changed: true }, '0 current with a maximum can regenerate');
    assert.equal(T.applyOutcome({ value: 0, max: 3 }, { kind: 'loss', amount: 1 }).changed, false);
    assert.deepEqual(T.applyOutcome({ value: 3, max: 3 }, { kind: 'burn', amount: 1 }), { value: 2, max: 2, changed: true });
    assert.deepEqual(T.applyOutcome({ value: 1, max: 3 }, { kind: 'burn', amount: 1 }), { value: 1, max: 2, changed: true });
});

test('tarot: once per session per reader; a fully burnt maximum is another case than 0 points; the GM starts a new session', () => {
    const s = T.sessionKey(null, new Date('2026-12-23T10:00:00Z'));
    assert.equal(s, '2026-12-23');
    assert.equal(T.canRead({ used: null, session: s, targetMax: 2 }).ok, true);
    assert.match(T.canRead({ used: s, session: s, targetMax: 2 }).reason, /already used/);
    assert.equal(T.canRead({ used: s, session: T.sessionKey('S2'), targetMax: 2 }).ok, true);
    assert.match(T.canRead({ used: null, session: s, targetMax: 0 }).reason, /burnt out/);
    assert.equal(T.TEST_MODIFIER, -10);
});
