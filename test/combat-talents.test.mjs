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
