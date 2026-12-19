import test from 'node:test';
import assert from 'node:assert/strict';
import * as b from '../src/module/rules/loot/board.mjs';

let n = 0;
const newId = () => `id${++n}`;
const item = (name, type = 'gear', extra = {}) => ({ name, type, img: '', system: { quantity: 1 }, flags: {}, ...extra });
const weapon = () => ({ name: 'Lasgun', type: 'weapon', system: { quantity: 1, clip: { max: 60, value: 40 } }, flags: { 'dark-heresy-2nd': { nested: [{ _id: 'a1', name: 'Power Cell', type: 'ammunition', system: { quantity: 1 } }, { _id: 'm1', name: 'Red-dot', type: 'weaponModification', system: {} }] } } });
const PLAYERS = ['A', 'B', 'C'].map((a) => ({ userId: `u${a}`, actorId: a, name: `Char ${a}`, img: '', color: '#fff' }));
const open = (lines = []) => { const x = b.emptyBoard({ id: 'B', name: 'T' }); x.lines.push(...lines); b.openBoard(x, 1, PLAYERS); return x; };

test('only physical, tradable items become lines; traits and talents are skipped', () => {
    const r = b.linesFromItems('Cultist', [item('Rope'), item('Brawler', 'talent'), item('Fear', 'trait'), item('Fist', 'weapon', { flags: { 'dark-heresy-2nd': { market: { tradable: false } } } })], { newId });
    assert.deepEqual(r.lines.map((l) => l.name), ['Rope']);
    assert.equal(r.skipped, 3);
});

test('a loaded weapon gives a weapon line without ammunition and an own ammunition line (nothing counted twice)', () => {
    const r = b.linesFromItems('Guard', [weapon()], { newId });
    assert.equal(r.lines.length, 2);
    const [w, a] = r.lines;
    assert.equal(w.kind, 'item');
    assert.equal(w.data.system.clip.value, 0);
    assert.deepEqual(w.data.flags['dark-heresy-2nd'].nested.map((x) => x.name), ['Red-dot'], 'the modification stays with the weapon');
    assert.equal(a.kind, 'ammo');
    assert.equal(a.linkedTo, w.id);
    assert.equal(a.loaded, 40);
});

test('source data is copied, not shared', () => {
    const src = weapon();
    const r = b.linesFromItems('G', [src], { newId });
    assert.equal(src.system.clip.value, 40);
    assert.equal(src.flags['dark-heresy-2nd'].nested.length, 2);
    r.lines[0].data.name = 'changed';
    assert.equal(src.name, 'Lasgun');
});

test('claims: several may mark; marking needs an open board; assigned or delivered lines are closed to marks', () => {
    const l = b.linesFromItems('S', [item('Rope')], { newId }).lines[0];
    const draft = b.emptyBoard({ id: 'D' }); draft.lines.push(l);
    assert.equal(b.claimLine(draft, l.id, 'A').reason, 'not-open');
    const board = open([l]);
    assert.ok(b.claimLine(board, l.id, 'A').ok);
    assert.ok(b.claimLine(board, l.id, 'A').ok);
    assert.equal(l.claims.length, 1, 'no double mark');
    assert.equal(b.lineState(l), 'claimed');
    b.claimLine(board, l.id, 'B');
    assert.equal(b.lineState(l), 'disputed');
    assert.equal(b.canClose(board).ok, false);
    b.assignLine(board, l.id, 'B');
    assert.equal(b.lineState(l), 'assigned');
    assert.equal(b.claimLine(board, l.id, 'C').reason, 'taken');
    assert.ok(b.canClose(board).ok);
    b.unclaimLine(board, l.id, 'A');
    assert.deepEqual(l.claims, ['B']);
});

test('money: free sharing, the sum never exceeds the pool, an entry can be changed or removed', () => {
    const board = open();
    b.addMoney(board, 100);
    assert.ok(b.setMoneyClaim(board, 'A', 60).ok);
    const r = b.setMoneyClaim(board, 'B', 50);
    assert.equal(r.reason, 'exceeds');
    assert.equal(r.available, 40);
    assert.ok(b.setMoneyClaim(board, 'B', 40).ok);
    assert.equal(b.moneyRest(board), 0);
    assert.ok(b.setMoneyClaim(board, 'A', 10).ok, 'lowering one entry is fine');
    assert.equal(b.moneyRest(board), 50);
    assert.equal(b.setMoneyClaim(board, 'A', -1).reason, 'amount');
    assert.equal(b.setMoneyClaim(board, 'A', 1.5).reason, 'amount');
    assert.ok(b.setMoneyClaim(board, 'A', 0).ok);
    assert.equal(board.money.claims.A, undefined);
    assert.equal(b.setMoneyTotal(board, 30).reason, 'taken', 'the pool cannot go below what is taken');
    assert.ok(b.setMoneyTotal(board, 40).ok);
});

test('close plan: per character lines and Solar, lines nobody took, rest of the pool', () => {
    const lines = b.linesFromItems('S', [item('Rope'), item('Lamp'), item('Knife', 'weapon')], { newId }).lines;
    const board = open(lines);
    b.addMoney(board, 100);
    b.claimLine(board, lines[0].id, 'A');
    b.claimLine(board, lines[1].id, 'A'); b.claimLine(board, lines[1].id, 'B'); b.assignLine(board, lines[1].id, 'B');
    b.setMoneyClaim(board, 'A', 30);
    const p = b.closePlan(board);
    assert.deepEqual(p.perActor.A, { items: [lines[0].id], solar: 30 });
    assert.deepEqual(p.perActor.B, { items: [lines[1].id], solar: 0 });
    assert.deepEqual(p.notTaken, [lines[2].id]);
    assert.equal(p.rest, 70);
    // delivered parts are not planned again (a repeated close never pays twice)
    b.markDelivered(board, lines[0].id, { actorId: 'A' });
    b.markMoneyDelivered(board, 'A', 30);
    const again = b.closePlan(board);
    assert.equal(again.perActor.A, undefined);
});

test('split a stack: the pieces are shared, claims of the old line are reset', () => {
    const stack = item('Frag grenade', 'consumable'); stack.system.quantity = 5;
    const l = b.linesFromItems('S', [stack], { newId }).lines[0];
    const board = open([l]);
    b.claimLine(board, l.id, 'A');
    const r = b.splitLine(board, l.id, 2, { newId });
    assert.ok(r.ok);
    assert.equal(board.lines[0].qty, 3);
    assert.equal(board.lines[0].data.system.quantity, 3);
    assert.equal(board.lines[1].qty, 2);
    assert.equal(board.lines[1].data.system.quantity, 2);
    assert.deepEqual(board.lines[0].claims, []);
    assert.equal(b.splitLine(board, l.id, 3).reason, 'amount', 'cannot split off everything');
});

test('removing a weapon line removes its ammunition line; a closed board cannot change', () => {
    const lines = b.linesFromItems('G', [weapon()], { newId }).lines;
    const board = open(lines);
    b.removeLine(board, lines[0].id);
    assert.equal(board.lines.length, 0);
    b.closeBoard(board, 2);
    assert.equal(b.addMoney(board, 5).reason, 'closed');
    assert.equal(b.openBoard(board).reason, 'closed');
});

test('normalizeBoard repairs and rejects', () => {
    assert.equal(b.normalizeBoard(null), null);
    assert.equal(b.normalizeBoard({ v: 2, lines: [] }), null);
    const x = b.normalizeBoard({ v: 1, id: 'x', status: 'weird', lines: [{ id: 'l' }, null] });
    assert.equal(x.status, 'draft');
    assert.deepEqual(x.lines[0].claims, []);
    assert.equal(x.money.total, 0);
});

test('players are frozen at the opening; a claim is bound to the frozen character and nobody can act for another one', () => {
    const l = b.linesFromItems('S', [item('Rope')], { newId }).lines[0];
    const board = open([l]);
    assert.equal(b.actorOfUser(board, 'uA'), 'A');
    // the user names no character: the frozen one is used, even if the client sends another
    assert.ok(b.applyOp(board, { op: 'claim', args: { lineId: l.id, actorId: 'B' } }, { userId: 'uA' }).ok);
    assert.deepEqual(l.claims, ['A']);
    // a user without a seat only watches
    assert.equal(b.applyOp(board, { op: 'claim', args: { lineId: l.id } }, { userId: 'uX' }).reason, 'not-participant');
    // the character of a user that changes later moves nothing: the seat stays as frozen
    assert.equal(b.actorOfUser(board, 'uA'), 'A');
    // opening again does not re-freeze
    b.openBoard(board, 2, [{ userId: 'uA', actorId: 'Z' }]);
    assert.equal(b.actorOfUser(board, 'uA'), 'A');
    // late joiners are added, seats already given never change
    const r = b.syncPlayers(board, [{ userId: 'uA', actorId: 'Q' }, { userId: 'uD', actorId: 'D', name: 'D' }, { userId: 'uE', actorId: 'A' }]);
    assert.equal(r.added, 1);
    assert.equal(b.actorOfUser(board, 'uA'), 'A');
    assert.equal(b.actorOfUser(board, 'uD'), 'D');
    assert.equal(b.actorOfUser(board, 'uE'), null, 'a character cannot sit twice');
});

test('executor reducer: GM only operations, inactive users, assign only to a participant', () => {
    const l = b.linesFromItems('S', [item('Rope')], { newId }).lines[0];
    const board = open([l]);
    assert.equal(b.applyOp(board, { op: 'remove', args: { lineId: l.id } }, { userId: 'uA' }).reason, 'gm-only');
    assert.equal(b.applyOp(board, { op: 'addMoney', args: { amount: 5 } }, { userId: 'uA' }).reason, 'gm-only');
    assert.equal(b.applyOp(board, { op: 'claim', args: { lineId: l.id } }, { userId: 'uA', active: false }).reason, 'inactive');
    assert.equal(b.applyOp(board, { op: 'assign', args: { lineId: l.id, actorId: 'NOBODY' } }, { userId: 'gm', isGM: true }).reason, 'not-participant');
    assert.ok(b.applyOp(board, { op: 'assign', args: { lineId: l.id, actorId: 'B' } }, { userId: 'gm', isGM: true }).ok);
    assert.equal(b.applyOp(board, { op: 'claim', args: { lineId: l.id } }, { userId: 'uA' }).reason, 'taken');
    assert.equal(b.applyOp(board, { op: 'nonsense' }, { userId: 'gm', isGM: true }).reason, 'unknown-op');
});

test('concurrent money entries: the executor handles them one after the other, the second one over the limit is refused', () => {
    const board = open();
    b.addMoney(board, 100);
    assert.ok(b.applyOp(board, { op: 'money', args: { amount: 70 } }, { userId: 'uA' }).ok);
    const r = b.applyOp(board, { op: 'money', args: { amount: 70 } }, { userId: 'uB' });
    assert.equal(r.reason, 'exceeds');
    assert.equal(r.available, 30);
    assert.equal(b.moneyTaken(board), 70);
    assert.equal(b.applyOp(board, { op: 'money', args: { amount: -5 } }, { userId: 'uB' }).reason, 'amount');
});

test('the closed board stays (seal, protocol) without item data; a new board only replaces a closed one', () => {
    const l = b.linesFromItems('S', [item('Rope')], { newId }).lines[0];
    const board = open([l]);
    assert.equal(b.applyOp(board, { op: 'new' }, { userId: 'gm', isGM: true }).reason, 'exists', 'not over an open board');
    b.closeBoard(board, 9);
    assert.equal(board.status, 'closed');
    assert.equal(board.lines[0].data, null);
    assert.equal(b.claimLine(board, l.id, 'A').reason, 'not-open');
    const r = b.applyOp(board, { op: 'new', args: { name: 'Next' } }, { userId: 'gm', isGM: true });
    assert.ok(r.ok);
    assert.equal(r.board.status, 'draft');
    assert.equal(r.board.name, 'Next');
    assert.equal(b.applyOp(null, { op: 'new' }, { userId: 'gm', isGM: true }).ok, true, 'and when there is none');
});

test('lines remember the availability stage and the compendium source', () => {
    const x = item('Medi-kit', 'tool'); x.system.availability = 'Very Rare'; x._stats = { compendiumSource: 'Compendium.dark-heresy-2nd.tools.Item.abc' };
    const l = b.linesFromItems('S', [x], { newId }).lines[0];
    assert.equal(l.stage, 'veryRare');
    assert.equal(l.sourceUuid, 'Compendium.dark-heresy-2nd.tools.Item.abc');
});
