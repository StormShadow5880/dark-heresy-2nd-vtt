/**
 * The whole way of a psychic attack through the real modules (ActionData -> request cards -> GM client -> attack card -> defence):
 * dice, the canvas and the damage application are stubbed, everything else is the project's code. Counts how often the Focus Power Test,
 * the damage application and the cards happen. Needs --experimental-test-module-mocks (npm test sets it).
 */
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';

const SYS = 'dark-heresy-2nd';
let focusTests;
let d100;
let applied;
let cards;
let handler;
let evasion;
let mods;

const setPath = (obj, path, value) => {
    const keys = path.split('.');
    let o = obj;
    for (const k of keys.slice(0, -1)) o = o[k] ??= {};
    o[keys.at(-1)] = value;
};

function makeActor(id, owners = []) {
    return {
        id, uuid: `Actor.${id}`, name: id,
        system: { wounds: { max: 12, value: 12 }, fate: { value: 1 }, armour: { head: { total: 0 } } },
        skills: { dodge: { current: 40 } },
        characteristics: { agility: { bonus: 3 } },
        psy: { rating: 3, currentRating: 3, sustained: 0 },
        testUserPermission: (u) => owners.includes(u.id),
        isOwner: false,
        items: [],
        getActiveTokens: () => [],
        rollCheck: async () => { d100.push(id); return evasion(); },
    };
}

beforeEach(async () => {
    installFoundryStubs();
    focusTests = 0; d100 = []; applied = []; cards = []; handler = null;
    evasion = () => ({ roll: { total: 90, toJSON: () => ({}) }, success: false, dos: 0, dof: 5, ruleDos: 0, ruleDof: 6 });
    const users = [{ id: 'gm1', isGM: true, active: true, name: 'GM' }, { id: 'gm2', isGM: true, active: true, name: 'GM2' }, { id: 'ua', isGM: false, active: true, name: 'A' }, { id: 'ub', isGM: false, active: true, name: 'B' }, { id: 'uc', isGM: false, active: true, name: 'C' }];
    users.get = (id) => users.find((u) => u.id === id);
    const messages = [];
    messages.get = (id) => messages.find((m) => m.id === id);
    const actors = { 'Actor.A': makeActor('A', ['ua']), 'Actor.B': makeActor('B', ['ub']), 'Actor.C': makeActor('C', ['uc']) };
    globalThis.actors = actors;
    globalThis.game = {
        user: users[0], users: Object.assign(users, { activeGM: users[0] }), messages,
        settings: { get: (s, k) => (k === 'auto-combat' ? true : k === 'rollMode' ? 'publicroll' : true) },
        dh: { log() {}, warn() {}, error() {} }, socket: { on: (_, fn) => { handler = fn; }, emit: () => {} },
        combat: null, combats: [], i18n: { lang: 'en' }, scenes: { get: () => null },
    };
    globalThis.Hooks = { on() {}, once() {}, off() {} };
    globalThis.CONST = { CHAT_MESSAGE_STYLES: { OTHER: 0 } };
    globalThis.canvas = { tokens: { placeables: [] }, scene: null };
    globalThis.CONFIG = {};
    globalThis.fromUuid = async (uuid) => actors[uuid];
    globalThis.fromUuidSync = (uuid) => actors[uuid];
    globalThis.Roll = class { constructor(f) { this.formula = f; } async evaluate() { d100.push(this.formula); this.total = 5; this.result = '5'; this.dice = []; return this; } async render() { return ''; } toJSON() { return {}; } static fromData() { return new this('x'); } };
    globalThis.ChatMessage = {
        getWhisperRecipients: () => [],
        create: async (data) => {
            const m = { id: `m${messages.length + 1}`, ...data, flags: structuredClone(data.flags ?? {}), getFlag: (s, k) => m.flags[s]?.[k], update: async (u) => { for (const [k, v] of Object.entries(u)) setPath(m, k, structuredClone(v)); } };
            messages.push(m); cards.push(m);
            return m;
        },
    };
    Object.assign(globalThis.foundry.utils, { setProperty: setPath, escapeHTML: (t) => String(t), mergeObject: (a, b) => ({ ...a, ...b }) });
    globalThis.foundry.applications.api = { DialogV2: class {}, ApplicationV2: class {}, HandlebarsApplicationMixin: (b) => b, DocumentSheetV2: class {} };
    globalThis.foundry.applications.sheets = {};
    globalThis.foundry.applications.handlebars = { renderTemplate: async () => '<div/>' };
    mods = mods ?? (await load());
});

async function load() {
    mock.module('../src/module/hooks-manager.mjs', { namedExports: { SYSTEM_ID: SYS } });
    mock.module('../src/module/rolls/assign-damage-data.mjs', {
        namedExports: {
            AssignDamageData: class {
                constructor(actor, hit) { this.actor = actor; this.hit = hit; this.damageTaken = 4; this.criticalDamageTaken = 0; this.fatigueTaken = 0; this.woundsBefore = 12; }
                async update() {}
                async finalize() {}
                async apply() { applied.push(this.actor.id); }
            },
        },
    });
    const action = await import('../src/module/rolls/action-data.mjs');
    const manager = await import('../src/module/actions/combat-resolution-manager.mjs');
    return { ...action, ...manager };
}

const power = (attackType) => ({ type: 'psychicPower', id: 'p1', name: attackType, system: { attackType, subtype: 'Attack, Concentration', range: '30', attackBonus: 0, special: {}, target: {} } });

/** The manifestation of a power through the project's own ActionData (the Focus Power Test is counted) */
async function manifest({ attackType, hits, target = 'B', point = null }) {
    const action = new mods.PsychicActionData();
    const rd = action.rollData;
    rd.sourceActor = globalThis.actors['Actor.A'];
    rd.targetActor = target ? globalThis.actors[`Actor.${target}`] : null;
    rd.targetPoint = point;
    rd.power = power(attackType);
    rd.hasDamage = true;
    rd.pr = 3;
    rd.maxRange = 30;
    rd.baseTarget = 60;
    action._calculateHit = async () => { focusTests += 1; rd.roll = { total: 25, render: async () => '' }; rd.success = true; rd.dos = 3; rd.ruleDos = 4; };
    action.calculateHits = async () => { action.damageData.hits.push(...hits.map((n) => ({ totalDamage: 10 + n, totalPenetration: 0, location: 'Body', damageType: 'Energy' }))); };
    action.useResources = async () => {};
    action.createEffectData = async () => {};
    action.checkForOpposed = async () => {};
    await action.performActionAndSendToChat();
    return action;
}

const request = (key) => cards.find((m) => m.flags[SYS]?.[key]);
const socket = (data) => handler(data);
const settle = () => new Promise((r) => setTimeout(r, 30));

test('Barrage: one Focus Power Test, hits distributed, one attack card, damage applied once per hit', async () => {
    mods.registerCombatSocket();
    await manifest({ attackType: 'Psychic Barrage', hits: [0, 1, 2] });
    assert.equal(focusTests, 1);
    const req = request('spread');
    assert.ok(req, 'the request card for the further hits');
    assert.equal(req.flags[SYS].spread.targetUuid, 'Actor.B', 'the first hit stays with the starting target');
    // the attacker's client sends the choice; the GM client creates the card
    socket({ type: 'resolveRequest', kind: 'spread', messageId: req.id, userId: 'ua', payload: { targetUuids: ['Actor.B', 'Actor.C'] } });
    await settle();
    const attackCards = cards.filter((m) => m.flags[SYS]?.attack);
    assert.equal(attackCards.length, 1);
    const targets = attackCards[0].flags[SYS].attack.targets;
    assert.deepEqual(targets.map((t) => [t.uuid, t.hits.length]), [['Actor.B', 2], ['Actor.C', 1]]);
    // the defence of every target: the evasion tests are not Focus Power Tests
    socket({ type: 'defence', messageId: attackCards[0].id, targetUuid: 'Actor.B', choice: 'dodge', userId: 'ub' });
    socket({ type: 'defence', messageId: attackCards[0].id, targetUuid: 'Actor.C', choice: 'dodge', userId: 'uc' });
    await settle();
    assert.equal(focusTests, 1, 'still one Focus Power Test for the whole attack');
    assert.deepEqual(d100.filter((x) => x === 'B' || x === 'C').sort(), ['B', 'C'], 'one evasion test per target');
    assert.deepEqual(applied.sort(), ['B', 'B', 'C'], 'every hit is applied once');
});

test('repeated clicks, repeated messages and a second client create the card once', async () => {
    mods.registerCombatSocket();
    await manifest({ attackType: 'Psychic Storm', hits: [0, 1] });
    const req = request('spread');
    const data = { type: 'resolveRequest', kind: 'spread', messageId: req.id, userId: 'ua', payload: { targetUuids: ['Actor.C'] } };
    socket(data); socket(data); socket({ ...data, userId: 'gm1' });
    await settle();
    assert.equal(cards.filter((m) => m.flags[SYS]?.attack).length, 1);
    // another client (not the active GM) does nothing
    globalThis.game.user = globalThis.game.users[1];
    socket({ ...data });
    await settle();
    assert.equal(cards.filter((m) => m.flags[SYS]?.attack).length, 1);
    assert.equal(focusTests, 1);
});

test('only the attacker or a GM may answer a request', async () => {
    mods.registerCombatSocket();
    await manifest({ attackType: 'Psychic Barrage', hits: [0, 1] });
    const req = request('spread');
    socket({ type: 'resolveRequest', kind: 'spread', messageId: req.id, userId: 'ub', payload: { targetUuids: ['Actor.C'] } });
    await settle();
    assert.equal(cards.filter((m) => m.flags[SYS]?.attack).length, 0);
    assert.equal(req.flags[SYS].spread.claimed, undefined, 'a refused answer does not claim the request');
});

test('a wrong number of targets is refused and the request stays open', async () => {
    mods.registerCombatSocket();
    await manifest({ attackType: 'Psychic Barrage', hits: [0, 1, 2] });
    const req = request('spread');
    socket({ type: 'resolveRequest', kind: 'spread', messageId: req.id, userId: 'ua', payload: { targetUuids: ['Actor.C'] } });
    await settle();
    assert.equal(cards.filter((m) => m.flags[SYS]?.attack).length, 0);
    assert.equal(req.flags[SYS].spread.claimed ?? null, null, 'open again');
    socket({ type: 'resolveRequest', kind: 'spread', messageId: req.id, userId: 'ua', payload: { targetUuids: ['Actor.C', 'Actor.C'] } });
    await settle();
    assert.equal(cards.filter((m) => m.flags[SYS]?.attack).length, 1);
});

test('reload while the targets are open: the request card carries everything the GM client needs', async () => {
    mods.registerCombatSocket();
    await manifest({ attackType: 'Psychic Barrage', hits: [0, 1] });
    const stored = structuredClone(request('spread').flags[SYS].spread);
    assert.equal(stored.hits.length, 2);
    assert.equal(stored.attackerUuid, 'Actor.A');
    assert.equal(stored.maxRange, 30);
    // a fresh client/GM only has the stored flags: answering works from them
    const req = request('spread');
    socket({ type: 'resolveRequest', kind: 'spread', messageId: req.id, userId: 'gm1', payload: { targetUuids: ['Actor.C'] } });
    await settle();
    assert.equal(cards.filter((m) => m.flags[SYS]?.attack).length, 1);
});

test('Blast on a point of the map (no target actor): template data, area targets, defence, damage once', async () => {
    mods.registerCombatSocket();
    await manifest({ attackType: 'Psychic Blast', hits: [0], target: null, point: { x: 500, y: 700 } });
    assert.equal(focusTests, 1);
    const req = request('blast');
    assert.ok(req, 'the area request is made without any actor');
    assert.deepEqual(req.flags[SYS].blast.centrePoint, { x: 500, y: 700 });
    assert.equal(req.flags[SYS].blast.centreUuid, null);
    // the attacker has checked the area: B and C are inside, C could be blocked
    socket({ type: 'resolveRequest', kind: 'blast', messageId: req.id, userId: 'ua', payload: { radius: 4, template: { sceneId: 's', id: 't' }, hit: ['Actor.B', 'Actor.C'], blocked: [], distances: { 'Actor.B': 1, 'Actor.C': 3 } } });
    socket({ type: 'resolveRequest', kind: 'blast', messageId: req.id, userId: 'ua', payload: { radius: 4, hit: ['Actor.B'], blocked: [], distances: {} } });
    await settle();
    const attackCards = cards.filter((m) => m.flags[SYS]?.attack);
    assert.equal(attackCards.length, 1, 'once, although it was sent twice');
    assert.deepEqual(attackCards[0].flags[SYS].attack.targets.map((t) => t.uuid), ['Actor.B', 'Actor.C']);
    assert.equal(attackCards[0].flags[SYS].attack.template.id, 't');
    for (const t of attackCards[0].flags[SYS].attack.targets) socket({ type: 'defence', messageId: attackCards[0].id, targetUuid: t.uuid, choice: 'none', userId: 'gm1' });
    await settle();
    assert.deepEqual(applied.sort(), ['B', 'C'], 'Take the Hit: damage once per target');
    socket({ type: 'defence', messageId: attackCards[0].id, targetUuid: 'Actor.B', choice: 'none', userId: 'gm1' });
    await settle();
    assert.deepEqual(applied.sort(), ['B', 'C'], 'a repeated answer applies nothing again');
    assert.equal(focusTests, 1);
});

test('Bolt: a single target with Dodge; the Focus Power Test is rolled once', async () => {
    mods.registerCombatSocket();
    await manifest({ attackType: 'Psychic Bolt', hits: [0] });
    const card = cards.find((m) => m.flags[SYS]?.attack);
    assert.ok(card, 'the attack card of the single target');
    assert.equal(card.flags[SYS].attack.targets[0].choices.some((c) => c.id === 'dodge'), true);
    socket({ type: 'defence', messageId: card.id, targetUuid: 'Actor.B', choice: 'dodge', userId: 'ub' });
    socket({ type: 'defence', messageId: card.id, targetUuid: 'Actor.B', choice: 'dodge', userId: 'ub' });
    await settle();
    assert.equal(focusTests, 1);
    assert.equal(d100.filter((x) => x === 'B').length, 1, 'the second answer finds the row done');
    assert.deepEqual(applied, ['B']);
});
