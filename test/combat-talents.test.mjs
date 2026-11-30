import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';

installFoundryStubs();
const tq = await import('../src/module/rules/talent-query.mjs');
const ct = await import('../src/module/rules/combat-talents.mjs');
const cr = await import('../src/module/rules/combat-resolution.mjs');

const talents = (...names) => tq.talentsOf(names.map((name) => ({ type: 'talent', name })));
const specials = (...names) => names.map((name) => ({ name }));

test('talent query: names and specialisations, a talent without a specialisation never matches a spec', () => {
    const t = talents('Two-Weapon Wielder (Melee, Ranged)', 'Hatred (Mutants)', 'Swift Attack');
    assert.equal(tq.hasTalent(t, 'Two-Weapon Wielder', 'Melee'), true);
    assert.equal(tq.hasTalent(t, 'Two-Weapon Wielder', 'Ranged'), true);
    assert.equal(tq.hasTalent(t, 'Hatred'), true);
    assert.deepEqual(tq.specsOf(t, 'Hatred'), ['mutants']);
    assert.equal(tq.hasTalent(t, 'Swift Attack', 'Melee'), false);
    assert.equal(tq.hasTalent(talents('Two-Weapon Wielder (Melee)'), 'Two-Weapon Wielder', 'Ranged'), false);
    assert.equal(tq.hasTalent([], 'Swift Attack'), false);
});

test('Swift Attack needs the talent, Lightning Attack needs its own talent', () => {
    assert.equal(ct.actionAvailability('Swift Attack', { talents: talents() }).ok, false);
    assert.match(ct.actionAvailability('Swift Attack', { talents: talents() }).reasons[0], /needs the talent Swift Attack/);
    assert.equal(ct.actionAvailability('Swift Attack', { talents: talents('Swift Attack') }).ok, true);
    // the Swift Attack talent does not give Lightning Attack (it is its prerequisite, a separate talent)
    assert.equal(ct.actionAvailability('Lightning Attack', { talents: talents('Swift Attack') }).ok, false);
    assert.equal(ct.actionAvailability('Lightning Attack', { talents: talents('Swift Attack', 'Lightning Attack') }).ok, true);
});

test('Unbalanced and Unwieldy forbid Lightning Attack but not Swift Attack', () => {
    const t = talents('Swift Attack', 'Lightning Attack');
    for (const quality of ['Unbalanced', 'Unwieldy']) {
        const lightning = ct.actionAvailability('Lightning Attack', { talents: t, specials: specials(quality) });
        assert.equal(lightning.ok, false, quality);
        assert.match(lightning.reasons.join(), new RegExp(`not with an ${quality} weapon`));
        assert.equal(ct.actionAvailability('Swift Attack', { talents: t, specials: specials(quality) }).ok, true, `Swift Attack with ${quality}`);
    }
    // both reasons together
    assert.equal(ct.actionAvailability('Lightning Attack', { talents: talents(), specials: specials('Unwieldy') }).reasons.length, 2);
});

test('other actions have no talent requirement in the project data', () => {
    for (const name of ['Standard Attack', 'Called Shot', 'All Out Attack', 'Charge', 'Stun', 'Aim']) assert.deepEqual(ct.actionAvailability(name, { talents: [] }), { ok: true, reasons: [] });
});

test('the option off: the old behaviour (no talent check), the weapon qualities still count', () => {
    assert.equal(ct.actionAvailability('Swift Attack', { talents: [], gating: false }).ok, true);
    assert.equal(ct.actionAvailability('Lightning Attack', { talents: [], gating: false }).ok, true);
    assert.equal(ct.actionAvailability('Lightning Attack', { talents: [], specials: specials('Unbalanced'), gating: false }).ok, false);
});

test('not choosable actions stay in the list with the reason', () => {
    const list = ct.actionOptions([{ name: 'Standard Attack' }, { name: 'Swift Attack' }, { name: 'Lightning Attack' }], { talents: talents('Swift Attack'), specials: [] });
    assert.deepEqual(list.map((o) => [o.name, o.disabled]), [['Standard Attack', false], ['Swift Attack', false], ['Lightning Attack', true]]);
    assert.match(list[2].label, /Lightning Attack \(needs the talent Lightning Attack\)/);
});

test('Unwieldy: no Parry when every wielded melee weapon is Unwieldy (both modes); with a suitable weapon or none it is possible', () => {
    const w = (specials, equipped = true) => ({ class: 'Melee', equipped, specials });
    assert.equal(ct.unwieldyBlocksParry([w(['Unwieldy'])]), true);
    assert.equal(ct.unwieldyBlocksParry([w(['Unwieldy']), w([])]), false);
    assert.equal(ct.unwieldyBlocksParry([w(['Unwieldy'], false)]), false, 'stowed');
    assert.equal(ct.unwieldyBlocksParry([]), false);
    // the DH2 mode: the Parry is not offered, Dodge stays
    const def = (specs) => ({ type: 'acolyte', skills: { dodge: { current: 40 }, parry: { current: 45 } }, items: [{ type: 'weapon', name: 'Hammer', id: 'h', system: { class: 'Melee', equipped: true }, items: specs.map((n) => ({ type: 'attackSpecial', name: n, system: { enabled: true } })) }] });
    const dh2 = cr.newTargetEntry({ target: def(['Unwieldy']), hits: [{}], melee: true });
    assert.deepEqual(dh2.choices.map((c) => c.id), ['dodge', 'none']);
    assert.deepEqual(cr.newTargetEntry({ target: def([]), hits: [{}], melee: true }).choices.map((c) => c.id), ['dodge', 'parry', 'none']);
});

/* ---- two-weapon combat ---- */
const melee = (name, extra = {}) => ({ id: name, name, isMelee: true, isRanged: false, class: 'Melee', specials: [], ...extra });
const pistol = (name) => ({ id: name, name, isMelee: false, isRanged: true, class: 'Pistol', specials: [] });
const basic = (name) => ({ id: name, name, isMelee: false, isRanged: true, class: 'Basic', specials: [] });
const status = (a, b, ...t) => ct.twoWeaponStatus(a, b, talents(...t));

test('one-handed: melee without the Two-Handed quality, ranged only Pistols; no identical weapon type is required', () => {
    assert.equal(ct.isOneHanded(melee('Sword')), true);
    assert.equal(ct.isOneHanded(melee('Great Weapon', { specials: [{ name: 'Two-Handed' }] })), false);
    assert.equal(ct.isOneHanded(pistol('Laspistol')), true);
    assert.equal(ct.isOneHanded(basic('Lasgun')), false);
    assert.equal(status(melee('Sword'), melee('Axe'), 'Two-Weapon Wielder (Melee)').allowed, true, 'two different melee weapons');
});

test('two melee weapons need Two-Weapon Wielder (Melee), two pistols (Ranged), a melee and a ranged weapon both', () => {
    assert.equal(status(melee('Sword'), melee('Axe'), 'Two-Weapon Wielder (Melee)').allowed, true);
    assert.equal(status(melee('Sword'), melee('Axe'), 'Two-Weapon Wielder (Ranged)').allowed, false);
    assert.equal(status(pistol('A'), pistol('B'), 'Two-Weapon Wielder (Ranged)').allowed, true);
    assert.equal(status(pistol('A'), pistol('B'), 'Two-Weapon Wielder (Melee)').allowed, false);
    assert.equal(status(melee('Sword'), pistol('Laspistol'), 'Two-Weapon Wielder (Melee)').allowed, false, 'only one of the two specialisations');
    assert.equal(status(melee('Sword'), pistol('Laspistol'), 'Two-Weapon Wielder (Ranged)').allowed, false);
    assert.equal(status(melee('Sword'), pistol('Laspistol'), 'Two-Weapon Wielder (Melee)', 'Two-Weapon Wielder (Ranged)').allowed, true);
    assert.equal(status(melee('Sword'), pistol('Laspistol'), 'Two-Weapon Wielder (Melee, Ranged)').allowed, true);
    assert.match(status(melee('Sword'), pistol('Laspistol'), 'Two-Weapon Wielder (Melee)').reasons.join(), /Two-Weapon Wielder \(Ranged\)/);
});

test('without Two-Weapon Wielder there is no additional attack, two-handed weapons and the same weapon twice are refused', () => {
    assert.equal(status(melee('Sword'), melee('Axe')).allowed, false);
    assert.equal(status(basic('Lasgun'), pistol('Laspistol'), 'Two-Weapon Wielder (Ranged)').allowed, false);
    assert.equal(status(melee('Sword'), melee('Sword'), 'Two-Weapon Wielder (Melee)').allowed, false);
    assert.equal(ct.twoWeaponStatus(melee('Sword'), null, talents('Two-Weapon Wielder (Melee)')).allowed, false);
});

test('the penalty: -20, -10 with Ambidextrous, none with Two-Weapon Master (which does not replace Two-Weapon Wielder)', () => {
    const base = ['Two-Weapon Wielder (Melee)'];
    assert.deepEqual([status(melee('S'), melee('A'), ...base).penalty, status(melee('S'), melee('A'), ...base).penaltyFrom], [-20, 'Two-Weapon Wielder']);
    assert.deepEqual([status(melee('S'), melee('A'), ...base, 'Ambidextrous').penalty, status(melee('S'), melee('A'), ...base, 'Ambidextrous').penaltyFrom], [-10, 'Ambidextrous']);
    assert.equal(status(melee('S'), melee('A'), ...base, 'Ambidextrous', 'Two-Weapon Master').penalty, 0);
    assert.equal(status(melee('S'), melee('A'), ...base, 'Two-Weapon Master').penalty, 0);
    assert.equal(status(melee('S'), melee('A'), 'Two-Weapon Master').allowed, false, 'Master alone gives no extra attack');
    // Ambidextrous alone is no two-weapon attack either
    assert.equal(status(melee('S'), melee('A'), 'Ambidextrous').allowed, false);
});

test('the plan: the first attack has to be an allowed Half Action attack, the second weapon has its own action', () => {
    const t = talents('Two-Weapon Wielder (Melee)');
    const plan = (choice) => ct.twoWeaponPlan({ primary: melee('S'), secondary: melee('A'), talents: t, choice: { enabled: true, ...choice } });
    assert.equal(plan({ primaryAction: 'Standard Attack', secondaryAction: 'Standard Attack' }).allowed, true);
    assert.equal(plan({ primaryAction: 'Swift Attack', secondaryAction: 'Lightning Attack' }).allowed, true, 'the attack types are chosen separately');
    assert.equal(plan({ primaryAction: 'Called Shot', secondaryAction: 'Standard Attack' }).allowed, false, 'a Full Action attack is no Half Action attack');
    assert.equal(plan({ primaryAction: 'Standard Attack', secondaryAction: 'Charge' }).allowed, false);
    for (const name of ['Feint', 'Knock Down', 'Stun', 'Grapple', 'All Out Attack']) assert.equal(ct.twoWeaponAction(name), false, name);
    assert.equal(plan({ primaryAction: 'Standard Attack', secondaryAction: 'Standard Attack' }).charges, 1);
});

test('the sequence: the Half Action is charged once, two attacks each with their own roll; without the choice or the talent one attack', async () => {
    const run = async (plan, charge = async () => true) => {
        const log = [];
        const r = await ct.runTwoWeaponSequence({ plan, charge: async () => (log.push('charge'), charge()), attackPrimary: async () => log.push('first'), attackSecondary: async () => log.push('second') });
        return { r, log };
    };
    const t = talents('Two-Weapon Wielder (Melee)');
    const on = ct.twoWeaponPlan({ primary: melee('S'), secondary: melee('A'), talents: t, choice: { enabled: true, primaryAction: 'Standard Attack', secondaryAction: 'Standard Attack' } });
    const both = await run(on);
    assert.deepEqual([both.log, both.r.charged, both.r.attacks], [['charge', 'first', 'second'], 1, 2]);
    const off = await run({ ...on, enabled: false });
    assert.deepEqual([off.log, off.r.attacks], [['charge', 'first'], 1]);
    const noTalent = await run(ct.twoWeaponPlan({ primary: melee('S'), secondary: melee('A'), talents: talents(), choice: { enabled: true, primaryAction: 'Standard Attack', secondaryAction: 'Standard Attack' } }));
    assert.deepEqual([noTalent.log, noTalent.r.attacks], [['charge', 'first'], 1], 'wielding two weapons gives no additional attack');
    const refused = await run(on, async () => false);
    assert.deepEqual([refused.log, refused.r.ok, refused.r.attacks], [['charge'], false, 0], 'no action, no attack at all');
});

test('the second attack does not depend on the result of the first (an attack can hit in the optional melee mode although its own roll failed)', async () => {
    const t = talents('Two-Weapon Wielder (Melee)');
    const plan = ct.twoWeaponPlan({ primary: melee('S'), secondary: melee('A'), talents: t, choice: { enabled: true, primaryAction: 'Standard Attack', secondaryAction: 'Standard Attack' } });
    let second = 0;
    await ct.runTwoWeaponSequence({ plan, charge: async () => true, attackPrimary: async () => ({ success: false }), attackSecondary: async () => second++ });
    assert.equal(second, 1);
});

test('Two-Weapon Master per discipline only removes the penalty for the disciplines it covers', () => {
    const base = ['Two-Weapon Wielder (Melee, Ranged)'];
    assert.equal(status(melee('S'), melee('A'), ...base, 'Two-Weapon Master (Melee)').penalty, 0);
    assert.equal(status(melee('S'), melee('A'), ...base, 'Two-Weapon Master (Ranged)').penalty, 20 * -1 || -20);
});
