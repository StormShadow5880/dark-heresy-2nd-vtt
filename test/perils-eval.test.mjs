import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { PLANS, evaluate, planFor } from '../src/module/rules/perils-eval.mjs';
import { parseResult } from '../src/module/rules/warp-tables.mjs';

const io = (over = {}) => ({ roll: () => 3, test: () => ({ success: false, total: 80, target: 40 }), toughnessBonus: 4, willpower: 40, ...over });

test('every result of the Perils table has a plan, and every plan belongs to a result', async () => {
    const t = yaml.loadAll(readFileSync(new URL('../src/packs/tables/tables.yml', import.meta.url), 'utf8')).find((x) => x.name === 'Perils of the Warp');
    const titles = t.results.map((r) => parseResult(r.text).title.toLowerCase());
    for (const title of titles) assert.ok(PLANS[title], title);
    assert.equal(Object.keys(PLANS).length, titles.length);
    assert.ok(planFor(t.results[0].text));
});

test('Gibbering: a passed test costs nothing, a failed one stuns for the rolled rounds', async () => {
    const plan = PLANS['the gibbering'];
    assert.deepEqual((await evaluate(plan, io({ test: () => ({ success: true, total: 10, target: 40 }) }))).actions, []);
    assert.deepEqual((await evaluate(plan, io({ roll: () => 4 }))).actions, [{ kind: 'condition', id: 'stunned', rounds: 4 }]);
});

test('Warp Burn: direct damage (ignores Toughness Bonus and Armour) and a stun; Soul Sear and Blood Rain give corruption', async () => {
    const r = await evaluate(PLANS['warp burn'], io({ roll: () => 7 }));
    assert.deepEqual(r.actions, [{ kind: 'damage', amount: 7, damageType: 'Energy', penetration: 0, ignoreArmour: false, direct: true }, { kind: 'condition', id: 'stunned', rounds: 7 }]);
    assert.deepEqual((await evaluate(PLANS['soul sear'], io({ roll: () => 6 }))).actions, [{ kind: 'corruption', amount: 6 }]);
    assert.equal((await evaluate(PLANS['blood rain'], io())).actions.filter((a) => a.kind === 'corruption').length, 1);
});

test('Cataclysmic Blast has Pen 5, Reality Quake ignores armour but not Toughness; Dark Summoning adds the Toughness Bonus', async () => {
    assert.equal((await evaluate(PLANS['cataclysmic blast'], io())).actions[0].penetration, 5);
    const q = (await evaluate(PLANS['reality quake'], io())).actions[0];
    assert.deepEqual([q.ignoreArmour, q.direct, q.damageType], [true, false, 'Rending']);
    assert.match((await evaluate(PLANS['dark summoning'], io({ roll: () => 2 }))).lines[0], /: 6 \(1d5 \+ TB 4\)/);
});

test('Warp Whispers: the failed test gives corruption (and the equal damage is reported), the extra damage is always rolled', async () => {
    const fail = await evaluate(PLANS['warp whispers'], io());
    assert.equal(fail.actions.filter((a) => a.kind === 'corruption').length, 1);
    assert.ok(fail.lines.some((l) => /Willpower damage \(equal\): 3/.test(l)));
    const pass = await evaluate(PLANS['warp whispers'], io({ test: () => ({ success: true, total: 5, target: 40 }) }));
    assert.equal(pass.actions.length, 0);
    assert.ok(pass.lines.some((l) => /Willpower damage \(always\)/.test(l)));
});

test('Annihilation: destroyed, the daemon chance is a d100 against Willpower', async () => {
    const r = await evaluate(PLANS.annihilation, io({ roll: () => 30 }));
    assert.deepEqual(r.actions, [{ kind: 'destroy' }]);
    assert.match(r.lines[0], /d100 30 vs Willpower 40 – yes/);
    assert.match((await evaluate(PLANS.annihilation, io({ roll: () => 90 }))).lines[0], /– no/);
});
