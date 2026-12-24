import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import * as H from '../src/module/rules/heavy.mjs';

const w = (heavy, extra = {}) => ({ type: 'weapon', name: 'W', system: { heavy, class: 'Basic', ...extra }, isRanged: true });
const a = (heavy, extra = {}, unpowered) => ({ type: 'armour', name: 'A', system: { heavy, heavyUnpowered: unpowered, equipped: true, ...extra } });

test('no requirement when the field is missing, 0 or not a number', () => {
    for (const v of [undefined, null, 0, '0', 'x', -1]) assert.equal(H.requirement(w(v)), 0);
    assert.deepEqual(H.status(w(undefined), 1), { x: 0, sb: 1, met: true, penalty: 0, state: 'none' });
});

test('limits X-1 / X / X+1', () => {
    assert.equal(H.status(w(4), 3).penalty, -20);
    assert.equal(H.status(w(4), 4).penalty, 0);
    assert.equal(H.status(w(4), 5).penalty, 0);
    assert.equal(H.status(w(4), 3).state, 'below');
    assert.equal(H.status(w(4), 4).state, 'met');
});

test('unknown buyer: only the requirement, never a penalty', () => {
    const s = H.status(w(4), null);
    assert.deepEqual([s.state, s.penalty, s.x], ['unknown', 0, 4]);
    assert.equal(H.status(w(4), undefined).state, 'unknown');
});

test('weapons: melee and ranged -20, a ranged weapon ignores it when braced / Suspensors / Bulging Biceps, melee never', () => {
    assert.equal(H.weaponModifier(w(4), 3), -20);
    assert.equal(H.weaponModifier(w(4), 3, { braced: true }), 0);
    assert.equal(H.weaponModifier(w(4), 3, { suspensors: true }), 0);
    assert.equal(H.weaponModifier(w(4), 3, { bulgingBiceps: true }), 0);
    const melee = { type: 'weapon', isRanged: false, system: { heavy: 3, class: 'Melee' } };
    assert.equal(H.weaponModifier(melee, 2, { braced: true, bulgingBiceps: true }), -20);
    assert.equal(H.weaponModifier(melee, 3), 0);
});

test('armour: worn only, -20 once for several pieces, only Agility based tests', () => {
    const pieces = [a(4), a(3, { name: 'B' }), a(5, { equipped: false })];
    assert.equal(H.armourStatus(pieces, 3).penalty, -20, 'the 4 piece is below, once');
    assert.equal(H.armourStatus(pieces, 3).below.length, 1);
    assert.equal(H.armourStatus(pieces, 4).penalty, 0);
    assert.equal(H.armourModifier(pieces, 3, 'agility'), -20);
    assert.equal(H.armourModifier(pieces, 3, 'weaponSkill'), 0);
    assert.equal(H.armourStatus([a(4), a(4)], 1).penalty, -20, 'two pieces: not -40');
});

test('power armour: heavyUnpowered replaces the base only when the supply is explicitly off', () => {
    const p = (powered) => a(0, { powered }, 5);
    assert.equal(H.requirement(p(true)), 0);
    assert.equal(H.requirement(p(null)), 0, 'unknown state: the base value');
    assert.equal(H.requirement(p(undefined)), 0);
    assert.equal(H.requirement(p(false)), 5);
    assert.equal(H.armourStatus([p(false)], 4).penalty, -20);
    assert.equal(H.armourStatus([p(true)], 1).penalty, 0);
    assert.equal(H.requirement({ type: 'weapon', system: { heavy: 3, heavyUnpowered: 9 } }), 3, 'only armour has an unpowered value');
});

test('the same item changes with the Strength Bonus: Iron Arm ends, the penalty returns (no stored change)', () => {
    const rifle = w(4);
    assert.equal(H.weaponModifier(rifle, 4 + 0), 0);
    assert.equal(H.weaponModifier(rifle, 3), -20);
});

test('describe', () => {
    assert.equal(H.describe(w(4), null), 'Heavy (4): needs Strength Bonus 4');
    assert.equal(H.describe(w(4), 3), 'Heavy (4): SB 3/4, -20');
    assert.equal(H.describe(w(4), 4), 'Heavy (4): SB 4/4');
    assert.equal(H.describe(w(0), 4), '');
});

test('data contract: the prepared compendium values match the order table (weapons, armour, MRG)', () => {
    const read = (p) => readFileSync(new URL(`../src/packs/${p}`, import.meta.url), 'utf8').split(/^---\s*$/m).map((d) => d.trim()).filter(Boolean);
    // the yaml packs hold one document for the data and one for the name; walk the pairs
    const docs = (p) => { const out = []; const parts = yaml.loadAll(read(p).join('\n---\n')); for (let i = 0; i < parts.length; i++) out.push(parts[i]); return out; };
    const items = [];
    for (const f of ['weapons/weapons.yml', 'weapons/mrg.yml', 'armour/armour.yml', 'armour/mrg.yml']) {
        const parts = docs(f);
        // format: documents alternate data / name when written in this split form, otherwise the document is complete
        for (let i = 0; i < parts.length; i++) {
            const d = parts[i];
            if (d?.name && (d.system || d.data)) items.push({ name: d.name, ...(d.system ?? d.data) });
            else if (d?.data && parts[i + 1]?.name) items.push({ name: parts[i + 1].name, ...d.data });
        }
    }
    const by = new Map(items.map((i) => [i.name, i]));
    const expect = { 'Heavy Bolter': 4, 'Thunder Hammer': 5, 'Autocannon': 5, 'Chainaxe': 3, 'Feudal World Plate': 3 };
    for (const [name, x] of Object.entries(expect)) assert.equal(by.get(name)?.heavy, x, name);
    assert.equal(by.get('Heavy Power Armour')?.heavyUnpowered, 5);
    assert.equal(by.get('Void Armour')?.heavy, 4);
    const count = items.filter((i) => i.heavy > 0 || i.heavyUnpowered > 0).length;
    assert.equal(count, 52, 'items with a Heavy value in the prepared data');
});
