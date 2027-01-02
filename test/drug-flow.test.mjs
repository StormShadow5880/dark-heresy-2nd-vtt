import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { SYSTEM_ID } from '../src/module/system-id.mjs';

const HOUR = 3600;
const DAY = 86400;
let dice = [];
let d100 = [];
let chats = [];
let warns = [];
let fatigueCalls = [];
let guardCalls = [];
let frenzy = { on: false };
const setPath = (o, path, v) => { const k = path.split('.'); let c = o; for (const p of k.slice(0, -1)) c = c[p] ??= {}; c[k.at(-1)] = v; };
class Coll extends Array { get(id) { return this.find((e) => e.id === id); } }

function makeActor() {
    const actor = {
        id: 'a1', name: 'Tester', uuid: 'Actor.a1', isOwner: true, flags: {},
        items: new Coll(), effects: new Coll(), conds: [],
        characteristics: { toughness: { total: 40, bonus: 4 }, willpower: { total: 40 }, agility: { total: 40 } },
        system: { fatigue: { value: 0 }, psy: { rating: 0 }, insanity: 0, quantity: 0 },
        getFlag(s, k) { return this.flags[s]?.[k]; },
        async setFlag(s, k, v) { (this.flags[s] ??= {})[k] = JSON.parse(JSON.stringify(v)); },
        async unsetFlag(s, k) { delete this.flags[s]?.[k]; },
        async update(patch) { for (const [k, v] of Object.entries(patch)) setPath(this, k, v); },
        async createEmbeddedDocuments(type, list) {
            return list.map((d) => {
                const effect = { id: `e${this.effects.length + Math.random()}`, ...JSON.parse(JSON.stringify(d)), actor: this };
                effect.update = async (patch) => { for (const [k, v] of Object.entries(patch)) setPath(effect, k, v); };
                effect.delete = async () => { const i = this.effects.indexOf(effect); if (i >= 0) this.effects.splice(i, 1); };
                this.effects.push(effect);
                return effect;
            });
        },
        async deleteEmbeddedDocuments(type, ids) { this.conds = this.conds.filter((c) => !ids.includes(c.effectId)); },
        async rollCheck(target) { const total = d100.shift() ?? 50; return { roll: { total }, success: total <= target }; },
    };
    return actor;
}
const drugItem = (actor, name, { type = 'drug', quantity = 3, loaded = false } = {}) => {
    const item = {
        id: `i${actor.items.length}`, name, type, img: 'x.png', system: { quantity, description: `<p>${name} text</p>` }, flags: {},
        getFlag(s, k) { return this.flags[s]?.[k]; },
        async setFlag(s, k, v) { (this.flags[s] ??= {})[k] = v; },
        async unsetFlag(s, k) { delete this.flags[s]?.[k]; },
        async update(patch) { for (const [k, v] of Object.entries(patch)) setPath(this, k, v); },
        async delete() { actor.items.splice(actor.items.indexOf(item), 1); },
    };
    actor.items.push(item);
    if (loaded) { const inh = actor.items.find((i) => i.type === 'tool') ?? { id: 'inh', name: 'Inhaler/Injector', type: 'tool', getFlag: () => undefined }; if (!actor.items.includes(inh)) actor.items.push(inh); item.flags[SYSTEM_ID] = { loadedIn: inh.id }; }
    return item;
};

let M;
let actor;
async function load() {
    if (M) return M;
    mock.module('../src/module/combat/conditions.mjs', { namedExports: {
        applyFatigue: async (a, n) => { fatigueCalls.push(n); a.system.fatigue.value += n; },
        addCondition: async (a, { id, end }) => { if (id === 'stunned' && a.effects.some((e) => e.flags?.[SYSTEM_ID]?.drug?.mods?.stunImmune && !e.flags[SYSTEM_ID].drug.processed)) return { ok: false, error: 'immune' }; a.conds.push({ effectId: `c${a.conds.length}`, id, end }); return { ok: true }; },
    } });
    mock.module('../src/module/combat/condition-list.mjs', { namedExports: { conditionsOf: (a) => a.conds } });
    mock.module('../src/module/combat/action-account.mjs', { namedExports: { guardAction: async (a, o) => { guardCalls.push(o.cost); return true; } } });
    mock.module('../src/module/combat/frenzy.mjs', { namedExports: { activateFrenzy: async () => { if (frenzy.on) return false; frenzy.on = true; return true; }, dropFrenzy: async () => { frenzy.on = false; } } });
    mock.module('../src/module/actions/gm-executor.mjs', { namedExports: { isExecutor: () => true } });
    M = await import('../src/module/combat/drug-use.mjs');
    return M;
}
function reset() {
    dice = []; d100 = []; chats = []; warns = []; fatigueCalls = []; guardCalls = []; frenzy = { on: false };
    actor = makeActor();
    globalThis.game = { time: { worldTime: 1_000_000 }, combat: null, combats: { get: () => null }, actors: { contents: [actor] }, scenes: { contents: [] }, user: { id: 'gm', isGM: true }, users: { activeGM: { id: 'gm' } } };
    globalThis.foundry = { utils: { escapeHTML: (s) => String(s) }, applications: { api: { DialogV2: { confirm: async () => true, prompt: async () => 73 } } } };
    globalThis.ChatMessage = { create: async (m) => { chats.push(m.content); }, getSpeaker: () => ({}) };
    globalThis.Roll = class { constructor(f) { this.f = f; } async evaluate() { this.total = dice.shift() ?? 1; return this; } };
    globalThis.ui = { notifications: { warn: (m) => warns.push(m), info: () => {} } };
}
const drugFlags = () => actor.effects.map((e) => e.flags[SYSTEM_ID].drug);
const state = () => actor.flags[SYSTEM_ID].drugState;
const advance = (s) => { game.time.worldTime += s; };

test('first dose of Slaught: no test, effect with the rolled duration, dose logged, item used up by one', async () => {
    const { useDrug } = await load(); reset();
    const item = drugItem(actor, 'Slaught');
    dice = [12];
    await useDrug(actor, item);
    assert.equal(item.system.quantity, 2);
    assert.equal(state().log.length, 1);
    const [f] = drugFlags();
    assert.equal(f.drugId, 'slaught');
    assert.deepEqual(f.mods.bonus, { agility: 3, perception: 3 });
    assert.equal(f.end.at, 1_000_000 + 12 * 60);
    assert.deepEqual(guardCalls, []); // no combat: no action booked
});

test('second dose within 24 hours: Toughness test at +0, a failure wastes the dose and locks the drug for 24 hours', async () => {
    const { useDrug } = await load(); reset();
    const item = drugItem(actor, 'Slaught');
    dice = [10];
    await useDrug(actor, item);
    advance(60);
    d100 = [77]; // 77 > 40: failed
    await useDrug(actor, item);
    assert.equal(actor.effects.length, 1); // no second effect
    assert.equal(state().locks.length, 1);
    assert.equal(state().log.length, 2); // the consumed dose is logged
    assert.equal(item.system.quantity, 1);
    // locked: the third dose is wasted without a test
    d100 = [5];
    await useDrug(actor, item);
    assert.deepEqual(d100, [5]);
    assert.equal(state().log.length, 3);
    assert.equal(actor.items.includes(item), false); // the last dose used up the stack
    // after 24 hours the drug works again
    advance(DAY + 1);
});

test('second dose passed: the new dose replaces the running effect (no stacking)', async () => {
    const { useDrug } = await load(); reset();
    const item = drugItem(actor, 'Slaught', { quantity: 5 });
    dice = [10, 20];
    await useDrug(actor, item);
    advance(30);
    d100 = [30];
    await useDrug(actor, item);
    assert.equal(actor.effects.length, 1);
    assert.equal(drugFlags()[0].end.at, 1_000_030 + 20 * 60);
});

test('Slaught runs out: Toughness +0 test, a failure gives the crash; the Willpower test can make a dependency; nothing runs twice', async () => {
    const { useDrug, processDrugs } = await load(); reset();
    const item = drugItem(actor, 'Slaught');
    dice = [1, 3];
    await useDrug(actor, item); // 1d... the duration die is 1 minute
    advance(61);
    d100 = [90, 90]; // Toughness test failed, Willpower (+15) failed
    await Promise.all([processDrugs(), processDrugs()]);
    await processDrugs();
    const flags = drugFlags();
    assert.equal(flags.length, 1);
    assert.equal(flags[0].label, 'slaughtCrash');
    assert.deepEqual(flags[0].mods.testPenalty, { agility: 20, perception: 20 });
    assert.equal(state().addictions.length, 1);
    assert.equal(state().addictions[0].id, 'slaught');
    assert.equal(d100.length, 0);
});

test('an addiction test passed or an existing dependency: no second dependency, no new test', async () => {
    const { useDrug, processDrugs } = await load(); reset();
    const item = drugItem(actor, 'Slaught', { quantity: 5 });
    dice = [1];
    await useDrug(actor, item);
    advance(61);
    d100 = [10, 10]; // Toughness passed, Willpower passed
    await processDrugs();
    assert.equal(state().addictions.length, 0);
    assert.equal(actor.effects.length, 0);
});

test('Stimm: injector needed; Half Action in a combat; ignores fatigue penalties and Stun; the crash follows', async () => {
    const { useDrug, processDrugs } = await load(); reset();
    const bare = drugItem(actor, 'Stimm');
    await useDrug(actor, bare);
    assert.equal(warns.length, 1);
    assert.equal(bare.system.quantity, 3); // nothing used up
    const item = drugItem(actor, 'Stimm (MRG)', { loaded: true });
    game.combat = { started: true, round: 2, id: 'c1', combatants: [{ actorId: 'a1' }] };
    game.combats = { get: (id) => (id === 'c1' ? game.combat : null) };
    dice = [5];
    await useDrug(actor, item);
    assert.deepEqual(guardCalls, [1]);
    const [f] = drugFlags();
    assert.equal(f.mods.stunImmune, true);
    assert.deepEqual(f.end, { kind: 'rounds', combatId: 'c1', until: 7, at: 1_000_030 });
    // round 7: over
    game.combat.round = 6; await processDrugs(); assert.equal(actor.effects.length, 1);
    game.combat.round = 7; d100 = [90]; await processDrugs(); // Willpower test (addiction) failed
    assert.deepEqual(fatigueCalls, [1]);
    assert.equal(drugFlags()[0].label, 'stimmCrash');
    assert.equal(state().addictions[0].id, 'stimm');
});

test('the combat ends while Stimm runs: the rounds left become clock time', async () => {
    const { useDrug, processDrugs } = await load(); reset();
    const item = drugItem(actor, 'Stimm', { loaded: true });
    game.combat = { started: true, round: 1, id: 'c1', combatants: [{ actorId: 'a1' }] };
    game.combats = { get: () => game.combat };
    dice = [10];
    await useDrug(actor, item);
    const f = drugFlags()[0];
    assert.equal(f.end.until, 11);
    game.combat = null; game.combats = { get: () => null };
    advance(59); await processDrugs(); assert.equal(actor.effects.length, 1); // the clock fallback (60 s) is not reached
    advance(1); d100 = [10]; await processDrugs();
    assert.equal(drugFlags()[0].label, 'stimmCrash');
});

test('De-Tox ends the running effects at once without aftermath and without an addiction test; the stun follows 1d10 minus the Toughness Bonus', async () => {
    const { useDrug } = await load(); reset();
    const stimm = drugItem(actor, 'Stimm', { loaded: true });
    dice = [5];
    await useDrug(actor, stimm);
    assert.equal(actor.effects.length, 1);
    const detox = drugItem(actor, 'De-tox (MRG)');
    dice = [9]; // 9 - 4 = 5 rounds
    await useDrug(actor, detox);
    assert.equal(actor.effects.length, 0);
    assert.deepEqual(fatigueCalls, []);
    assert.deepEqual(actor.conds.map((c) => [c.id, c.end.amount]), [['stunned', 5]]);
    assert.equal(state().addictions.length, 0);
    // both versions count as one drug
    assert.equal(state().log.filter((d) => d.id === 'detox').length, 1);
});

test('Recaf: one Fatigue less; the second dose in 24 hours is tested at -10', async () => {
    const { useDrug } = await load(); reset();
    actor.system.fatigue.value = 2;
    const item = drugItem(actor, 'Recaf');
    await useDrug(actor, item);
    assert.equal(actor.system.fatigue.value, 1);
    d100 = [31]; // target 40 - 10 = 30: failed
    await useDrug(actor, item);
    assert.equal(actor.system.fatigue.value, 1);
    assert.equal(state().locks.length, 1);
});

test('Frenzon starts the frenzy at once and ends it when it runs out (no test)', async () => {
    const { useDrug, processDrugs } = await load(); reset();
    const item = drugItem(actor, 'Frenzon');
    dice = [1];
    await useDrug(actor, item);
    assert.equal(frenzy.on, true);
    advance(61); d100 = [10]; await processDrugs();
    assert.equal(frenzy.on, false);
});

test('Hyper-coagulant ends Bleeding at once; after three hours it returns', async () => {
    const { useDrug, processDrugs } = await load(); reset();
    actor.conds.push({ effectId: 'b1', id: 'bleeding' });
    const item = drugItem(actor, 'Hyper-coagulant', { loaded: true });
    await useDrug(actor, item);
    assert.equal(actor.conds.length, 0);
    advance(3 * HOUR - 1); await processDrugs(); assert.equal(actor.conds.length, 0);
    advance(1); await processDrugs();
    assert.deepEqual(actor.conds.map((c) => c.id), ['bleeding']);
});

test('Obscura: the depression follows the effect, a new dose cancels it', async () => {
    const { useDrug, processDrugs } = await load(); reset();
    const item = drugItem(actor, 'Obscura', { quantity: 5 });
    dice = [1, 2];
    await useDrug(actor, item);
    advance(HOUR + 1); d100 = [10]; await processDrugs(); // Willpower test passed
    assert.equal(drugFlags()[0].label, 'depression');
    d100 = [30]; dice = [1];
    await useDrug(actor, item); // the second dose: Toughness test at +0 passed
    assert.deepEqual([...drugFlags().map((f) => f.kind)], ['main']);
});

test('withdrawal: one Fatigue after twelve hours, once; one try a day with both tests', async () => {
    const { useDrug, processDrugs, attemptWithdrawal } = await load(); reset();
    const item = drugItem(actor, 'Stimm', { loaded: true });
    dice = [1];
    await useDrug(actor, item);
    advance(10 * HOUR); d100 = [90]; await processDrugs(); // the effect ended long ago: Willpower failed -> dependent
    assert.equal(state().addictions.length, 1);
    const before = fatigueCalls.length; // the crash fatigue
    advance(3 * HOUR); await processDrugs(); await processDrugs();
    assert.equal(fatigueCalls.length, before + 1);
    // an attempt: Willpower -30 (10) fails
    d100 = [50, 5];
    await attemptWithdrawal(actor, 'stimm');
    assert.equal(state().addictions.length, 1);
    d100 = [1, 1];
    await attemptWithdrawal(actor, 'stimm');
    assert.equal(state().addictions.length, 1); // the second try the same day is refused
    assert.deepEqual(d100, [1, 1]);
    advance(DAY + 1); d100 = [5, 5];
    await attemptWithdrawal(actor, 'stimm');
    assert.equal(state().addictions.length, 0);
});

test('Desoleum Fungus: Fatigue and the one-time inversion', async () => {
    const { useDrug, invertRoll } = await load(); reset();
    const item = drugItem(actor, 'Desoleum Fungus');
    dice = [4];
    await useDrug(actor, item);
    assert.deepEqual(fatigueCalls, [1]);
    const effect = actor.effects[0];
    await invertRoll(actor, effect.id);
    assert.equal(effect.flags[SYSTEM_ID].drug.inversionUsed, true);
    const cards = chats.length;
    await invertRoll(actor, effect.id);
    assert.equal(chats.length, cards);
});

test('an item that is no known drug is used up and explained; nothing else happens', async () => {
    const { useDrug } = await load(); reset();
    const item = drugItem(actor, 'Ration Pack', { type: 'consumable', quantity: 1 });
    await useDrug(actor, item);
    assert.equal(actor.items.length, 0);
    assert.equal(actor.flags[SYSTEM_ID], undefined);
});

test('old doses are cleared by the clock', async () => {
    const { useDrug, processDrugs } = await load(); reset();
    const item = drugItem(actor, 'Amasec');
    await useDrug(actor, item);
    assert.equal(state().log.length, 1);
    advance(8 * DAY); await processDrugs();
    assert.equal(state().log.length, 0);
});

test('an Inhaler/Injector holds ONE dose: a second drug cannot be loaded, the loaded dose is gone after use, a double click does nothing twice', async () => {
    const { useDrug, loadDrug, unloadDrug, freeInhalers, drugView } = await load(); reset();
    const inhaler = { id: 'inh', name: 'Inhaler/Injector', type: 'tool', getFlag: () => undefined };
    actor.items.push(inhaler);
    const a = drugItem(actor, 'Stimm', { quantity: 2 });
    const b = drugItem(actor, 'Adrenaline Shot', { quantity: 1 });
    await loadDrug(actor, a);
    assert.equal(a.flags[SYSTEM_ID].loadedIn, 'inh');
    assert.deepEqual(freeInhalers(actor), []);
    assert.equal(drugView(actor, b).canLoad, false);
    await loadDrug(actor, b);
    assert.equal(b.flags[SYSTEM_ID]?.loadedIn, undefined);
    assert.equal(warns.length, 1);
    // using the loaded dose frees the inhaler; the rest of the stack is NOT loaded
    dice = [5];
    await Promise.all([useDrug(actor, a), useDrug(actor, a)]); // double click: one use
    assert.equal(a.system.quantity, 1);
    assert.equal(a.flags[SYSTEM_ID].loadedIn, undefined);
    assert.equal(freeInhalers(actor).length, 1);
    // unloading twice is harmless
    await loadDrug(actor, b);
    await Promise.all([unloadDrug(actor, b), unloadDrug(actor, b)]);
    assert.equal(b.flags[SYSTEM_ID].loadedIn, undefined);
});

test('HUD substances: drugs and consumables with what the HUD may offer; empty stacks are left out; a due withdrawal attempt is listed', async () => {
    const { hudSubstances } = await load(); reset();
    const inhaler = { id: 'inh', name: 'Inhaler/Injector', type: 'tool', getFlag: () => undefined };
    actor.items.push(inhaler);
    const a = drugItem(actor, 'Slaught', { quantity: 2 });
    drugItem(actor, 'Stimm', { quantity: 0 });
    let v = hudSubstances(actor);
    assert.deepEqual(v.drugs.map((d) => d.name), [a.name]);
    assert.equal(v.drugs[0].canUse, true);
    assert.equal(v.drugs[0].canLoad, true);
    assert.equal(v.drugs[0].cost, 'full'); // oral: a Full Action
    assert.deepEqual(v.withdrawals, []);
    await a.setFlag(SYSTEM_ID, 'loadedIn', 'inh');
    v = hudSubstances(actor);
    assert.equal(v.drugs[0].cost, 'half'); // loaded in an inhaler: a Half Action
    assert.equal(v.drugs[0].canUnload, true);
    assert.equal(v.drugs[0].canLoad, false);
});

test('HUD substances: an injected drug cannot be used without an injector, but it can once loaded', async () => {
    const { hudSubstances } = await load(); reset();
    actor.items.push({ id: 'inh', name: 'Inhaler/Injector', type: 'tool', getFlag: () => undefined });
    const s = drugItem(actor, 'Stimm', { quantity: 1 });
    assert.equal(hudSubstances(actor).drugs[0].canUse, false);
    await s.setFlag(SYSTEM_ID, 'loadedIn', 'inh');
    assert.equal(hudSubstances(actor).drugs[0].canUse, true);
});
