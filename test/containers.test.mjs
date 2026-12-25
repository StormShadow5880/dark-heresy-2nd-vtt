import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/module/rules/containers.mjs';

const w = (i) => (Number(i.system.weight) || 0) * (Number(i.system.quantity) || 1);
let n = 0;
const it = (name, weight, o = {}) => ({ id: o.id ?? `i${++n}`, name, type: o.type ?? 'gear', system: { weight, quantity: o.qty ?? 1, equipped: !!o.equipped, backpack: { stowedIn: o.in ?? '' }, container: o.container } });
const pack = (o = {}) => it('Backpack', 2, { id: 'P', type: 'backpack', equipped: true, container: { kind: 'backpack' }, ...o });
const vest = (o = {}) => it('Combat Vest', 2, { id: 'V', type: 'backpack', equipped: true, container: { kind: 'combatVest' }, ...o });

test('kinds: backpack 30 kg exempt, Full Action; vest 15 kg counted, Free Action; fields override, missing fields fall back', () => {
    assert.deepEqual(C.spec(pack()), { kind: 'backpack', capacity: 30, exempt: true, retrieval: 'full' });
    assert.deepEqual(C.spec(vest()), { kind: 'combatVest', capacity: 15, exempt: false, retrieval: 'free' });
    assert.equal(C.spec(pack({ container: { kind: 'backpack', capacity: 40 } })).capacity, 40);
    assert.equal(C.spec(it('Sack', 1, { type: 'backpack' })), null, 'a backpack item without container data is not a container');
    assert.equal(C.spec(it('Rope', 1)), null);
    assert.equal(C.retrievalCost(pack()).cost, 2);
    assert.equal(C.retrievalCost(vest()).kind, 'free');
});

test('backpack: contents up to 30 kg are exempt, the own weight counts once', () => {
    const items = [it('Rifle', 5, { equipped: true }), pack(), it('Rations', 10, { in: 'P' }), it('Tools', 8, { in: 'P' })];
    const l = C.load(items, w);
    assert.equal(l.total, 5 + 2 + 18);
    assert.equal(l.normal, 5 + 2, 'rifle + the backpack itself');
    assert.equal(l.contentsWeight, 18);
    assert.equal(l.free, 12);
    assert.equal(l.over, false);
});

test('backpack: overhang of old data counts as normal load and nothing is dropped', () => {
    const items = [pack(), it('Crate', 25, { in: 'P' }), it('Ore', 10, { in: 'P' })];
    const l = C.load(items, w);
    assert.equal(l.exempted, 30);
    assert.equal(l.overhang, 5);
    assert.equal(l.normal, 2 + 5);
    assert.equal(l.over, true);
    assert.equal(l.contents.length, 2);
});

test('combat vest: the contents count fully', () => {
    const items = [vest(), it('Clips', 6, { in: 'V' }), it('Medikit', 3, { in: 'V' })];
    const l = C.load(items, w);
    assert.equal(l.exempted, 0);
    assert.equal(l.normal, 2 + 9);
    assert.equal(l.capacity, 15);
});

test('only an equipped container is active; stowed items of an inactive one count as normal load', () => {
    const items = [pack({ equipped: false }), it('Rations', 10, { in: 'P' })];
    const l = C.load(items, w);
    assert.equal(l.container, null);
    assert.equal(l.normal, 12);
    assert.equal(l.orphans.length, 1);
});

test('two equipped containers: the first is active, the second is reported and nothing changes; equipping one puts the other away', () => {
    const items = [pack(), vest()];
    const l = C.load(items, w);
    assert.equal(l.container.id, 'P');
    assert.deepEqual(l.conflict.map((c) => c.id), ['V']);
    assert.deepEqual(C.unequipOnEquip(items, items[1]), ['P']);
});

test('stacks: weight by quantity, partial stowing, overfilling is refused when stowing', () => {
    const items = [pack(), it('Grenades', 1, { qty: 10 }), it('Heavy ore', 20, { qty: 1 }), it('Crate', 25, { in: 'P' })];
    assert.equal(C.canStow(items, items[1], items[0], 10, w).ok, false, '10 kg do not fit into 5 kg');
    const part = C.canStow(items, items[1], items[0], 5, w);
    assert.deepEqual([part.ok, part.weight, part.free], [true, 5, 5]);
    assert.equal(C.canStow(items, items[2], items[0], 1, w).reason, 'full');
    assert.deepEqual(C.splitPlan(items[1], 4), { whole: false, move: 4, keep: 6 });
    assert.deepEqual(C.splitPlan(items[1], 10), { whole: true, move: 10, keep: 0 });
    assert.deepEqual(C.splitPlan(items[1], 99), { whole: true, move: 10, keep: 0 });
});

test('canStow: no container, container not active, containers cannot be stowed', () => {
    const items = [pack({ equipped: false }), vest()];
    assert.equal(C.canStow(items, it('Rope', 1), null, 1, w).reason, 'noContainer');
    assert.equal(C.canStow(items, it('Rope', 1), items[0], 1, w).reason, 'notActive');
    assert.equal(C.canStow(items, items[0], items[1], 1, w).reason, 'notStowable');
});

test('stowed items: recognised only when the own container exists (a backpack does not store any more)', () => {
    const items = [pack(), { id: 'S', type: 'storageLocation', name: 'Case', system: {} }, it('Rations', 1, { in: 'S' }), it('Lost', 1, { in: 'GONE' }), it('Old', 1, { in: 'P' })];
    assert.equal(C.isStowed(items[2], items), true);
    assert.equal(C.isStowed(items[3], items), false);
    assert.equal(C.isStowed(items[4], items), false);
});

test('legacy migration: flags to a container, contents stowed, nothing deleted, idempotent', () => {
    const legacy = { hasBackpack: true, isCombatVest: false, name: 'Backpack', weight: { max: 40 } };
    const items = [{ id: 'a', type: 'gear', system: { backpack: { inBackpack: true } } }, { id: 'b', type: 'weapon', system: { backpack: { inBackpack: false } } }, { id: 'c', type: 'gear', system: { backpack: { inBackpack: true } } }];
    assert.deepEqual(C.legacyPlan(legacy, items), { kind: 'backpack', name: 'Backpack', capacity: 40, stow: ['a', 'c'], upgrade: null, existing: null, replace: [] });
    assert.equal(C.legacyPlan(legacy, items, { migrated: true }), null);
    // a container exists already (from the compendium): the old items go into it, no second one is made
    const existing = C.legacyPlan(legacy, [...items, pack()]);
    assert.deepEqual([existing.existing, existing.stow], ['P', ['a', 'c']]);
    // an old backpack item without container data becomes the container
    const bare = { id: 'old', type: 'backpack', name: 'Backpack/Slings', system: { weight: 0, backpack: {} } };
    assert.equal(C.legacyPlan(legacy, [...items, bare]).upgrade, 'old');
    // the old Combat Vest tool of the compendium is swapped, not counted twice
    const tool = { id: 'cv', type: 'tool', name: 'Combat Vest', system: { weight: 2, backpack: {} } };
    assert.deepEqual(C.legacyPlan({ ...legacy, isCombatVest: true }, [...items, tool]).replace, ['cv']);
    assert.deepEqual(C.legacyPlan(legacy, [...items, tool]).replace, [], 'only a vest replaces the vest tool');
    assert.equal(C.legacyPlan({ hasBackpack: false }, items), null);
    assert.deepEqual(C.legacyPlan({ ...legacy, isCombatVest: true }, items), { kind: 'combatVest', name: 'Backpack', capacity: 15, stow: ['a', 'c'], upgrade: null, existing: null, replace: [] });
});

test('storage locations are not part of the load', () => {
    const items = [pack(), { id: 'S', type: 'storageLocation', name: 'Stash', system: { weight: 99 } }, it('Rope', 1)];
    assert.equal(C.load(items, w).total, 3);
});

test('compendium data: Backpack and Combat Vest arrive with the container fields the rules read', async () => {
    const { readFileSync } = await import('node:fs');
    const yaml = (await import('js-yaml')).default;
    const docsOf = (f) => yaml.loadAll(readFileSync(new URL(`../src/packs/${f}`, import.meta.url), 'utf8')).filter(Boolean);
    const vestDocs = docsOf('tools/tools.yml');
    const vest = vestDocs.find((d) => d.name === 'Combat Vest');
    const vestSystem = vest.system ?? vest.data;
    assert.equal(vest.type, 'backpack');
    const asItem = (name, type, system) => ({ id: name, name, type, system: { weight: system.weight, container: system.container, equipped: true, quantity: 1, backpack: { stowedIn: '' } } });
    assert.deepEqual(C.spec(asItem('Combat Vest', vest.type, vestSystem)), { kind: 'combatVest', capacity: 15, exempt: false, retrieval: 'free' });
    const pk = docsOf('gear/im.yml').find((d) => d.name === 'Backpack/Slings');
    assert.equal(pk.type, 'backpack');
    assert.deepEqual(C.spec(asItem('Backpack', pk.type, pk.system ?? pk.data)), { kind: 'backpack', capacity: 30, exempt: true, retrieval: 'full' });
    assert.equal((pk.system ?? pk.data).weight, 2);
});
