import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';

installFoundryStubs();
const tq = await import('../src/module/rules/talent-query.mjs');
const tr = await import('../src/module/rules/talent-rules.mjs');

const talents = (...names) => tq.talentsOf(names.map((name) => ({ type: 'talent', name })));
const melee = { isMelee: true, isRanged: false, type: 'Low-Tech' };
const ranged = { isMelee: false, isRanged: true, type: 'Las' };
const ev = (names, o = {}) => tr.evaluateTalentRules({ talents: talents(...names), weapon: melee, action: 'Standard Attack', target: null, bonuses: { weaponSkill: 5, intelligence: 4, willpower: 3 }, selected: {}, fate: 2, ...o });

test('no talent, no option: nothing appears without a talent the character has', () => {
    const r = ev([]);
    assert.deepEqual([r.options.length, r.applied.length], [0, 0]);
});

test('Hatred: a named option for each group, never ticked by default, +10 only when ticked, melee Weapon Skill only', () => {
    const idle = ev(['Hatred (Mutants)']);
    assert.deepEqual(idle.options.map((o) => [o.tick, o.checked]), [['hatred-group:mutants', false]]);
    assert.match(idle.options[0].label, /Hatred group \(mutants\)/);
    assert.deepEqual(idle.effects.attack, {});
    const on = ev(['Hatred (Mutants)'], { selected: { 'hatred-group:mutants': true } });
    assert.deepEqual(on.effects.attack, { 'Hatred (mutants)': 10 });
    assert.deepEqual(ev(['Hatred (Mutants)'], { weapon: ranged, selected: { 'hatred-group:mutants': true } }).options, [], 'a ranged attack is a Ballistic Skill test');
});

test('Purity of Hatred adds Vengeful (9) through the same box as Hatred, with Hatred', () => {
    const r = ev(['Hatred (Cultists)', 'Purity of Hatred'], { selected: { 'hatred-group:cultists': true } });
    assert.equal(r.options.length, 1, 'one box for both talents');
    assert.deepEqual(r.effects.specials.map((s) => [s.name, s.level]), [['Vengeful', 9]]);
    assert.deepEqual(r.effects.attack, { 'Hatred (cultists)': 10 });
});

test('Daemonhunter: Proven (3) is certain against a target with the Daemonic trait, a tick otherwise', () => {
    const daemon = ev(['Daemonhunter'], { target: { traits: new Set(['daemonic']) } });
    assert.deepEqual(daemon.effects.specials.map((s) => [s.name, s.level]), [['Proven', 3]]);
    assert.equal(daemon.options[0].auto, true);
    const unknown = ev(['Daemonhunter']);
    assert.deepEqual(unknown.effects.specials, []);
    assert.equal(ev(['Daemonhunter'], { selected: { 'daemon-target': true } }).effects.specials.length, 1);
});

test('Instrument of His Will: needs a Daemon, 2 x Willpower Bonus direct damage, Fate only after a success, one per use', () => {
    const r = ev(['Instrument of His Will'], { target: { traits: new Set(['daemonic']) }, selected: { instrument: true } });
    assert.deepEqual(r.effects.direct, { 'Instrument of His Will': 6 });
    assert.deepEqual(r.fate.onSuccess.map((f) => f.id), ['instrument-of-his-will']);
    assert.deepEqual(r.fate.declare, []);
    // not a Daemon: the box does not even apply
    const none = ev(['Instrument of His Will'], { selected: { instrument: true } });
    assert.deepEqual(none.effects.direct, {});
    // no Fate Point left: not selectable
    const broke = ev(['Instrument of His Will'], { target: { traits: new Set(['daemonic']) }, selected: { instrument: true }, fate: 0 });
    assert.deepEqual(broke.effects.direct, {});
    assert.match(broke.options.find((o) => o.tick === 'instrument').disabled, /no Fate Point/);
});

test('Marksman: ranged attacks ignore the range penalties; melee does not get it', () => {
    assert.equal(ev(['Marksman'], { weapon: ranged }).effects.noRangePenalty, true);
    assert.equal(ev(['Marksman']).effects.noRangePenalty, false);
});

test('Precision Killer: no Called Shot penalty, only for a Called Shot', () => {
    assert.equal(ev(['Precision Killer'], { action: 'Called Shot' }).effects.freeCalledShot, true);
    assert.equal(ev(['Precision Killer']).effects.freeCalledShot, false);
});

test('Weapon-Tech: only for Melta / Plasma / Power / Exotic weapons, Intelligence Bonus to damage and penetration', () => {
    const plasma = { isMelee: false, isRanged: true, type: 'Plasma' };
    assert.deepEqual(ev(['Weapon-Tech'], { weapon: ranged }).options, []);
    const r = ev(['Weapon-Tech'], { weapon: plasma, selected: { 'weapon-tech': true } });
    assert.deepEqual([r.effects.damage, r.effects.penetration], [{ 'Weapon-Tech': 4 }, { 'Weapon-Tech': 4 }]);
    assert.deepEqual(ev(['Weapon-Tech'], { weapon: plasma }).effects.damage, {}, 'not ticked, not applied');
});

test('Killing Strike: Fate is spent when the attack is declared (also on a miss), the melee attack becomes unavoidable', () => {
    const r = ev(['Killing Strike'], { selected: { 'killing-strike': true } });
    assert.equal(r.effects.unavoidable, true);
    assert.deepEqual(r.fate.declare.map((f) => f.id), ['killing-strike']);
    assert.deepEqual(ev(['Killing Strike'], { weapon: ranged, selected: { 'killing-strike': true } }).options, []);
    assert.equal(ev(['Killing Strike']).effects.unavoidable, false);
});

test('One-on-One: half the Weapon Skill Bonus (rounded down) as extra degrees, melee only, when ticked', () => {
    assert.equal(ev(['One-on-One'], { selected: { 'one-on-one': true } }).effects.degrees, 2); // 5 -> 2
    assert.equal(ev(['One-on-One'], { bonuses: { weaponSkill: 6 }, selected: { 'one-on-one': true } }).effects.degrees, 3);
    assert.equal(ev(['One-on-One']).effects.degrees, 0);
});

test('Inescapable Attack: needs the matching specialisation and one of the listed actions', () => {
    const e = (names, o) => ev(names, o).effects.evasionPenaltyPerDegree;
    assert.equal(e(['Inescapable Attack (Melee)']), 10);
    assert.equal(e(['Inescapable Attack (Ranged)']), 0, 'a melee weapon with the Ranged specialisation');
    assert.equal(e(['Inescapable Attack (Ranged)'], { weapon: ranged }), 10);
    assert.equal(e(['Inescapable Attack']), 0, 'no specialisation: it does not apply');
    for (const action of ['All Out Attack', 'Called Shot', 'Charge', 'Standard Attack', 'Stun']) assert.equal(e(['Inescapable Attack (Melee)'], { action }), 10, action);
    for (const action of ['Swift Attack', 'Lightning Attack', 'Feint']) assert.equal(e(['Inescapable Attack (Melee)'], { action }), 0, action);
});

test('evasion penalty: 10 per degree of a successful attack only', () => {
    assert.equal(tr.evasionPenalty({ perDegree: 10, success: true, degrees: 3 }), 30);
    assert.equal(tr.evasionPenalty({ perDegree: 10, success: false, degrees: 3 }), 0);
    assert.equal(tr.evasionPenalty({ perDegree: 0, success: true, degrees: 3 }), 0);
});

/* ---- integration: the card, the defences and the damage ---- */
const cr = await import('../src/module/rules/combat-resolution.mjs');
const om = await import('../src/module/rules/opposed-melee.mjs');
const defender = { type: 'acolyte', uuid: 'd', name: 'Def', items: [], skills: { dodge: { current: 50 }, parry: { current: 45 } } };
const sword = { type: 'weapon', name: 'Sword', id: 'w1', system: { class: 'Melee', equipped: true }, items: [] };
const withSword = { ...defender, items: [sword] };
const tgt = (o) => cr.newTargetEntry({ target: withSword, hits: [{}], melee: true, ...o });
const num = (entry, id) => entry.choices.find((c) => c.id === id)?.target;

test('Inescapable Attack: every Dodge and Parry is -10 per degree, in the DH2 mode and in the optional mode', () => {
    const plain = tgt({});
    assert.deepEqual([num(plain, 'dodge'), num(plain, 'parry')], [50, 45]);
    const dh2 = tgt({ evasionPenalty: 30 });
    assert.deepEqual([num(dh2, 'dodge'), num(dh2, 'parry')], [20, 15]);
    assert.ok(dh2.notes.some((n) => /Inescapable Attack: every Dodge or Parry against this attack is −30/.test(n)));
    const opp = tgt({ evasionPenalty: 30, meleeMode: 'opposed', attackRoll: { roll: 20, target: 50 } });
    assert.deepEqual([num(opp, 'dodge'), num(opp, 'parry')], [20, 15]);
    // the answer is checked again with the stored penalty
    assert.equal(cr.freshChoice(withSword, opp, 'dodge', null).target, 20);
    // a penalty that takes the number to 0 or below leaves no evasion to try
    assert.deepEqual(tgt({ evasionPenalty: 60 }).choices.map((c) => c.id), ['none']);
});

test('Killing Strike: the attack cannot be avoided in both modes (card choices / locks), Take the Hit stays', () => {
    const dh2 = tgt({ unavoidable: true });
    assert.deepEqual(dh2.choices.map((c) => c.id), ['none']);
    assert.ok(dh2.notes.some((n) => /Killing Strike/.test(n)));
    const opp = tgt({ unavoidable: true, meleeMode: 'opposed', attackRoll: { roll: 20, target: 50 } });
    assert.deepEqual([opp.locks.parry, opp.locks.dodge, opp.locks.unavoidable], [true, true, true]);
    assert.match(opp.locks.reasons.parry, /Killing Strike/);
    assert.equal(om.isLocked(opp.locks, 'dodge'), true);
    assert.equal(om.isLocked(opp.locks, 'none'), false);
    // the GM toggles keep the Killing Strike lock
    assert.equal(om.toggleLock(opp.locks, 'parry').unavoidable, true);
    // without the talent nothing changes
    assert.deepEqual(tgt({}).choices.map((c) => c.id), ['dodge', 'parry', 'none']);
});

const { applyHits } = cr;
const victim = () => ({
    system: { armour: { body: { value: 3, toughnessBonus: 4 } }, wounds: { value: 30, critical: 0 }, fatigue: { value: 0 } },
    characteristics: { toughness: { bonus: 4 } },
    hasTalent: () => false,
    async update(d) {
        Object.assign(this.system.wounds, d.system.wounds);
        this.system.fatigue.value = d.system.fatigue.value;
        return this;
    },
});
const hit = (total, direct = 0) => ({ location: 'Body', totalDamage: total, totalPenetration: 0, totalFatigue: 0, conditionalFatigue: 0, directDamage: direct, damageType: 'Energy' });

test('Instrument of His Will: the direct damage ignores armour and Toughness Bonus, also when the normal damage is absorbed', async () => {
    const a = victim();
    const r = await applyHits(a, [hit(20, 6)]); // 20 - (3 + 4) = 13, +6
    assert.equal(r.hits[0].reducedDamage, 19);
    assert.equal(a.system.wounds.value, 30 - 19);
    const b = victim();
    const absorbed = await applyHits(b, [hit(5, 6)]); // 5 is absorbed completely, the 6 still hurts
    assert.equal(absorbed.hits[0].reducedDamage, 6);
    // other hits are not changed
    const c = victim();
    assert.equal((await applyHits(c, [hit(20)])).hits[0].reducedDamage, 13);
    assert.equal((await applyHits(victim(), [hit(5)])).hits[0].reducedDamage, 0);
});

test('only the first hit of an attack carries the direct damage (the card serialises it per hit)', () => {
    const first = cr.serializeHit({ ...hit(10, 6), location: 'Body' });
    const second = cr.serializeHit({ ...hit(10, 0), location: 'Body' });
    assert.deepEqual([first.directDamage, second.directDamage], [6, 0]);
});

/* ---- Fate: the time of the spending depends on the talent ---- */
function fateWorld(fate = 3) {
    const state = { fate, calls: [] };
    const seen = new Map();
    state.spend = async ({ label, requestId }) => {
        state.calls.push(requestId);
        if (seen.has(requestId)) return { ...seen.get(requestId), repeated: true };
        if (state.fate < 1) return { ok: false, reason: 'No Fate Point left.' };
        state.fate -= 1;
        const r = { ok: true, cost: 1 };
        seen.set(requestId, r);
        return r;
    };
    return state;
}
const both = () => ev(['Killing Strike', 'Instrument of His Will'], { target: { traits: new Set(['daemonic']) }, selected: { 'killing-strike': true, instrument: true } });

test('Fate: Killing Strike is spent on a miss too, Instrument of His Will only after a success', async () => {
    const plan = both();
    const miss = fateWorld();
    const missResults = await tr.spendTalentFate({ plan, success: false, spend: miss.spend, prefix: 'a1' });
    assert.deepEqual([missResults.map((r) => r.use.id), miss.fate], [['killing-strike'], 2]);
    const hitWorld = fateWorld();
    const hitResults = await tr.spendTalentFate({ plan, success: true, spend: hitWorld.spend, prefix: 'a2' });
    assert.deepEqual([hitResults.map((r) => r.use.id), hitWorld.fate], [['killing-strike', 'instrument-of-his-will'], 1]);
});

test('Fate: one Fate Point per chosen use, a repeated call for the same attack spends nothing more; nothing is spent without a chosen use', async () => {
    const plan = both();
    const w = fateWorld();
    await tr.spendTalentFate({ plan, success: true, spend: w.spend, prefix: 'a1' });
    await tr.spendTalentFate({ plan, success: true, spend: w.spend, prefix: 'a1' });
    assert.equal(w.fate, 1, 'two uses, spent once each');
    const idle = fateWorld();
    const none = await tr.spendTalentFate({ plan: ev(['Killing Strike']), success: true, spend: idle.spend, prefix: 'a3' });
    assert.deepEqual([none.length, idle.fate], [0, 3]);
    assert.deepEqual(await tr.spendTalentFate({ plan: null, success: true, spend: idle.spend, prefix: 'x' }), []);
});

test('Fate: no Fate Point left is reported, not ignored; Shrine World style free spends are the spend function\'s business', async () => {
    const w = fateWorld(0);
    const r = await tr.spendTalentFate({ plan: both(), success: true, spend: w.spend, prefix: 'a4' });
    assert.ok(r.every((x) => x.result.ok === false));
});

test('attack dialog: each option carries a short name and the long rule text as a tooltip', () => {
    const [o] = ev(['One-on-One']).options;
    assert.equal(o.name, 'One-on-One');
    assert.match(o.tip, /half the Weapon Skill Bonus/);
    const [h] = ev(['Hatred (Mutants)']).options;
    assert.equal(h.name, 'Hatred (mutants)');
    assert.match(h.tip, /Hatred group/);
});

test('Double Team: +10 for outnumbering, +10 more when an ally with the talent attacks too, melee only, never ticked by default', () => {
    assert.deepEqual(ev(['Double Team']).options.map((o) => [o.tick, o.checked]), [['double-team', false]]);
    assert.deepEqual(ev(['Double Team']).effects.attack, {});
    assert.deepEqual(ev(['Double Team'], { selected: { 'double-team': true } }).effects.attack, { 'Double Team': 10 });
    const both = ev(['Double Team'], { selected: { 'double-team': true, 'double-team-ally': true } });
    assert.equal(Object.values(both.effects.attack).reduce((a, b) => a + b, 0), 20);
    assert.deepEqual(ev(['Double Team'], { weapon: ranged, selected: { 'double-team': true } }).options, []);
});
