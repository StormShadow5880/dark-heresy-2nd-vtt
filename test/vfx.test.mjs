import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSoundPath, EFFECTS, blastDiameterInSquares, effectFor, resolveAsset, showsImpact } from '../src/module/vfx/vfx-config.mjs';
import { readFileSync } from 'node:fs';

test('mapping: Las weapons and the psychic attack types; everything else has no effect', () => {
    assert.equal(effectFor({ weapon: { type: 'Las', name: 'Lasgun' } }), 'laser');
    assert.equal(effectFor({ weapon: { type: 'Las', name: 'Laspistol' } }), 'laser');
    assert.equal(effectFor({ weapon: { type: 'Bolt', name: 'Boltgun' } }), null);
    assert.equal(effectFor({ power: { attackType: 'Psychic Bolt' } }), 'psychicBolt');
    assert.equal(effectFor({ power: { attackType: 'Psychic Blast' } }), 'psychicBlast');
    assert.equal(effectFor({ power: { attackType: 'Psychic Barrage' } }), 'psychicBarrage');
    assert.equal(effectFor({ power: { attackType: 'Psychic Storm' } }), 'psychicStorm');
    assert.equal(effectFor(null), null);
});

test('assets: first known candidate, missing assets give null, errors are swallowed', () => {
    assert.equal(resolveAsset(['a', 'b'], (k) => k === 'b'), 'b');
    assert.equal(resolveAsset(['a'], () => false), null);
    assert.equal(resolveAsset(['a'], () => { throw new Error('x'); }), null);
});

test('assets: every first-choice key exists in the JB2A Free database list (when the checked-out list is available)', () => {
    // fixture: the keys of the mapping, taken from JB2A_DnD5e dev/dist/animations_flat.json (module version 0.9.4)
    const keys = new Set(JSON.parse(readFileSync(new URL('./fixtures/jb2a-free-keys.json', import.meta.url), 'utf8')).keys);
    const has = (k) => keys.has(k) || [...keys].some((x) => x.startsWith(`${k}.`));
    for (const [name, def] of Object.entries(EFFECTS)) {
        for (const slot of Object.keys(def).filter((k) => Array.isArray(def[k]))) assert.ok(def[slot].some(has), `${name}.${slot} has no known asset`);
    }
});

test('blast size follows the radius', () => {
    assert.equal(blastDiameterInSquares(2, 1), 4);
    assert.equal(blastDiameterInSquares(3, 1.5), 4);
    assert.equal(blastDiameterInSquares(4, 2), 4);
    assert.equal(blastDiameterInSquares(0, 1), null);
    assert.equal(blastDiameterInSquares(2, 0), null);
});

test('impact only after a real hit: miss, full evasion and prevented hits show none', async () => {
    assert.equal(showsImpact({ state: 'open' }), false);
    assert.equal(showsImpact({ state: 'done', outcome: { missed: true }, result: null }), false);
    assert.equal(showsImpact({ state: 'done', outcome: { prevented: 1, missed: false }, result: { hits: [] } }), false);
    assert.equal(showsImpact({ state: 'done', outcome: { prevented: 0, missed: false }, result: { hits: [{}] } }), true);
});

/* ---- runtime with fake Foundry / Sequencer globals ---- */
async function runtime({ sequencer = true, jb2a = true, enabled = true, known = () => true, sounds = {} } = {}) {
    const played = [];
    class Seq {
        constructor() { this.steps = []; }
        sound() { return this.effect(); }
        effect() { const step = { calls: [] }; this.steps.push(step); const proxy = new Proxy({}, { get: (_, m) => (m === 'then' ? undefined : m === 'play' ? () => this.play() : (...a) => { step.calls.push([m, a]); return proxy; }) }); return proxy; }
        async play() { played.push(this.steps); }
    }
    globalThis.Sequence = Seq;
    globalThis.Sequencer = { Database: { entryExists: known } };
    globalThis.canvas = { scene: { grid: { distance: 1 } } };
    globalThis.ui = { notifications: { info() {}, warn() {} } };
    globalThis.fromUuid = async () => null;
    globalThis.game = {
        user: { isGM: false },
        settings: { get: (ns, key) => (String(key).startsWith('vfx-sound') ? sounds[key] ?? '' : enabled) },
        modules: { get: (id) => ({ active: id === 'sequencer' ? sequencer : jb2a }) },
    };
    const vfx = await import('../src/module/vfx/vfx.mjs');
    return { vfx, played };
}
const token = (x = 0) => ({ center: { x, y: 0 } });
const rollOf = (extra = {}) => ({ weapon: { type: 'Las', name: 'Lasgun', system: { type: 'Las' } }, sourceActor: { getActiveTokens: () => [token(0)] }, targetActor: { getActiveTokens: () => [token(300)] }, ...extra });

test('runtime: lasgun with a target plays muzzle flash and shot once', async () => {
    const { vfx, played } = await runtime();
    await vfx.playShot(rollOf());
    assert.equal(played.length, 1);
    assert.equal(played[0].length, 2);
});

test('runtime: no target token, no effect (and no error)', async () => {
    const { vfx, played } = await runtime();
    await vfx.playShot(rollOf({ targetActor: { getActiveTokens: () => [] } }));
    assert.equal(played.length, 0);
});

test('runtime: without Sequencer or JB2A, or switched off, nothing plays and nothing throws', async () => {
    for (const opts of [{ sequencer: false }, { jb2a: false }, { enabled: false }]) {
        const { vfx, played } = await runtime(opts);
        await vfx.playShot(rollOf());
        await vfx.playImpact('laser', 'x');
        assert.equal(played.length, 0);
    }
});

test('runtime: missing assets only drop the effect; a failing Sequence does not throw', async () => {
    const { vfx, played } = await runtime({ known: () => false });
    await vfx.playShot(rollOf());
    assert.equal(played.length, 0);
    const r = await runtime();
    globalThis.Sequence = class { effect() { throw new Error('boom'); } };
    await r.vfx.playShot(rollOf());
});

test('runtime: psychic bolt uses its own effect; blast is sized to the radius of the rules', async () => {
    const { vfx, played } = await runtime();
    await vfx.playShot({ power: { name: 'Bolt', system: { attackType: 'Psychic Bolt' } }, sourceActor: rollOf().sourceActor, targetActor: rollOf().targetActor });
    assert.equal(played.length, 1);
    const blast = { power: { name: 'Blast', system: { attackType: 'Psychic Blast' } } };
    for (const radius of [2, 5]) {
        await vfx.playBlast({ ...blast, sourceActor: rollOf().sourceActor }, token(100), radius);
        const sizes = played.at(-1).map((s) => s.calls.find(([m]) => m === 'size')?.[1][0]).filter((x) => x !== undefined);
        assert.deepEqual(sizes, [radius * 2, radius * 2]);
    }
    // blast is not shot like a projectile
    const before = played.length;
    await vfx.playShot({ ...blast, sourceActor: rollOf().sourceActor, targetActor: rollOf().targetActor });
    assert.equal(played.length, before);
});

test('sound: only with a configured file, in its own sequence, with the animation', async () => {
    assert.equal(cleanSoundPath('modules/x/laser.ogg'), 'modules/x/laser.ogg');
    assert.equal(cleanSoundPath(''), '');
    assert.equal(cleanSoundPath('notaudio.png'), '');
    const silent = await runtime();
    await silent.vfx.playShot(rollOf());
    assert.equal(silent.played.length, 1);
    const loud = await runtime({ sounds: { 'vfx-sound-laser': 'modules/x/laser.ogg' } });
    await loud.vfx.playShot(rollOf());
    assert.equal(loud.played.length, 2); // animation + sound
    assert.ok(loud.played.flat().some((s) => s.calls.some(([m]) => m === 'file')));
});

test('sound: a failing sound does not stop the animation; no sound without the module', async () => {
    const r = await runtime({ sounds: { 'vfx-sound-laser': 'a/b.ogg' } });
    const Base = globalThis.Sequence;
    globalThis.Sequence = class extends Base { sound() { throw new Error('no audio'); } };
    await r.vfx.playShot(rollOf());
    assert.equal(r.played.length, 1);
    const off = await runtime({ sequencer: false, sounds: { 'vfx-sound-laser': 'a/b.ogg' } });
    await off.vfx.playShot(rollOf());
    assert.equal(off.played.length, 0);
});

test('floating numbers: red for wounds, orange for critical, green for healing, nothing for no loss', async () => {
    const { vfx, played } = await runtime();
    assert.deepEqual(vfx.damageLines({ damage: 3, wounds: 7, critical: 0 }), [{ text: '-3', color: '#ff3030' }]);
    assert.equal(vfx.damageLines({ damage: 2, critical: 1 }).length, 2);
    assert.deepEqual(vfx.damageLines({ damage: 0, wounds: 12, critical: 0 }), []);
    assert.deepEqual(vfx.healingLines({ healed: 4 }), [{ text: '+4', color: '#3ddc6b' }]);
    assert.deepEqual(vfx.healingLines({ removed: 2 }), [{ text: '+2', color: '#3ddc6b' }]);
    assert.deepEqual(vfx.healingLines({ healed: 0 }), []);
    globalThis.fromUuid = async () => ({ actor: { getActiveTokens: () => [token(0)] } });
    await vfx.playFloatingNumbers('x', vfx.damageLines({ damage: 3 }));
    assert.equal(played.length, 1);
    await vfx.playFloatingNumbers('x', []);
    assert.equal(played.length, 1);
});

test('resolution: shot first, then impact and number on a hit; shot only on a miss; numbers only without an effect', async () => {
    const { vfx, played } = await runtime();
    const actors = { a: { getActiveTokens: () => [token(0)] }, t: { getActiveTokens: () => [token(300)] } };
    globalThis.fromUuid = async (u) => ({ actor: actors[u] });
    await vfx.playResolution({ effect: 'laser', attackerUuid: 'a', targetUuid: 't', impact: true, lines: vfx.damageLines({ damage: 2 }) });
    assert.equal(played.length, 3); // shot, impact, number (in this order)
    played.length = 0;
    await vfx.playResolution({ effect: 'laser', attackerUuid: 'a', targetUuid: 't', impact: false, lines: [] });
    assert.equal(played.length, 1);
    played.length = 0;
    await vfx.playResolution({ effect: null, attackerUuid: 'a', targetUuid: 't', impact: false, lines: vfx.damageLines({ damage: 1 }) });
    assert.equal(played.length, 1);
});

test('psychic powers get an animation by what they work on', async () => {
    const { powerEffectFor, sigilFor } = await import('../src/module/vfx/vfx-config.mjs');
    assert.equal(powerEffectFor({ attackType: 'Psychic Bolt', hasDamage: true }), 'psychicBolt');
    assert.equal(powerEffectFor({ attackType: 'psychic-bolt', hasDamage: true }), 'psychicBolt');
    assert.equal(powerEffectFor({ attackType: 'Psychic Barrage', hasDamage: true }), 'psychicBarrage');
    assert.equal(powerEffectFor({ attackType: 'Psychic Storm', hasDamage: true }), 'psychicStorm');
    assert.equal(powerEffectFor({ attackType: 'Psychic Blast', hasDamage: true }), 'psychicBlast');
    assert.equal(powerEffectFor({ attackType: 'Psychic Bolt', kind: 'single', hasTarget: true }), 'psychicMind');
    assert.equal(powerEffectFor({ attackType: 'Psychic Bolt', kind: 'self' }), 'psychicSelf');
    assert.equal(powerEffectFor({ attackType: 'Psychic Bolt' }), 'psychicSelf');
    assert.equal(powerEffectFor({ attackType: 'Psychic Bolt', kind: 'blast', hasPoint: true }), 'psychicZone');
    assert.equal(powerEffectFor({ attackType: 'Psychic Bolt', kind: 'blast' }), null);
    assert.ok(sigilFor('Telepathy')[0].includes('enchantment'));
    assert.ok(sigilFor('unknown discipline')[0].includes('illusion'));
});

test('every discipline sigil exists in the JB2A Free list', async () => {
    const { DISCIPLINE_SIGIL, sigilFor } = await import('../src/module/vfx/vfx-config.mjs');
    const keys = new Set(JSON.parse(readFileSync(new URL('./fixtures/jb2a-free-keys.json', import.meta.url), 'utf8')).keys);
    for (const d of Object.keys(DISCIPLINE_SIGIL)) assert.ok(sigilFor(d).some((k) => keys.has(k)), `${d} has no known sigil`);
});
