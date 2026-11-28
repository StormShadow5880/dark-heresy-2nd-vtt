import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
const m = await import('../src/module/rules/ammo-model.mjs');

const data = yaml.load(readFileSync(new URL('../src/data/ammo-effects.yml', import.meta.url), 'utf8'));
const ammoDocs = yaml.loadAll(readFileSync(new URL('../src/packs/ammo/ammo.yml', import.meta.url), 'utf8')).filter(Boolean);
const standard = yaml.loadAll(readFileSync(new URL('../src/packs/ammo/standard.yml', import.meta.url), 'utf8')).filter(Boolean);
const weapons = yaml.loadAll(readFileSync(new URL('../src/packs/weapons/weapons.yml', import.meta.url), 'utf8')).filter(Boolean).map((w) => ({ name: w.name, ...(w.data ?? w.system) }));
const weaponView = (w) => ({ name: w.name, type: w.type, clipMax: w.clip?.max ?? 0, clipValue: w.clip?.max ?? 0, loaded: null });
const eff = (name) => data[name].effects;

test('standard ammunition adds no modifier: the profile equals the weapon', () => {
    const p = m.effectiveProfile({ specials: [{ name: 'Reliable', level: true }] }, [], {});
    assert.deepEqual([p.damage, p.penetration, p.attack, p.fireRate, p.damageType, p.notes.length], [{ set: null, add: {} }, { set: null, add: {} }, {}, null, null, 0]);
    assert.deepEqual(p.specials, [{ name: 'Reliable', level: true }]);
});

test('add: Expander +1 damage, +1 penetration; Man-Stopper +3 penetration; Tox -2 damage (the compendium value)', () => {
    const e = m.effectiveProfile({}, eff('Expander Rounds'));
    assert.deepEqual([Object.values(e.damage.add), Object.values(e.penetration.add)], [[1], [1]]);
    assert.deepEqual(Object.values(m.effectiveProfile({}, eff('Man-Stopper Bullets')).penetration.add), [3]);
    assert.deepEqual(Object.values(m.effectiveProfile({}, eff('Tox Rounds')).damage.add), [-2]);
    assert.equal(data['Tox Rounds'].verification, 'conflict');
});

test('set: thermal bolts replace damage and penetration, the base values stay untouched', () => {
    const p = m.effectiveProfile({}, eff('Emperors Light Thermal Bolts'));
    assert.deepEqual([p.damage.set, p.penetration.set], ['1d10', 6]);
});

test('specials: Hot-Shot removes Reliable and adds Tearing, nothing is doubled when it runs twice', () => {
    const base = { specials: [{ name: 'Reliable', level: true }, { name: 'Accurate', level: true }] };
    const once = m.effectiveProfile(base, eff('Hot-Shot Charge Packs'));
    assert.deepEqual(once.specials.map((s) => s.name), ['Accurate', 'Tearing']);
    const twice = m.effectiveProfile({ specials: once.specials }, eff('Hot-Shot Charge Packs'));
    assert.deepEqual(twice.specials.map((s) => s.name), ['Accurate', 'Tearing']);
    assert.equal(once.fireRate, 1);
    assert.deepEqual(base.specials.map((s) => s.name), ['Reliable', 'Accurate'], 'the input is not changed');
});

test('Explosive: attack -10, damage type, Blast added, Primitive removed', () => {
    const p = m.effectiveProfile({ specials: [{ name: 'Primitive', level: true }] }, eff('Explosive Arrows/Quarrels'));
    assert.deepEqual([p.damageType, p.specials.map((s) => s.name), Object.values(p.attack)], ['explosive', ['Blast'], [-10]]);
});

test('conditional: Tempest +3 only against a target with the Machine trait', () => {
    const machine = { items: [{ type: 'trait', name: 'Machine' }] };
    assert.deepEqual(Object.values(m.effectiveProfile({}, eff('Tempest Bolt Shells'), { targetActor: machine }).damage.add), [3]);
    const none = m.effectiveProfile({}, eff('Tempest Bolt Shells'), { targetActor: { items: [] } });
    assert.deepEqual(Object.values(none.damage.add), []);
    assert.equal(none.skipped.length, 1);
    assert.equal(m.effectiveProfile({}, eff('Tempest Bolt Shells')).damageType, 'energy', 'unconditional parts still apply');
});

test('Psybolts: +1 damage per Psy Rating', () => {
    assert.deepEqual(Object.values(m.effectiveProfile({}, eff('Psybolts'), { psyRating: 4 }).damage.add), [4]);
    assert.deepEqual(Object.values(m.effectiveProfile({}, eff('Psybolts'), {}).damage.add), [0]);
});

test('manual effects are listed for the GM, never calculated', () => {
    const p = m.effectiveProfile({}, eff('Purgatus Stakes'));
    assert.equal(p.notes.length, 1);
    assert.match(p.notes[0].test, /Willpower/);
    assert.equal(m.automationOf(eff('Purgatus Stakes')), 'partial');
    assert.equal(m.automationOf(eff('Bleeder Rounds')), 'manual');
    assert.equal(m.automationOf(eff('Man-Stopper Bullets')), 'auto');
    assert.equal(m.automationOf([]), 'none');
});

test('no leftover effects after a change: the profile only knows the loaded ammunition', () => {
    const base = { specials: [{ name: 'Reliable', level: true }] };
    const hot = m.effectiveProfile(base, eff('Hot-Shot Charge Packs'));
    const std = m.effectiveProfile(base, []);
    assert.equal(hot.specials.some((s) => s.name === 'Tearing'), true);
    assert.equal(std.specials.some((s) => s.name === 'Tearing'), false);
    assert.deepEqual(std.specials, base.specials);
});

test('copies without effects use the compendium defaults, own effects win', () => {
    const defaults = new Map([['Man-Stopper Bullets', eff('Man-Stopper Bullets')]]);
    assert.equal(m.effectsOf({ name: 'Man-Stopper Bullets', system: { effects: [] } }, defaults).length, 1);
    assert.equal(m.effectsOf({ name: 'Man-Stopper Bullets', system: { effects: [{ op: 'manual', text: 'x' }] } }, defaults).length, 1);
    assert.equal(m.effectsOf({ name: 'Man-Stopper Bullets', system: { effects: [{ op: 'manual', text: 'x' }] } }, defaults)[0].op, 'manual');
    assert.deepEqual(m.effectsOf({ name: 'Own ammo', system: {} }, defaults), []);
});

test('compatibility: names, types, name parts; an unrelated weapon is refused', () => {
    const las = { name: 'Lasgun', type: 'Las', clipMax: 60 };
    assert.equal(m.compatibility(las, { name: 'Hot-Shot', compat: data['Hot-Shot Charge Packs'].compat }).ok, true);
    assert.equal(m.compatibility({ name: 'Autogun', type: 'Solid Projectile', clipMax: 30 }, { name: 'Hot-Shot', compat: data['Hot-Shot Charge Packs'].compat }).ok, false);
    assert.equal(m.compatibility({ name: 'Heavy Crossbow', type: 'Low-Tech', clipMax: 1 }, { name: 'Purity', compat: data['Purity Bolts'].compat }).ok, true);
    assert.equal(m.compatibility(las, { name: 'Free', compat: {} }).ok, true, 'no restriction stated');
});

test('a magazine with a fixed size only fits a weapon with that size', () => {
    const mag = { name: 'Standard (Autogun)', capacity: 30, compat: { names: ['Autogun'] } };
    assert.equal(m.compatibility({ name: 'Autogun', type: 'Solid Projectile', clipMax: 30 }, mag).ok, true);
    assert.match(m.compatibility({ name: 'Autogun', type: 'Solid Projectile', clipMax: 20 }, mag).reason, /size/);
});

const autogun = { name: 'Autogun', type: 'Solid Projectile', clipMax: 30, clipValue: 12, loaded: { name: 'Standard Ammunition (Autogun)' } };
const rounds = (plan) => plan.weaponClip + (plan.returned?.rounds ?? 0);

test('loading: the loaded magazine goes back with its rounds, the new one moves in (rounds are conserved)', () => {
    const mag = { id: 'm1', name: 'Man-Stopper Bullets', rounds: -1, capacity: 0, compat: data['Man-Stopper Bullets'].compat };
    const plan = m.planLoad(autogun, mag);
    assert.equal(plan.ok, true);
    assert.deepEqual([plan.weaponClip, plan.returned.rounds, plan.returned.name], [30, 12, 'Standard Ammunition (Autogun)']);
    assert.equal(rounds(plan), 42, '12 in the weapon + 30 in the new magazine');
});

test('a partly used magazine keeps its rounds; an empty one goes back too and does not vanish', () => {
    const partial = { id: 'm2', name: 'Expander Rounds', rounds: 7, capacity: 0, compat: data['Expander Rounds'].compat };
    assert.equal(m.planLoad(autogun, partial).weaponClip, 7);
    const empty = m.planLoad({ ...autogun, clipValue: 0 }, partial);
    assert.deepEqual(empty.returned, { name: 'Standard Ammunition (Autogun)', rounds: 0, capacity: 30 });
});

test('a weapon without a loaded magazine and without rounds returns nothing', () => {
    const plan = m.planLoad({ ...autogun, clipValue: 0, loaded: null }, { name: 'X', rounds: 5, compat: {} });
    assert.equal(plan.returned, null);
});

test('incompatible or too full magazines are refused', () => {
    const lasMag = { name: 'Hot-Shot', rounds: -1, compat: data['Hot-Shot Charge Packs'].compat };
    assert.equal(m.planLoad(autogun, lasMag).ok, false);
    assert.equal(m.planLoad(autogun, { name: 'Big', rounds: 50, compat: {} }).ok, false);
    assert.equal(m.planLoad({ ...autogun, clipMax: 0 }, { name: 'X', rounds: 1, compat: {} }).ok, false);
});

test('unloading returns the loaded magazine with its rounds; nothing loaded is refused', () => {
    const plan = m.planUnload(autogun);
    assert.deepEqual([plan.ok, plan.weaponClip, plan.returned.rounds], [true, 0, 12]);
    assert.equal(m.planUnload({ ...autogun, clipValue: 0, loaded: null }).ok, false);
});

test('reserve: only compatible magazines count, -1 means a full magazine', () => {
    const mags = [
        { name: 'Man-Stopper', rounds: -1, compat: data['Man-Stopper Bullets'].compat },
        { name: 'Expander', rounds: 10, compat: data['Expander Rounds'].compat },
        { name: 'Hot-Shot', rounds: -1, compat: data['Hot-Shot Charge Packs'].compat },
    ];
    const r = m.reserveFor(autogun, mags);
    assert.deepEqual([r.count, r.rounds], [2, 40]);
});

/* ---- the data ---- */

test('data: every compendium ammunition has an entry and every effect is valid', () => {
    for (const d of ammoDocs) assert.ok(data[d.name], d.name);
    for (const [name, a] of Object.entries(data)) {
        assert.ok(ammoDocs.some((d) => d.name === name), `${name} is not in the compendium`);
        assert.ok(['derived', 'conflict', 'text-only'].includes(a.verification), name);
        for (const e of a.effects) {
            assert.ok(['add', 'set', 'damage-type', 'special-add', 'special-remove', 'manual'].includes(e.op), `${name}: ${e.op}`);
            if (e.op === 'add' || e.op === 'set') assert.ok(m.TARGETS.includes(e.target), `${name}: ${e.target}`);
            if (e.op === 'manual') assert.equal(e.verified, 'text');
        }
    }
});

test('data: the compendium numbers and the effects agree (damage and penetration of the item)', () => {
    for (const d of ammoDocs) {
        const e = data[d.name].effects;
        const dmg = d.data.damage;
        const pen = d.data.penetration;
        if (typeof dmg === 'number') assert.ok(e.some((x) => x.target === 'damage' && x.value === dmg), `${d.name}: damage ${dmg}`);
        if (typeof pen === 'number') assert.ok(e.some((x) => x.target === 'penetration' && x.value === pen), `${d.name}: penetration ${pen}`);
        // the specials of the compendium are the specials of the effects (true / level = add, false = remove)
        for (const [k, v] of Object.entries(d.data.special ?? {})) {
            const name = k.replace(/^./, (c) => c.toUpperCase());
            assert.ok(e.some((x) => x.name === name && x.op === (v === false ? 'special-remove' : 'special-add')), `${d.name}: ${name}`);
            if (typeof v === 'number') assert.equal(e.find((x) => x.name === name).level, v, `${d.name}: level of ${name}`);
        }
    }
});

test('data: every named weapon of the compatibility exists and every name part matches a weapon', () => {
    const names = new Set(weapons.map((w) => w.name));
    const types = new Set(weapons.map((w) => w.type));
    for (const [name, a] of Object.entries(data)) {
        for (const n of a.compat.names ?? []) assert.ok(names.has(n), `${name}: weapon ${n}`);
        for (const t of a.compat.types ?? []) assert.ok(types.has(t), `${name}: type ${t}`);
        for (const p of a.compat.nameIncludes ?? []) assert.ok(weapons.some((w) => w.name.toLowerCase().includes(p)), `${name}: ${p}`);
        assert.ok(weapons.some((w) => m.compatibility(weaponView(w), { name, compat: a.compat }).ok), `${name} fits no weapon`);
    }
});

test('data: standard ammunition fits exactly its weapon, with its magazine size and no effects', () => {
    assert.ok(standard.length >= 50);
    for (const s of standard) {
        const d = s.data;
        assert.deepEqual(d.effects, []);
        const fitting = weapons.filter((w) => m.compatibility(weaponView(w), { name: s.name, capacity: d.capacity, compat: d.compat }).ok);
        assert.ok(fitting.length >= 1, s.name);
        assert.ok(fitting.every((w) => w.name === d.compat.names[0] && w.clip.max === d.capacity), s.name);
    }
    const lasgun = standard.find((s) => s.name === 'Standard Ammunition (Lasgun)');
    assert.equal(lasgun.data.capacity, 60);
    // a broad family does not pretend free exchange: the Laspistol magazine does not fit the Lasgun
    assert.equal(m.compatibility(weaponView(weapons.find((w) => w.name === 'Lasgun')), { name: 'x', capacity: 30, compat: { names: ['Laspistol'] } }).ok, false);
});

test('data: the effects that were hard-coded before are present (parity)', () => {
    const num = (name, target) => eff(name).find((e) => e.target === target && e.op === 'add')?.value;
    assert.equal(num('Amputator Shells', 'damage'), 2);
    assert.equal(num('Dumdum Bullets', 'damage'), 2);
    assert.equal(num('Expander Rounds', 'damage'), 1);
    assert.equal(num('Expander Rounds', 'penetration'), 1);
    assert.equal(num('Hot-Shot Charge Packs', 'damage'), 1);
    assert.equal(num('Hot-Shot Charge Packs', 'penetration'), 4);
    assert.equal(num('Man-Stopper Bullets', 'penetration'), 3);
    assert.equal(num('Explosive Arrows/Quarrels', 'attack'), -10);
    assert.ok(eff('Inferno Shells').some((e) => e.name === 'Flame'));
    assert.ok(eff('Bleeder Rounds').some((e) => e.op === 'manual'));
});
