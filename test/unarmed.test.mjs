import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';

installFoundryStubs();
const u = await import('../src/module/rules/unarmed.mjs');
const { applyHits, defenceChoices, newTargetEntry } = await import('../src/module/rules/combat-resolution.mjs');

const names = (...n) => new Set(n.map((x) => x.toLowerCase().replace(/[^a-z0-9]/g, '')));

test('standard profile: 1d5-3 Impact, Penetration 0, no Primitive; the Strength Bonus is shown, never written into the formula', () => {
    const p = u.unarmedProfile({});
    assert.deepEqual([p.damage, p.damageType, p.penetration, p.primitive, p.kind, p.reroll], ['1d5-3', 'Impact', 0, null, 'plain', false]);
    assert.equal(u.damageText(p, 4), '1d5−3+4');
    assert.equal(u.damageText(p, 6), '1d5−3+6', 'follows a changed Strength Bonus');
    assert.doesNotMatch(p.damage, /\+/, 'the damage rules add the Strength Bonus once');
});

test('Natural Weapons: 1d10 and Primitive (7); Deadly Natural Weapons: no Primitive; only the trait changes it', () => {
    const nat = u.unarmedProfile({ traits: names('Natural Weapons') });
    assert.deepEqual([nat.damage, nat.primitive, nat.kind, nat.reroll], ['1d10', 7, 'natural', false]);
    const dead = u.unarmedProfile({ traits: names('Deadly Natural Weapons') });
    assert.deepEqual([dead.damage, dead.primitive, dead.kind], ['1d10', null, 'deadly']);
    assert.equal(u.unarmedProfile({ traits: names('Amphibious') }).damage, '1d5-3');
});

test('Unarmed Specialist: Deadly Natural Weapons and a re-roll option; also with Natural Weapons (FAQ), nothing doubled', () => {
    const s = u.unarmedProfile({ talents: names('Unarmed Specialist') });
    assert.deepEqual([s.damage, s.primitive, s.kind, s.reroll], ['1d10', null, 'deadly', true]);
    const both = u.unarmedProfile({ traits: names('Natural Weapons'), talents: names('Unarmed Specialist') });
    assert.deepEqual([both.damage, both.primitive, both.kind, both.reroll], ['1d10', null, 'deadly', true]);
    const all = u.unarmedProfile({ traits: names('Natural Weapons', 'Deadly Natural Weapons'), talents: names('Unarmed Specialist') });
    assert.equal(all.sources.length, 1, 'one source: no benefit is applied twice');
});

const fighter = (o) => ({ isAcolyte: true, weapons: [], traits: new Set(), ...o });

test('armed state of the target: Melee or Pistol equipped = armed; unknown is never guessed', () => {
    assert.equal(u.targetArmedState(fighter({ weapons: [{ class: 'Melee', equipped: true }] })), 'armed');
    assert.equal(u.targetArmedState(fighter({ weapons: [{ class: 'Pistol', equipped: true }] })), 'armed');
    assert.equal(u.targetArmedState(fighter({ weapons: [{ class: 'Basic', equipped: true }] })), 'unarmed', 'a rifle is neither Melee nor Pistol');
    assert.equal(u.targetArmedState(fighter({ weapons: [{ class: 'Melee', equipped: false }] })), 'unarmed', 'stowed');
    assert.equal(u.targetArmedState(fighter({ isAcolyte: false })), 'unknown');
    assert.equal(u.targetArmedState(fighter({ traits: names('Natural Weapons') })), 'unknown');
    assert.equal(u.targetArmedState(null), 'unknown');
});

test('attack malus: -20 only against an armed target; the dialog choice decides when it is unknown', () => {
    assert.equal(u.unarmedAttackMalus('armed'), -20);
    assert.equal(u.unarmedAttackMalus('unarmed'), 0);
    assert.equal(u.unarmedAttackMalus('unknown'), 0, 'not applied by guessing');
    assert.equal(u.unarmedAttackMalus('unknown', 'yes'), -20);
    assert.equal(u.unarmedAttackMalus('armed', 'no'), 0);
    assert.match(u.armedStateText('unknown'), /choose/);
});

test('Parry: -20 for an unarmed defender against an armed attacker; not otherwise', () => {
    assert.equal(u.parryMalus(fighter({}), true).malus, -20);
    assert.equal(u.parryMalus(fighter({}), false).malus, 0, 'attacker unarmed');
    assert.equal(u.parryMalus(fighter({ weapons: [{ class: 'Melee', equipped: true }] }), true).malus, 0, 'the defender holds a weapon');
    const unknown = u.parryMalus(fighter({ isAcolyte: false }), true);
    assert.equal(unknown.malus, 0);
    assert.match(unknown.note, /GM/);
});

test('the Parry number of the card follows the malus (and not for other defenders)', () => {
    const defender = (weapons) => ({ type: 'acolyte', items: weapons, skills: { dodge: { current: 40 }, parry: { current: 45 } } });
    const bare = defender([]);
    const armed = defender([{ type: 'weapon', name: 'Sword', system: { class: 'Melee', equipped: true } }]);
    assert.equal(defenceChoices(bare, { melee: true, attackerArmed: true }).find((c) => c.id === 'parry').target, 25);
    assert.equal(defenceChoices(bare, { melee: true, attackerArmed: false }).find((c) => c.id === 'parry').target, 45);
    assert.equal(defenceChoices(armed, { melee: true, attackerArmed: true }).find((c) => c.id === 'parry').target, 45);
    assert.equal(defenceChoices(bare, { melee: true, attackerArmed: true }).find((c) => c.id === 'dodge').target, 40);
    const entry = newTargetEntry({ target: { uuid: 'x', name: 'Bare', ...bare }, hits: [], melee: true, attackerArmed: true });
    assert.ok(entry.notes.some((n) => /Parry −20/.test(n)));
});

test('fatigue: damage after the reductions at least the Toughness Bonus (and some damage)', () => {
    assert.equal(u.unarmedFatigue(3, 3), 1);
    assert.equal(u.unarmedFatigue(2, 3), 0);
    assert.equal(u.unarmedFatigue(9, 3), 1, 'one Fatigue, not more');
    assert.equal(u.unarmedFatigue(0, 0), 0, 'no damage, no Fatigue');
});

/** A target with armour 2 and Toughness Bonus 3 on the body; the damage is applied through the real application */
const target = () => ({
    system: { armour: { body: { value: 2, toughnessBonus: 3 } }, wounds: { value: 20, critical: 0 }, fatigue: { value: 0 } },
    characteristics: { toughness: { bonus: 3 } },
    hasTalent: () => false,
    async update(d) {
        this.system.wounds.value = d.system.wounds.value;
        this.system.wounds.critical = d.system.wounds.critical;
        this.system.fatigue.value = d.system.fatigue.value;
        return this;
    },
});
const hit = (total) => ({ location: 'Body', totalDamage: total, totalPenetration: 0, totalFatigue: 0, conditionalFatigue: 1, damageType: 'Impact' });

test('applied hit: at the threshold the target gains 1 Fatigue, below it none (after armour and Toughness Bonus)', async () => {
    const t = target();
    await applyHits(t, [hit(8)]); // 8 - (2 + 3) = 3 >= 3
    assert.equal(t.system.fatigue.value, 1);
    const t2 = target();
    const r = await applyHits(t2, [hit(7)]); // 2 < 3
    assert.equal(t2.system.fatigue.value, 0);
    assert.match(r.hits[0].fatigueNote, /no Fatigue/);
    const t3 = target();
    const r3 = await applyHits(t3, [hit(30)]);
    assert.equal(t3.system.fatigue.value, 1, 'a big hit is still one Fatigue');
    assert.match(r3.hits[0].fatigueNote, /\+1 Fatigue/);
});

test('other weapons are not affected: no conditional Fatigue, the normal Fatigue of a hit is unchanged', async () => {
    const t = target();
    await applyHits(t, [{ ...hit(30), conditionalFatigue: 0 }]);
    assert.equal(t.system.fatigue.value, 0);
    const t2 = target();
    await applyHits(t2, [{ ...hit(30), conditionalFatigue: 0, totalFatigue: 2 }]);
    assert.equal(t2.system.fatigue.value, 2);
});

test('a hit that is applied twice would only be applied through the card state: one application adds one Fatigue', async () => {
    const t = target();
    await applyHits(t, [hit(10)]);
    assert.equal(t.system.fatigue.value, 1);
});

test('re-roll: the new roll replaces the old one, modifiers stay, the first result is kept for the card', () => {
    const before = { damageRolled: 3, totalDamage: 7, damageModifiers: [{ name: 'strength bonus', value: 4 }] };
    const after = u.rerolledHit(before, 8);
    assert.deepEqual([after.damageRolled, after.totalDamage, after.rerolledFrom], [8, 12, 3]);
    assert.equal(u.rerolledHit({ damageRolled: 5, totalDamage: 5, damageModifiers: [] }, 0).totalDamage, 0);
});

test('fighterOf reads plain actor data', () => {
    const f = u.fighterOf({ type: 'acolyte', items: [{ type: 'weapon', system: { class: 'Melee', equipped: true } }, { type: 'trait', name: 'Natural Weapons' }] });
    assert.deepEqual([f.isAcolyte, f.weapons.length, f.traits.has('naturalweapons')], [true, 1, true]);
});

/* ---- the row of the weapon table ---- */
const ctx = await import('../src/module/sheets/actor/dossier-context.mjs');

function sheetActor(extra = []) {
    const weapon = (name, equipped) => ({ id: name, type: 'weapon', name, img: 'x.png', isWeapon: true, isMelee: true, isRanged: false, equipped, system: { class: 'Melee', type: 'Low-Tech', damage: '1d10', damageType: 'Rending', penetration: 1, rateOfFire: {}, clip: {}, equipped } });
    const profile = u.unarmedProfile({});
    return {
        id: 'a',
        items: [weapon('Sword', true), ...extra],
        characteristics: { strength: { bonus: 4 }, weaponSkill: { total: 45 } },
        get unarmedWeapon() {
            // a fresh virtual weapon on every call, like the real getter
            return { id: u.UNARMED_ID, name: u.UNARMED_NAME, img: 'fist.svg', unarmedProfile: profile };
        },
    };
}

test('the table always has exactly one Unarmed Attack row, innate, with the current Strength Bonus and Weapon Skill', () => {
    const actor = sheetActor();
    const first = ctx.buildWeapons(actor);
    const second = ctx.buildWeapons(actor); // loading again
    for (const rows of [first, second]) {
        assert.equal(rows.filter((r) => r.innate).length, 1);
        assert.equal(rows[0].innate, true);
    }
    const row = first[0];
    assert.deepEqual([row.name, row.damage, row.damageType, row.penetration, row.weaponSkill, row.usesAmmo, row.equipped], ['Unarmed Attack', '1d5−3+4', 'Impact', 0, 45, false, true]);
    actor.characteristics.strength.bonus = 6;
    assert.equal(ctx.buildWeapons(actor)[0].damage, '1d5−3+6');
});

test('it appears next to an equipped weapon, and a former inventory item "Unarmed" is not listed a second time', () => {
    const legacy = { id: 'old', type: 'weapon', name: 'Unarmed', isWeapon: true, isMelee: true, system: { class: 'Melee', type: 'Low-Tech', damage: '1d5-3', damageType: 'Impact', equipped: true, rateOfFire: {}, clip: {} } };
    const rows = ctx.buildWeapons(sheetActor([legacy]));
    assert.deepEqual(rows.map((r) => r.name), ['Unarmed Attack', 'Sword']);
});
