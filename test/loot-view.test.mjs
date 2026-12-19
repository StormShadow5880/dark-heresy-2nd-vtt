import test from 'node:test';
import assert from 'node:assert/strict';
import * as b from '../src/module/rules/loot/board.mjs';
import * as v from '../src/module/rules/loot/view.mjs';

let n = 0;
const newId = () => `v${++n}`;
const wp = () => ({ name: 'Lasgun', type: 'weapon', img: 'w.png', system: { quantity: 1, class: 'Basic', damage: '1d10+4', damageType: 'Energy', penetration: 0, range: 70, rateOfFire: { single: 1, burst: 3, full: 0 }, clip: { max: 60, value: 40 }, availability: 'Plentiful', description: '<p>A <b>common</b> rifle.</p>' }, flags: { 'dark-heresy-2nd': { nested: [{ _id: 'a', name: 'Power Cell', type: 'ammunition', system: {} }, { _id: 's', name: 'Reliable', type: 'attackSpecial', system: {} }] } } });
const PLAYERS = [{ userId: 'u1', actorId: 'A', name: 'Lucius', img: 'l.png', color: '#8fdac1' }, { userId: 'u2', actorId: 'B', name: 'Aiden', img: 'a.png', color: '#ceb1f1' }];
const board = () => { const x = b.emptyBoard({ id: 'B1', name: 'Scene' }); x.lines.push(...b.linesFromItems('Cultist', [wp(), { name: 'Rope', type: 'gear', system: { quantity: 3 }, flags: {} }], { newId }).lines); b.openBoard(x, 1, PLAYERS); b.addMoney(x, 320); return x; };

test('rarity frames of the eleven stages', () => {
    for (const s of ['ubiquitous', 'abundant', 'plentiful', 'common', 'average']) assert.equal(v.rarityClass(s), 'neutral', s);
    assert.equal(v.rarityClass('scarce'), 'scarce');
    assert.equal(v.rarityClass('rare'), 'violet');
    assert.equal(v.rarityClass('veryRare'), 'violet');
    assert.equal(v.rarityClass('extremelyRare'), 'gold');
    assert.equal(v.rarityClass('nearUnique'), 'imperial');
    assert.equal(v.rarityClass('unique'), 'imperial');
    assert.equal(v.rarityClass(null), 'neutral');
    assert.equal(v.rarityClass('Very Rare'), 'violet', 'the DH2 text works too');
});

test('category and tooltip of a weapon: stats, specials, plain description', () => {
    const l = b.linesFromItems('S', [wp()], { newId }).lines;
    assert.equal(v.categoryKey(l[0]), 'ranged');
    assert.equal(v.categoryKey(l[1]), 'ammo');
    const t = v.tooltipOf(l[0]);
    assert.deepEqual(t.stats.find((s) => s.key === 'damage'), { key: 'damage', value: '1d10+4' });
    assert.equal(t.stats.find((s) => s.key === 'penetration').value, '0');
    assert.equal(t.stats.find((s) => s.key === 'rof').value, '1/3/0');
    assert.deepEqual(t.tags, ['Reliable'], 'the ammunition is its own line, the special stays');
    assert.equal(t.text, 'A common rifle.');
    assert.equal(v.tooltipOf({ data: null }), null, 'no tooltip for a closed board line');
});

test('plain text strips markup and shortens', () => {
    assert.equal(v.plainText('<p>One</p><p>Two &amp; three</p>'), 'One Two & three');
    assert.equal(v.plainText('x'.repeat(400), 50).length, 50);
});

test('view model: role by seat, groups with the ammunition under the weapon, people with counts and money', () => {
    const x = board();
    const weapon = x.lines[0];
    b.claimLine(x, weapon.id, 'A'); b.claimLine(x, weapon.id, 'B');
    b.setMoneyClaim(x, 'A', 80);
    const gm = v.buildViewModel(x, { userId: 'gm', isGM: true });
    assert.equal(gm.role, 'gm');
    assert.equal(v.buildViewModel(x, { userId: 'u1', isGM: false }).role, 'player');
    assert.equal(v.buildViewModel(x, { userId: 'zz', isGM: false }).role, 'watcher');
    assert.equal(gm.groups.length, 1);
    assert.deepEqual(gm.groups[0].lines.map((l) => l.name), ['Lasgun', 'Power Cell', 'Rope']);
    assert.equal(gm.conflicts, 1);
    assert.equal(gm.canClose, false);
    const lucius = gm.people.find((p) => p.actorId === 'A');
    assert.equal(lucius.claimed, 1);
    assert.equal(lucius.solar, 80);
    assert.equal(gm.money.rest, 240);
    const me = v.buildViewModel(x, { userId: 'u1', isGM: false });
    assert.equal(me.money.mine, 80);
    assert.equal(me.money.max, 320, 'the own entry can grow up to what is free plus the own part');
    assert.equal(me.people.find((p) => p.you).actorId, 'A');
});

test('diff: new lines, new claims, money, closing; a first look animates nothing', () => {
    const a = board();
    const snap = JSON.parse(JSON.stringify(a));
    assert.equal(v.diffBoards(null, a).first, true);
    assert.deepEqual(v.diffBoards(null, a).addedLines, []);
    b.claimLine(a, a.lines[2].id, 'A');
    b.setMoneyClaim(a, 'B', 10);
    b.addLines(a, b.linesFromItems('Extra', [{ name: 'Lamp', type: 'gear', system: {}, flags: {} }], { newId }).lines);
    const d = v.diffBoards(snap, a);
    assert.deepEqual(d.newClaims, [{ lineId: a.lines[2].id, actorId: 'A' }]);
    assert.equal(d.addedLines.length, 1);
    assert.equal(d.moneyChanged, true);
    assert.equal(d.closed, false);
    const before = JSON.parse(JSON.stringify(a));
    b.closeBoard(a, 5);
    assert.equal(v.diffBoards(before, a).closed, true);
    assert.equal(v.diffBoards(a, a).moneyChanged, false, 'an identical state changes nothing');
    assert.equal(v.diffBoards(snap, { ...a, id: 'other' }).reset, true);
});

test('line signature changes with what the row shows only', () => {
    const x = board();
    const s0 = v.lineSignature(x.lines[2]);
    b.claimLine(x, x.lines[2].id, 'A');
    assert.notEqual(v.lineSignature(x.lines[2]), s0);
    const s1 = v.lineSignature(x.lines[2]);
    x.money.total += 5;
    assert.equal(v.lineSignature(x.lines[2]), s1);
});
