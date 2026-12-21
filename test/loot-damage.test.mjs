import test from 'node:test';
import assert from 'node:assert/strict';
import { DAMAGE_TABLE, CAUSES, classifyRoll, rangesOf, causeOfWeapon } from '../src/module/rules/loot/damage-table.mjs';
import { conditionOf, worsen, writeCondition, conditionPrice, repairModifier, repairCheck, repairOutcome, isUsable, normalizeCondition, SALE_PERCENT } from '../src/module/rules/loot/condition.mjs';
import { zoneOfLocation, zonesOfItem, exposure, isDamageable } from '../src/module/rules/loot/zones.mjs';
import { planLootDamage, mergeResults, applyPlan } from '../src/module/rules/loot/loot-damage.mjs';
import * as B from '../src/module/rules/loot/board.mjs';

/* ---- the table: every boundary of every row ---- */
const EXPECT = {
    poison: [100, 100], mental: [100, 100], melee: [80, 95], projectile: [75, 95], laser: [70, 95], chain: [60, 90],
    bolt: [50, 85], flame: [40, 80], explosion: [30, 75], plasma: [25, 70], melter: [10, 40],
};
test('table: all rows and all boundaries of the house rule', () => {
    assert.deepEqual(CAUSES.slice().sort(), Object.keys(EXPECT).sort());
    for (const [cause, [a, b]] of Object.entries(EXPECT)) {
        assert.deepEqual([...DAMAGE_TABLE[cause]], [a, b], cause);
        assert.equal(classifyRoll(cause, 1), 'intact');
        assert.equal(classifyRoll(cause, a), 'intact');
        assert.equal(classifyRoll(cause, 100), b === 100 ? 'intact' : 'destroyed');
        if (a < 100) assert.equal(classifyRoll(cause, a + 1), 'damaged', `${cause} ${a + 1}`);
        if (b < 100) { assert.equal(classifyRoll(cause, b), 'damaged'); assert.equal(classifyRoll(cause, b + 1), 'destroyed'); }
    }
    assert.equal(classifyRoll('bolt', 0), null);
    assert.equal(classifyRoll('bolt', 101), null);
    assert.equal(classifyRoll('magic', 50), null);
});
test('table: ranges for the tooltip', () => {
    assert.deepEqual(rangesOf('bolt'), { intact: [1, 50], damaged: [51, 85], destroyed: [86, 100] });
    assert.deepEqual(rangesOf('poison'), { intact: [1, 100], damaged: null, destroyed: null });
});

/* ---- the cause of a weapon: structured data, not names ---- */
const wpn = (type, damageType, special = {}, cls = 'Basic') => ({ type: 'weapon', name: 'x', system: { type, damageType, class: cls, special } });
test('cause: the specific weapon kind beats the generic damage type', () => {
    assert.equal(causeOfWeapon(wpn('Bolt', 'Explosive')).cause, 'bolt');
    assert.equal(causeOfWeapon(wpn('Melta', 'Energy')).cause, 'melter');
    assert.equal(causeOfWeapon(wpn('Las', 'Energy')).cause, 'laser');
    assert.equal(causeOfWeapon(wpn('Plasma', 'Energy')).cause, 'plasma');
    assert.equal(causeOfWeapon(wpn('Chain', 'Rending', {}, 'Melee')).cause, 'chain');
    assert.equal(causeOfWeapon(wpn('Solid Projectile', 'Impact')).cause, 'projectile');
    assert.equal(causeOfWeapon(wpn('Low-Tech', 'Impact', {}, 'Melee')).cause, 'melee');
    assert.equal(causeOfWeapon(wpn('Exotic', 'Energy')).cause, null);
});
test('cause: an explosive damage type alone is no area attack; Bolter has no area', () => {
    const bolter = causeOfWeapon(wpn('Bolt', 'Explosive'));
    assert.equal(bolter.area, false);
    assert.equal(causeOfWeapon(wpn('Explosives', 'Explosive', { blast: 3 }, 'Thrown')).area, true);
    assert.equal(causeOfWeapon(wpn('Explosives', 'Energy', { flame: true, blast: 3 }, 'Thrown')).cause, 'flame');
    assert.equal(causeOfWeapon(wpn('Exotic', 'Energy', { scatter: true })).area, false);
});
test('cause: specials from nested attackSpecial items', () => {
    const w = { system: { type: 'Basic' }, flags: { 'dark-heresy-2nd': { nested: [{ type: 'attackSpecial', name: 'Flame', system: { enabled: true } }] } } };
    assert.equal(causeOfWeapon(w).cause, 'flame');
});

/* ---- condition ---- */
test('condition: default intact, only worse, flag written and removed', () => {
    assert.equal(conditionOf({}).state, 'intact');
    assert.equal(conditionOf({ flags: { 'dark-heresy-2nd': { condition: { state: 'weird' } } } }).state, 'intact');
    assert.equal(worsen('intact', 'damaged'), 'damaged');
    assert.equal(worsen('damaged', 'intact'), 'damaged');
    assert.equal(worsen('damaged', 'damaged'), 'damaged');
    assert.equal(worsen('damaged', 'destroyed'), 'destroyed');
    assert.equal(worsen('destroyed', 'intact'), 'destroyed');
    const d = writeCondition({ type: 'weapon' }, 'damaged', 'bolt');
    assert.deepEqual(d.flags['dark-heresy-2nd'].condition, { version: 1, state: 'damaged', cause: 'bolt', repairable: true });
    assert.equal(isUsable(d), false);
    assert.equal(normalizeCondition({ state: 'destroyed' }).repairable, false);
    writeCondition(d, 'intact');
    assert.equal(d.flags['dark-heresy-2nd'].condition, undefined);
});
test('condition does not touch the craftsmanship', () => {
    const d = writeCondition({ type: 'weapon', system: { craftsmanship: 'best' } }, 'damaged', 'bolt');
    assert.equal(d.system.craftsmanship, 'best');
});
test('sale factors: 1000 Solar -> 1000 / 300 / 50, one rounding up at the end', () => {
    assert.equal(conditionPrice(1000, 'intact'), 1000);
    assert.equal(conditionPrice(1000, 'damaged'), 300);
    assert.equal(conditionPrice(1000, 'destroyed'), 50);
    assert.equal(conditionPrice(7, 'damaged'), 3); // 2.1 -> 3
    assert.equal(conditionPrice(1, 'destroyed'), 1);
    assert.deepEqual({ ...SALE_PERCENT }, { intact: 100, damaged: 30, destroyed: 5 });
});
test('repair: modifiers by craftsmanship, outcomes by degrees of failure', () => {
    assert.equal(repairModifier('poor'), 10);
    assert.equal(repairModifier('Common'), 0);
    assert.equal(repairModifier('good'), -20);
    assert.equal(repairModifier('best'), -30);
    assert.equal(repairModifier('weird'), 0);
    assert.equal(repairOutcome({ success: true }), 'intact');
    assert.equal(repairOutcome({ success: false, degreesOfFailure: 1 }), 'damaged');
    assert.equal(repairOutcome({ success: false, degreesOfFailure: 3 }), 'damaged');
    assert.equal(repairOutcome({ success: false, degreesOfFailure: 4 }), 'destroyed');
    assert.equal(repairOutcome({ success: false, degreesOfFailure: 9 }), 'destroyed');
    const dmg = writeCondition({ system: { craftsmanship: 'good' } }, 'damaged', 'bolt');
    assert.deepEqual(repairCheck(dmg), { ok: true, modifier: -20 });
    assert.equal(repairCheck(writeCondition({}, 'destroyed')).ok, false);
    assert.equal(repairCheck({}).ok, false);
});

/* ---- zones ---- */
const armour = (ap, equipped = true) => ({ _id: 'A', type: 'armour', name: 'Armour', system: { equipped, armourPoints: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0, ...ap } } });
const gun = (id, equipped = true) => ({ _id: id, type: 'weapon', name: id, system: { equipped, type: 'Bolt', damageType: 'Explosive', class: 'Basic' } });
test('zones: names of the hit location', () => {
    assert.equal(zoneOfLocation('Right Arm'), 'rightArm');
    assert.equal(zoneOfLocation('HEAD'), 'head');
    assert.equal(zoneOfLocation('Tail'), null);
});
test('zones: head shot spares body armour; armour over several zones is one item', () => {
    const flak = zonesOfItem(armour({ body: 4, leftArm: 4, rightArm: 4 }));
    assert.equal(exposure(flak, { zone: 'head' }), 'no');
    assert.equal(exposure(flak, { zone: 'body' }), 'yes');
    assert.equal(exposure(flak, { zone: 'leftArm' }), 'yes');
});
test('zones: hands decide the weapon; unclear is review; stowed gear only by area', () => {
    assert.equal(exposure(zonesOfItem(gun('G'), { hand: { G: 'primary' } }), { zone: 'rightArm' }), 'yes');
    assert.equal(exposure(zonesOfItem(gun('G'), { hand: { G: 'primary' } }), { zone: 'leftArm' }), 'no');
    assert.equal(exposure(zonesOfItem(gun('G'), { hand: { G: 'both' } }), { zone: 'leftArm' }), 'yes');
    assert.equal(exposure(zonesOfItem(gun('G'), {}), { zone: 'rightArm' }), 'review');
    assert.equal(exposure(zonesOfItem(gun('G'), {}), { zone: 'head' }), 'no');
    const stowed = zonesOfItem({ type: 'gear', system: { equipped: false } });
    assert.equal(exposure(stowed, { zone: 'body' }), 'no');
    assert.equal(exposure(stowed, { area: true }), 'yes');
    assert.equal(exposure(zonesOfItem({ type: 'gear', system: { equipped: true } }), { zone: 'body' }), 'yes');
});
test('zones: protected and non-physical items are never damageable', () => {
    assert.equal(isDamageable({ type: 'talent' }), false);
    assert.equal(isDamageable({ type: 'weapon', flags: { 'dark-heresy-2nd': { lootProtected: true } } }), false);
    assert.equal(isDamageable({ type: 'weapon', flags: { 'dark-heresy-2nd': { market: { tradable: false } } } }), false);
    assert.equal(isDamageable({ type: 'gear' }), true);
});

/* ---- planning on real board lines ---- */
let n = 0;
const ids = () => `L${++n}`;
function board(items, hands = {}) {
    const r = B.linesFromItems('Kultist 01', items, { newId: ids, deathId: 'D1', hands, tokenUuid: 'Scene.a.Token.b' });
    return r.lines;
}
const kit = () => [
    { ...armour({ body: 4, leftArm: 4, rightArm: 4 }), _id: 'A1' },
    { ...gun('G1'), _id: 'G1' },
    { _id: 'M1', type: 'gear', name: 'Medikit', system: { equipped: false, quantity: 2 } },
    { _id: 'T1', type: 'talent', name: 'Skill' },
];
const dice = (...v) => () => v.shift();

test('plan: a head shot damages nothing that sits elsewhere, no roll is spent', () => {
    const lines = board(kit(), { G1: 'primary' });
    const p = planLootDamage(lines, { cause: 'bolt', zone: 'head', area: false }, {}, { die: dice() });
    assert.equal(p.rolled, 0);
    assert.ok(p.entries.every((e) => e.final === 'intact'));
});
test('plan: one roll per original line (a stack of 2 medikits is ONE roll), area hits stowed gear too', () => {
    const lines = board(kit(), { G1: 'primary' });
    const p = planLootDamage(lines, { cause: 'bolt', zone: null, area: true }, {}, { die: dice(10, 60, 90) });
    assert.equal(p.rolled, 3);
    const byName = Object.fromEntries(p.entries.filter((e) => e.exposure === 'yes').map((e) => [e.name, e]));
    assert.equal(byName.Armour.final, 'intact'); // 10
    assert.equal(byName.G1.final, 'damaged'); // 60
    assert.equal(byName.Medikit.final, 'destroyed'); // 90
    assert.ok(!p.entries.find((e) => e.name === 'Skill' && e.exposure === 'yes'));
});
test('plan: results are never rolled again (open again, add again, new board)', () => {
    const lines = board(kit(), { G1: 'primary' });
    const first = planLootDamage(lines, { cause: 'bolt', zone: null, area: true }, {}, { die: dice(10, 60, 90) });
    let calls = 0;
    const again = planLootDamage(board(kit(), { G1: 'primary' }), { cause: 'bolt', zone: null, area: true }, first.results, { die: () => { calls += 1; return 1; } });
    assert.equal(calls, 0);
    assert.deepEqual(again.entries.map((e) => e.final), first.entries.map((e) => e.final));
});
test('plan: a corrected cause re-reads the SAME roll on the new table', () => {
    const lines = board(kit(), { G1: 'primary' });
    const first = planLootDamage(lines, { cause: 'bolt', zone: null, area: true }, {}, { die: dice(10, 60, 90) });
    const poison = planLootDamage(lines, { cause: 'poison', zone: null, area: true }, first.results, { die: () => assert.fail('no new roll') });
    assert.ok(poison.entries.every((e) => e.final === 'intact'));
    const melter = planLootDamage(lines, { cause: 'melter', zone: null, area: true }, first.results, { die: () => assert.fail('no new roll') });
    assert.equal(melter.entries.find((e) => e.name === 'Armour').roll, 10);
    assert.equal(melter.entries.find((e) => e.name === 'Armour').final, 'intact'); // 10 <= 10
    assert.equal(melter.entries.find((e) => e.name === 'G1').final, 'destroyed'); // 60 > 40
});
test('plan: only newly endangered lines get a new roll after the zone changes', () => {
    const lines = board(kit(), { G1: 'primary' });
    const first = planLootDamage(lines, { cause: 'bolt', zone: 'rightArm', area: false }, {}, { die: dice(5, 5) });
    assert.equal(first.rolled, 2); // armour (arm) and the gun
    let calls = 0;
    planLootDamage(lines, { cause: 'bolt', zone: 'body', area: false }, mergeResults({}, first.results), { die: () => { calls += 1; return 1; } });
    assert.equal(calls, 0); // body: armour already rolled, gun not in danger
});
test('plan: already damaged items never get better; destroyed stays destroyed', () => {
    const items = kit();
    writeCondition(items[1], 'damaged', 'las');
    writeCondition(items[0], 'destroyed', 'las');
    const lines = board(items, { G1: 'primary' });
    const p = planLootDamage(lines, { cause: 'bolt', zone: null, area: true }, {}, { die: dice(1, 1, 1) });
    assert.equal(p.entries.find((e) => e.name === 'G1').final, 'damaged');
    assert.equal(p.entries.find((e) => e.name === 'Armour').final, 'destroyed');
});
test('plan: unknown cause needs a review and rolls nothing; poison and mental change nothing', () => {
    const lines = board(kit(), { G1: 'primary' });
    const none = planLootDamage(lines, { cause: null, zone: 'body', area: false }, {}, { die: () => assert.fail('no roll') });
    assert.ok(none.needsReview > 0);
    assert.equal(planLootDamage(lines, { cause: 'mental', area: true }, {}, { die: () => assert.fail('no roll') }).rolled, 0);
});
test('plan: unclear zone items are reviewed, a decision keeps their roll', () => {
    const lines = board(kit(), {}); // no hands known
    const p = planLootDamage(lines, { cause: 'bolt', zone: 'rightArm', area: false }, {}, { die: dice(99) });
    assert.equal(p.entries.find((e) => e.name === 'G1').exposure, 'review');
    assert.equal(p.rolled, 1); // the armour only
});
test('plan: manual override wins and keeps the stored roll', () => {
    const lines = board(kit(), { G1: 'primary' });
    const first = planLootDamage(lines, { cause: 'bolt', zone: null, area: true }, {}, { die: dice(10, 60, 90) });
    const key = lines.find((l) => l.name === 'G1').originKey;
    const m = planLootDamage(lines, { cause: 'bolt', zone: null, area: true }, first.results, { overrides: { [key]: 'intact' } });
    assert.equal(m.entries.find((e) => e.name === 'G1').final, 'intact');
    assert.equal(m.results[key].manualOverride, true);
    assert.equal(m.results[key].roll, 60);
});
test('plan: loaded ammunition follows its weapon, gets its own roll, nothing is doubled', () => {
    const w = { ...gun('G1'), _id: 'G1', system: { ...gun('G1').system, clip: { max: 24, value: 24 } }, flags: { 'dark-heresy-2nd': { nested: [{ _id: 'N1', type: 'ammunition', name: 'Bolts', system: { quantity: 1 } }] } } };
    const lines = board([w], { G1: 'primary' });
    assert.equal(lines.length, 2);
    const p = planLootDamage(lines, { cause: 'bolt', zone: 'leftArm', area: false }, {}, { die: () => 99 });
    assert.equal(p.rolled, 0);
    const q = planLootDamage(lines, { cause: 'bolt', zone: 'rightArm', area: false }, {}, { die: dice(60, 99) });
    assert.equal(q.rolled, 2);
    assert.equal(lines[1].originKey, 'D1:G1:N1');
});
test('plan: stack split keeps the origin key and the state of both halves', () => {
    const b = B.emptyBoard({ id: 'b' });
    const lines = board(kit(), { G1: 'primary' });
    const p = planLootDamage(lines, { cause: 'bolt', zone: null, area: true }, {}, { die: dice(10, 60, 90) });
    applyPlan(lines, p.entries, writeCondition);
    B.addLines(b, lines);
    const med = b.lines.find((l) => l.name === 'Medikit');
    const r = B.splitLine(b, med.id, 1, { newId: () => 'S1' });
    assert.ok(r.ok);
    const halves = b.lines.filter((l) => l.name === 'Medikit');
    assert.equal(halves.length, 2);
    assert.ok(halves.every((h) => conditionOf(h.data).state === 'destroyed' && h.originKey === med.originKey));
});
test('plan: a roll in the shared board carries no roll number, only the visible facts', () => {
    const lines = board(kit(), { G1: 'primary' });
    const p = planLootDamage(lines, { cause: 'bolt', zone: null, area: true }, {}, { die: dice(10, 60, 90) });
    applyPlan(lines, p.entries, writeCondition);
    const hit = lines.find((l) => l.name === 'G1');
    assert.equal(hit.damage.roll, undefined);
    assert.equal(hit.damage.cause, 'bolt');
});
test('closed board keeps the state in the protocol, not the item data', () => {
    const b = B.emptyBoard({ id: 'b' });
    const lines = board(kit(), { G1: 'primary' });
    applyPlan(lines, planLootDamage(lines, { cause: 'bolt', area: true }, {}, { die: dice(10, 60, 90) }).entries, writeCondition);
    B.addLines(b, lines);
    B.closeBoard(b, 1);
    assert.equal(b.lines.find((l) => l.name === 'G1').condition, 'damaged');
    assert.equal(b.lines.find((l) => l.name === 'G1').data, null);
});
