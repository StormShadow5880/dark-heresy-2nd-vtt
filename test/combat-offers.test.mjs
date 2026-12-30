import test from 'node:test';
import assert from 'node:assert/strict';
import { luminenProfiles, luminenStrain } from '../src/module/rules/luminen.mjs';
import { initiativeFor } from '../src/module/rules/initiative.mjs';
import { secondTargetCheck } from '../src/module/rules/action-offers.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const items = (...names) => names.map((name) => ({ type: 'talent', name }));
const t = (...names) => talentsOf(items(...names));

test('Luminen Shock: melee 1d10 + WPB Energy, Pen 0, Shocking; Blast: pistol, 10 m, single shot, 1d10 + 2 x WPB', () => {
    const [shock, blast] = luminenProfiles({ talents: t('Luminen Shock', 'Luminen Blast'), willpowerBonus: 4 });
    assert.deepEqual([shock.class, shock.damage, shock.bonus, shock.damageType, shock.penetration], ['Melee', '1d10', 4, 'Energy', 0]);
    assert.deepEqual([blast.class, blast.range, blast.bonus, blast.rateOfFire], ['Pistol', 10, 8, { single: 1, burst: 0, full: 0 }]);
    assert.ok(shock.specials.some((s) => s.name === 'Shocking') && blast.specials.some((s) => s.name === 'Shocking'));
    assert.deepEqual(luminenProfiles({ talents: t(), willpowerBonus: 4 }), []);
    assert.equal(luminenProfiles({ talents: t('Luminen Shock'), willpowerBonus: 4 }).length, 1);
});

test('Luminen: a failed Toughness test costs 1 Fatigue', () => {
    assert.equal(luminenStrain({ success: false }).fatigue, 1);
    assert.equal(luminenStrain({ success: true }).fatigue, 0);
});

test('Constant Vigilance: two dice, the better of the named characteristic and Agility', () => {
    const ch = { agility: { bonus: 3 }, intelligence: { bonus: 5 }, perception: { bonus: 4 } };
    const r = initiativeFor({ items: items('Constant Vigilance (Intelligence)'), characteristics: ch });
    assert.deepEqual([r.base, r.bonus, r.characteristic], ['2d10kh', 5, 'intelligence']);
    const per = initiativeFor({ items: items('Constant Vigilance (Perception)'), characteristics: ch });
    assert.deepEqual([per.bonus, per.characteristic], [4, 'perception']);
    const free = initiativeFor({ items: items('Constant Vigilance'), characteristics: ch });
    assert.equal(free.bonus, 5);
    const low = initiativeFor({ items: items('Constant Vigilance (Intelligence)'), characteristics: { ...ch, intelligence: { bonus: 2 } } });
    assert.deepEqual([low.base, low.bonus, low.characteristic], ['2d10kh', 3, 'agility'], 'never worse than Agility');
    const none = initiativeFor({ items: items(), characteristics: ch });
    assert.deepEqual([none.base, none.bonus, none.note], ['1d10', 3, '']);
});

test('Independent Targeting: a second target beyond 10 m needs the talent', () => {
    assert.equal(secondTargetCheck({ distance: 8, talents: t() }).ok, true);
    assert.equal(secondTargetCheck({ distance: 12, talents: t() }).ok, false);
    assert.equal(secondTargetCheck({ distance: 12, talents: t('Independent Targeting') }).ok, true);
    assert.equal(secondTargetCheck({ distance: 12, sameTarget: true, talents: t() }).ok, true);
    assert.equal(secondTargetCheck({ distance: NaN, talents: t() }).ok, true, 'an unknown position never blocks');
});
