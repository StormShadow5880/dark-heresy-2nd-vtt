import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { installI18n } from './helpers.mjs';
import { afterAttempt, attackTrigger, fireBlock, markState, overheatEnded, releaseState, sprayDice, sprayTrigger } from '../src/module/rules/weapon-trouble.mjs';
import { clearJamFlow } from '../src/module/combat/weapon-clear-flow.mjs';

installI18n('en');

const die = (...values) => ({ results: values.map((result) => ({ result })) });
const hit = (...terms) => ({ damageRoll: { terms } });

// ---------- Spray ----------

test('Spray: a natural 9 on a damage die jams the weapon, no 9 does not', () => {
    const specials = ['Spray'];
    assert.equal(sprayTrigger({ dice: sprayDice([hit(die(3, 9))]), specials }).kind, 'jam');
    assert.equal(sprayTrigger({ dice: sprayDice([hit(die(3, 8)), hit(die(10))]), specials }).kind, null);
    // a 9 on the damage die of any hit counts
    assert.equal(sprayTrigger({ dice: sprayDice([hit(die(1)), hit(die(9))]), specials }).kind, 'jam');
});

test('Spray: only natural dice count, a constant or a modified total of 9 does not', () => {
    // 1d10 shows 6 and the weapon adds +3: the total is 9, the natural die is 6
    const hits = [hit(die(6), { number: 3 })];
    assert.deepEqual(sprayDice(hits), [6]);
    assert.equal(sprayTrigger({ dice: sprayDice(hits), specials: ['Spray'] }).kind, null);
});

test('Spray + Reliable never jams, Spray + Reliable + Overheats neither', () => {
    const dice = sprayDice([hit(die(9, 9))]);
    assert.equal(sprayTrigger({ dice, specials: ['Spray', 'Reliable'] }).kind, null);
    assert.equal(sprayTrigger({ dice, specials: ['Spray', 'Reliable', 'Overheats'] }).kind, null);
});

test('Spray on an Overheats weapon overheats instead, Reliable and Unreliable is a conflict and no jam', () => {
    assert.equal(sprayTrigger({ dice: [9], specials: ['Spray', 'Overheats'] }).kind, 'overheat');
    const both = sprayTrigger({ dice: [9], specials: ['Spray', 'Reliable', 'Unreliable'] });
    assert.deepEqual([both.kind, both.conflict], [null, true]);
});

test('Spray: dice that a Tearing weapon discards are counted (interpretation of "any damage dice")', () => {
    const tearing = { results: [{ result: 9, discarded: true, active: false }, { result: 4 }] };
    assert.deepEqual(sprayDice([hit(tearing)]), [9, 4]);
    assert.equal(sprayTrigger({ dice: sprayDice([hit(tearing)]), specials: ['Spray', 'Tearing'] }).kind, 'jam');
});

test('Spray has no attack roll: the attack roll decides nothing for it', () => {
    assert.equal(attackTrigger({ roll: 100, action: 'Standard Attack', specials: ['Spray'], hasAttackRoll: false }).kind, null);
    assert.equal(attackTrigger({ roll: 100, action: 'Standard Attack', specials: ['Spray'] }).kind, null);
});

// ---------- cooldown ----------

test('overheat in round 3 blocks at once and in round 4, the weapon fires again from round 5', () => {
    const { state, set } = markState(null, 'overheat', { round: 3, combatId: 'c1', source: 'a1' });
    assert.equal(set, true);
    const block = (round, combatId = 'c1') => fireBlock(state, { round, combatId });
    assert.ok(block(3), 'the same round, right after the shot');
    assert.ok(block(4));
    assert.match(block(4), /round 5/);
    assert.equal(block(5), null);
    assert.equal(block(9), null);
    assert.equal(overheatEnded(state, { round: 4, combatId: 'c1' }), false);
    assert.equal(overheatEnded(state, { round: 5, combatId: 'c1' }), true);
});

test('overheat without a running combat or from another combat stays until it is cooled by hand', () => {
    const { state } = markState(null, 'overheat', { round: null, combatId: null, source: 'a1' });
    assert.ok(fireBlock(state, { round: 8, combatId: 'c1' }));
    const inCombat = markState(null, 'overheat', { round: 3, combatId: 'c1', source: 'a1' }).state;
    assert.ok(fireBlock(inCombat, { round: 9, combatId: 'c2' }));
});

test('one event never gives a jam and an overheat: a held weapon keeps its state', () => {
    const jam = markState(null, 'jam', { round: 2, combatId: 'c1', source: 'a1' }).state;
    const second = markState(jam, 'overheat', { round: 2, combatId: 'c1', source: 'a2' });
    assert.deepEqual([second.set, second.state.kind], [false, 'jam']);
    // an overheat that is over by itself does not hold the weapon
    const hot = markState(null, 'overheat', { round: 1, combatId: 'c1', source: 'a1' }).state;
    assert.equal(markState(hot, 'jam', { round: 3, combatId: 'c1', source: 'a2' }).set, true);
    assert.equal(markState(hot, 'jam', { round: 2, combatId: 'c1', source: 'a2' }).set, false);
});

// ---------- re-roll, refund, undo ----------

test('refund or re-roll takes back only the state of that attack', () => {
    const a = markState(null, 'jam', { round: 2, combatId: 'c1', source: 'A' }).state;
    assert.equal(releaseState(a, 'A').state, null);
    // another attack's state, a cleared weapon and an unknown source stay as they are
    const b = markState(null, 'jam', { round: 4, combatId: 'c1', source: 'B' }).state;
    assert.equal(releaseState(b, 'A').state, b);
    assert.equal(releaseState(null, 'A').released, false);
    assert.equal(releaseState(a, null).released, false);
    assert.equal(releaseState(a, undefined).state, a);
});

test('a failed clearing try is a later change: a refund of the first attack no longer removes the jam', () => {
    const jam = markState(null, 'jam', { round: 2, combatId: 'c1', source: 'A' }).state;
    const tried = afterAttempt(jam, { success: false, round: 3, combatId: 'c1' });
    assert.equal(tried.kind, 'jam');
    assert.equal(releaseState(tried, 'A').released, false);
});

test('a re-roll decides the weapon state anew from the new result', () => {
    const specials = ['Overheats'];
    let state = null;
    // first attack: 97 on an Overheats weapon
    const first = attackTrigger({ roll: 97, action: 'Standard Attack', specials });
    state = markState(state, first.kind, { round: 2, combatId: 'c1', source: 'A' }).state;
    assert.equal(state.kind, 'overheat');
    // re-roll: the state of attack A is released, then the new roll counts (here 20: nothing)
    state = releaseState(state, 'A').state;
    const second = attackTrigger({ roll: 20, action: 'Standard Attack', specials });
    state = markState(state, second.kind, { round: 2, combatId: 'c1', source: 'A2' }).state;
    assert.equal(state, null);
    // and a re-roll that jams again sets a new state with the new source
    const third = attackTrigger({ roll: 99, action: 'Standard Attack', specials: [] });
    state = markState(state, third.kind, { round: 2, combatId: 'c1', source: 'A3' }).state;
    assert.deepEqual([state.kind, state.source], ['jam', 'A3']);
});

test('refunding an action in the account is a different thing: the action account does not know the weapon state', () => {
    const files = ['src/module/combat/action-account.mjs', 'src/module/rules/action-account.mjs'];
    for (const f of files) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /weapon-state|weaponState|weapon-trouble/);
});

// ---------- clearing a jam ----------

/** stand-ins for the Foundry interfaces only: the state, the clock, the dialog, the account, the dice, the chat */
function setup({ roll = { success: true, total: 30 }, confirm = true, charge = true, usesAmmo = true, round = 3, combatId = 'c1', state } = {}) {
    const log = { charged: [], rolls: [], told: [], warned: [], ammo: 0, confirms: 0 };
    const env = {
        key: 'actor:weapon',
        weaponName: 'Lasgun', actorName: 'Ana', usesAmmo, target: 40,
        stored: state === undefined ? markState(null, 'jam', { round: 2, combatId: 'c1', source: 'A' }).state : state,
        clock: { round, combatId },
        getState() { return this.stored; },
        async setState(s) { this.stored = s; },
        async clearState() { this.stored = null; },
        async loseAmmo() { log.ammo++; },
        now() { return this.clock; },
        async confirm() { log.confirms++; return typeof confirm === 'function' ? confirm() : confirm; },
        async charge(name) { log.charged.push(name); return charge; },
        async roll(t) { log.rolls.push(t); return typeof roll === 'function' ? roll() : roll; },
        async tell(title, lines) { log.told.push({ title, lines }); },
        warn(text) { log.warned.push(text); },
    };
    return { env, log };
}

test('clearing a jam, success: the jam is gone, the ammunition is lost, one full action is charged', async () => {
    const { env, log } = setup();
    const r = await clearJamFlow(env);
    assert.equal(r.status, 'success');
    assert.equal(env.stored, null);
    assert.equal(log.ammo, 1);
    assert.equal(log.charged.length, 1);
    assert.deepEqual(log.rolls, [40], 'no extra modifier: the plain Ballistic Skill');
    assert.match(log.told[0].title, /jam cleared/);
});

test('clearing a jam, failure: the jam stays, nothing is lost, the action is charged, the try is remembered', async () => {
    const { env, log } = setup({ roll: { success: false, total: 88 } });
    const r = await clearJamFlow(env);
    assert.equal(r.status, 'failure');
    assert.equal(env.stored.kind, 'jam');
    assert.deepEqual(env.stored.attempt, { round: 3, combatId: 'c1' });
    assert.equal(log.ammo, 0);
    assert.equal(log.charged.length, 1);
    assert.match(log.told[0].title, /still jammed/);
});

test('after a failed try a second try in the same round is refused, no action and no dice', async () => {
    const { env, log } = setup({ roll: { success: false, total: 88 } });
    await clearJamFlow(env);
    const again = await clearJamFlow(env);
    assert.equal(again.status, 'refused');
    assert.equal(log.charged.length, 1);
    assert.equal(log.rolls.length, 1);
    assert.match(log.warned[0], /already tried this round/);
    // the next round gives another try
    env.clock = { round: 4, combatId: 'c1' };
    assert.equal((await clearJamFlow(env)).status, 'failure');
    assert.equal(log.charged.length, 2);
});

test('cancelling the question costs nothing: no action, no dice, no change', async () => {
    const { env, log } = setup({ confirm: false });
    const before = structuredClone(env.stored);
    assert.equal((await clearJamFlow(env)).status, 'cancelled');
    assert.equal(log.charged.length, 0);
    assert.equal(log.rolls.length, 0);
    assert.deepEqual(env.stored, before);
});

test('no action left: the account says no, nothing is rolled, the jam stays', async () => {
    const { env, log } = setup({ charge: false });
    assert.equal((await clearJamFlow(env)).status, 'no-action');
    assert.equal(log.rolls.length, 0);
    assert.equal(env.stored.kind, 'jam');
});

test('double execution: two clicks at the same time charge and roll once', async () => {
    let release;
    const gate = new Promise((res) => { release = res; });
    const { env, log } = setup({ confirm: () => gate.then(() => true) });
    const first = clearJamFlow(env);
    const second = await clearJamFlow(env);
    assert.equal(second.status, 'busy');
    release();
    assert.equal((await first).status, 'success');
    assert.equal(log.charged.length, 1);
    assert.equal(log.rolls.length, 1);
    assert.equal(log.confirms, 1);
    assert.equal(log.ammo, 1);
});

test('a second execution after a success finds no jam: nothing is charged, nothing rolled', async () => {
    const { env, log } = setup();
    await clearJamFlow(env);
    const again = await clearJamFlow(env);
    assert.equal(again.status, 'refused');
    assert.equal(log.charged.length, 1);
    assert.equal(log.ammo, 1);
});

test('somebody else cleared the jam while the question was open: no charge, no dice', async () => {
    const { env, log } = setup({});
    env.confirm = async () => { env.stored = null; return true; };
    assert.equal((await clearJamFlow(env)).status, 'refused');
    assert.equal(log.charged.length, 0);
    assert.equal(log.rolls.length, 0);
});

test('clearing works without a running combat (no round, no try limit) and a weapon without ammunition loses none', async () => {
    const { env, log } = setup({ round: null, combatId: null, usesAmmo: false, roll: { success: false, total: 99 } });
    await clearJamFlow(env);
    assert.equal((await clearJamFlow(env)).status, 'failure');
    assert.equal(log.rolls.length, 2);
    assert.equal(log.ammo, 0);
});

test('an overheat is not cleared as a jam', async () => {
    const hot = markState(null, 'overheat', { round: 3, combatId: 'c1', source: 'A' }).state;
    const { env, log } = setup({ state: hot });
    assert.equal((await clearJamFlow(env)).status, 'refused');
    assert.equal(log.charged.length, 0);
});

// ---------- translation ----------

const walk = (dir) => readdirSync(dir).flatMap((f) => {
    const p = `${dir}/${f}`;
    return statSync(p).isDirectory() ? walk(p) : [p];
});
const flat = (o, prefix = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

test('the German file has exactly the keys of the English file, and every used key exists', () => {
    const en = JSON.parse(readFileSync(new URL('../src/lang/en.json', import.meta.url), 'utf8'));
    const de = JSON.parse(readFileSync(new URL('../src/lang/de.json', import.meta.url), 'utf8'));
    assert.deepEqual(flat(de).sort(), flat(en).sort());
    const known = new Set(flat(en));
    const used = new Set();
    for (const f of [...walk('src/module'), ...walk('src/templates')]) {
        for (const m of readFileSync(f, 'utf8').matchAll(/['"`](DH2\.[A-Za-z]+(?:\.[A-Za-z]+)+)['"`]/g)) used.add(m[1]);
        // keys that are built from a part: Stun.Part*
    }
    assert.ok(used.size > 20, 'the keys used in the code were found');
    for (const k of used) assert.ok(known.has(k), `missing translation key ${k}`);
    // placeholders are the same in both languages
    const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
    const get = (o, k) => k.split('.').reduce((x, y) => x?.[y], o);
    for (const k of known) assert.equal(ph(get(de, k)), ph(get(en, k)), k);
});
