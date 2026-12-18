import test from 'node:test';
import assert from 'node:assert/strict';
import * as th from '../src/module/tactica/threat.mjs';
import { extractFeatures, parseDamage } from '../src/module/tactica/extract.mjs';
import { resolveTv } from '../src/module/tactica/tv.mjs';

/** TEST DATA only (invented for the tests, not official values) */
const feat = (k) => ({
    offense: { expectedDamage: 2 * k, hitChance: 0.3 + 0.02 * k, maxDamage: 10 * k, penetration: k % 4 },
    defense: { wounds: 6 * k, armour: k % 5, toughnessBonus: 3 + (k % 3), evasion: 30 + k },
    economy: { attacksPerRound: 1 + (k % 3), reactions: 1, extraActions: k % 2 },
    special: { traitCount: k, activeEffects: k % 3, regeneration: 0, fear: 0, psyRating: 0 },
    mobility: { movement: 4 + (k % 3), control: 0, flying: 0 },
});
const prof = (id, role, tv, k, family = id) => ({ id, name: id, family, role, tv, source: 'test', features: feat(k) });
const stock = [prof('a', 'troop', 3, 2), prof('b', 'troop', 4, 3), prof('c', 'troop', 5, 4), prof('d', 'troop', 4, 3.5), prof('e', 'elite', 9, 8), prof('f', 'elite', 11, 9), prof('g', 'elite', 12, 10), prof('h', 'master', 24, 20), prof('i', 'master', 28, 22), prof('j', 'master', 26, 21)];

test('estimate without references: no invented number, manual input stays possible', () => {
    const r = th.estimate({ role: 'troop', features: feat(3) }, []);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'no-references');
    assert.equal(r.tv, undefined);
    assert.equal(th.estimate({ role: 'troop', features: feat(3) }, stock.slice(0, 2)).ok, false); // fewer than three
});

test('manual values and earlier estimates are never official training data', () => {
    const polluted = stock.map((p) => ({ ...p, origin: 'manual' }));
    assert.equal(th.officialProfiles(polluted).length, 0);
    assert.equal(th.officialProfiles([{ ...stock[0], source: '' }]).length, 0);
    assert.equal(th.officialProfiles([{ ...stock[0], origin: 'estimate' }]).length, 0);
});

test('estimate: weighted median of the most similar independent profiles with spread and references', () => {
    const r = th.estimate({ role: 'troop', features: feat(3) }, stock);
    assert.ok(r.ok);
    assert.ok(r.used >= 3 && r.used <= 5);
    assert.ok(r.low <= r.tv && r.tv <= r.high);
    assert.ok(r.coverage >= th.MIN_COVERAGE);
    assert.ok(r.references.every((x) => x.source && x.tv >= 0));
    assert.equal(r.sameRole, true);
});

test('one profile per variant family counts (independent profiles)', () => {
    const family = [prof('v1', 'troop', 3, 2, 'rat'), prof('v2', 'troop', 3, 2.1, 'rat'), prof('v3', 'troop', 3, 2.2, 'rat'), prof('w', 'troop', 5, 4, 'wolf'), prof('x', 'troop', 6, 5, 'bear')];
    const r = th.estimate({ role: 'troop', features: feat(2.5) }, family);
    assert.ok(r.ok);
    assert.equal(r.references.length, 3);
    assert.equal(new Set(r.references.map((x) => th.familyOf(family.find((p) => p.id === x.id)))).size, 3);
});

test('too little covered feature weight: only references and manual rating', () => {
    const sparse = { role: 'troop', features: { offense: { expectedDamage: 3, hitChance: null, maxDamage: null, penetration: null } } };
    const r = th.estimate(sparse, stock);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'low-coverage');
});

test('comparison with the source profile: the own profile and its whole variant family are excluded', () => {
    const fam = [...stock, prof('a2', 'troop', 3, 2.05, 'a'), prof('a3', 'troop', 3, 2.06, 'a')];
    const fam0 = 'a';
    const r = th.estimate(fam[0], fam, { exclude: (q) => th.familyOf(q) === fam0 });
    assert.ok(r.ok);
    assert.ok(!r.references.some((x) => ['a', 'a2', 'a3'].includes(x.id)));
    const v = th.validate(fam);
    assert.ok(v.rows.every((row) => row.id !== undefined));
    assert.ok(v.samples > 0 && v.officialProfiles === 12 && v.families === 10);
});

test('validation reports sample size, mean error and hit share per role; keeps no accuracy claim without data', () => {
    const v = th.validate(stock);
    assert.equal(v.perRole.troop.n + v.perRole.elite.n + v.perRole.master.n, v.samples);
    for (const role of ['troop', 'elite', 'master']) if (v.perRole[role].n) assert.ok(v.perRole[role].mae >= 0 && v.perRole[role].hitShare >= 0 && v.perRole[role].hitShare <= 1);
    const none = th.validate([]);
    assert.equal(none.samples, 0);
    assert.equal(none.perRole.troop.mae, null);
});

test('tolerances: Troop +-1, Elite +-2, Master +-15 %', () => {
    assert.equal(th.withinTolerance('troop', 5, 4), true);
    assert.equal(th.withinTolerance('troop', 6, 4), false);
    assert.equal(th.withinTolerance('elite', 11, 9), true);
    assert.equal(th.withinTolerance('elite', 12, 9), false);
    assert.equal(th.withinTolerance('master', 27, 24), true); // 12.5 %
    assert.equal(th.withinTolerance('master', 29, 24), false);
});

test('weighted median', () => {
    assert.equal(th.weightedMedian([{ value: 3, weight: 1 }, { value: 9, weight: 1 }, { value: 4, weight: 1 }]), 4);
    assert.equal(th.weightedMedian([{ value: 3, weight: 10 }, { value: 9, weight: 1 }]), 3);
    assert.equal(th.weightedMedian([]), null);
});

test('import of reference profiles: only complete official profiles are taken over; template is empty', () => {
    const tpl = th.importTemplate();
    assert.equal(tpl.profiles[0].tv, null);
    assert.equal(th.parseReferenceImport(JSON.stringify(tpl)).profiles.length, 0);
    const text = JSON.stringify({ format: 'tactica-reference', version: 1, profiles: [stock[0], { id: 'bad', name: 'bad', role: 'troop', tv: 4 }] });
    const r = th.parseReferenceImport(text);
    assert.equal(r.profiles.length, 1);
    assert.deepEqual(r.rejected, ['bad']);
    assert.equal(th.parseReferenceImport('x').ok, false);
});

test('features: missing fields are null, real zeros stay zero; passive effects count once', () => {
    const none = extractFeatures({});
    assert.equal(none.features.offense.expectedDamage, null);
    assert.equal(none.features.defense.wounds, null);
    const s = extractFeatures({ wounds: 0, bonus: { T: 0 }, traits: [{ name: 'Fear', level: 2 }, { name: 'Fear', level: 2 }, { name: 'Regeneration' }], effects: ['Aura', 'aura'], movement: 0 });
    assert.equal(s.features.defense.wounds, 0);
    assert.equal(s.features.defense.toughnessBonus, 0);
    assert.equal(s.features.mobility.movement, 0);
    assert.equal(s.features.special.traitCount, 2);
    assert.equal(s.features.special.fear, 2);
    assert.equal(s.features.special.activeEffects, 1);
    assert.equal(s.features.special.regeneration, 1);
});

test('features: the best single weapon against the documented reference defender (alternatives are not added up)', () => {
    const s = extractFeatures({ bonus: { S: 3, T: 3 }, weapons: [{ name: 'Claws', damage: '1d10+3', penetration: 2, skill: 50, rof: { single: 1 } }, { name: 'Bite', damage: '1d5+SB', penetration: 0, skill: 40, rof: { single: 1 } }] });
    // claws: avg 8.5, soak max(0,4-2)+3 = 5 -> 3.5 x 0.5 = 1.75
    assert.ok(Math.abs(s.features.offense.expectedDamage - 1.75) < 1e-9);
    assert.equal(s.features.offense.maxDamage, 13);
    assert.deepEqual(parseDamage('1d10+5'), { avg: 10.5, max: 15 });
    assert.equal(parseDamage('2d10+X'), null);
});

test('origin of a TV: SL value, campaign entry or nothing; the original value stays and can be restored', () => {
    const a = resolveTv({ systemTv: 7, systemRole: 'elite' });
    assert.deepEqual([a.tv, a.origin, a.role], [7, 'campaign', 'elite']);
    const b = resolveTv({ override: { tv: 9, source: 'manual', role: 'master' }, systemTv: 7, systemRole: 'elite' });
    assert.deepEqual([b.tv, b.origin, b.role, b.original, b.overridden], [9, 'manual', 'master', 7, true]);
    assert.equal(resolveTv({ systemTv: 7, systemRole: 'elite' }).tv, 7); // without the override the original is back
    assert.equal(resolveTv({ override: { tv: 0, source: 'manual' }, systemTv: 0 }).tv, 0);
    assert.equal(resolveTv({ systemTv: 0 }).tv, null);
    assert.equal(resolveTv({ override: { tv: 12, source: 'estimate' } }).origin, 'estimate');
    const ref = resolveTv({ systemTv: 5, reference: { tv: 5, role: 'troop', source: 'DH2 core', page: 400 } });
    assert.equal(ref.origin, 'rulebook');
    assert.equal(resolveTv({ systemTv: 6, reference: { tv: 5, source: 'x' } }).origin, 'campaign'); // a number that differs from the reference proves nothing
});

test('Master estimate follows a trend (values between and not only the reference TVs)', async () => {
    const t = await import('../src/module/tactica/threat.mjs');
    const mk = (i, k) => ({ id: `m${i}`, name: `Master ${i}`, role: 'master', tv: 10 + k * 10, source: 'x', features: {
        offense: { expectedDamage: k, hitChance: 0.3 + k / 10, maxDamage: 10 + k * 3, penetration: k },
        defense: { wounds: 10 + k * 5, armour: k, toughnessBonus: 3 + k, evasion: 20 + k * 5 },
        economy: { attacksPerRound: 1 + k / 4, reactions: 0, extraActions: 0 },
        special: { traitCount: k, activeEffects: 0, regeneration: 0, fear: 0, psyRating: k },
        mobility: { movement: 4 + k, control: 0, flying: 0 } } });
    const pool = [0, 1, 2, 3, 4, 5].map((k, i) => mk(i, k));
    const strong = mk(99, 4.5);
    const r = t.estimate(strong, pool);
    assert.ok(r.ok && r.trend);
    assert.ok(Math.abs(r.tv - 55) <= 2, `estimate ${r.tv} should be near 55`);
});

test('points table: fitted from references, explainable, monotonic, no value without data', async () => {
    const pt = await import('../src/module/tactica/points.mjs');
    const roles = ['troop', 'elite', 'master'];
    const mk = (i, k, role) => ({ id: `p${i}`, name: `P${i}`, role, tv: ({ troop: 3, elite: 8, master: 17 })[role] + k * 2, source: 'x', features: {
        offense: { expectedDamage: k, hitChance: 0.5, maxDamage: 10, penetration: 0 }, defense: { wounds: 8 + k * 3, armour: 1, toughnessBonus: 3, evasion: 30 },
        economy: { attacksPerRound: 1, reactions: 0, extraActions: 0 }, special: { traitCount: k, activeEffects: 0, regeneration: 0, fear: 0, psyRating: null },
        mobility: { movement: 6, control: 0, flying: 0 } } });
    const pool = [];
    for (let i = 0; i < 12; i++) pool.push(mk(i, i % 4, roles[i % 3]));
    assert.equal(pt.fitPoints(pool.slice(0, 5)).ok, false, 'too few profiles');
    const model = pt.fitPoints(pool);
    assert.ok(model.ok);
    for (const k of Object.keys(model.points)) assert.ok(model.points[k] >= 0, `${k} never lowers the TV`);
    const weak = pt.estimatePoints({ role: 'master', features: mk(90, 0, 'master').features }, model);
    const strong = pt.estimatePoints({ role: 'master', features: mk(91, 3, 'master').features }, model);
    assert.ok(weak.ok && strong.ok && strong.tv >= weak.tv);
    assert.equal(Math.round(weak.base + weak.parts.reduce((s, x) => s + x.points, 0)), weak.tv, 'breakdown adds up');
    assert.equal(pt.estimatePoints({ role: null, features: strong.features }, model).reason, 'no-role');
    assert.equal(pt.estimatePoints({ role: 'troop', features: {} }, model).ok, false);
});
