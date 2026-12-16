/**
 * Availability audit, Phase 1: simulations for the open Phase 2 decisions (order chapters 6, 14, 15). READ ONLY, nothing is switched on.
 * Run: node scripts/availability-audit/simulate.mjs  ->  docs/availability-audit/simulations.json
 */
import { writeFileSync } from 'node:fs';
import { chanceFor } from '../../src/module/rules/market/profiles.mjs';
import { buyerTierAfterPushes } from '../../src/module/rules/market/pricing.mjs';
import { SCALE, PROFILES, PROFILE_DE, NEW_MATRIX, TIER_OF_INDEX, AMMO_FOR_WEAPON_INDEX } from './scale.mjs';

const chanceNew = (stage, profile) => NEW_MATRIX[SCALE[Math.max(0, Math.min(10, stage))].key][PROFILES.indexOf(profile)];
const VARIANTS = { A: 1, B: 2, C: 3 };
const MAX_PUSH = 3;

// ---------------------------------------------------------------- selling: buyer chance after k pushes
const chanceAfter = (variant, stage, profile, k) => {
    if (variant === 'OLD') return chanceFor(profile, buyerTierAfterPushes(TIER_OF_INDEX[stage], k));
    return chanceNew(stage - VARIANTS[variant] * k, profile);
};
/** sequential rolls: roll at k=0, after a failure push and roll again ... up to MAX_PUSH pushes; each push halves the price again */
function outcome(variant, stage, profile) {
    let pNot = 1;
    let expectedFactor = 0; // expected share of the regular offer (regular = 1, each push halves)
    const found = [];
    for (let k = 0; k <= MAX_PUSH; k++) {
        const p = (variant === 'OLD' && k === 0 ? chanceFor(profile, TIER_OF_INDEX[stage]) : chanceAfter(variant, stage, profile, k)) / 100;
        const hit = pNot * p;
        found.push(hit);
        expectedFactor += hit * 0.5 ** k;
        pNot *= 1 - p;
    }
    return { pFoundTotal: 1 - pNot, expectedFactor, found };
}
const rows = [];
for (const profile of PROFILES) {
    for (const s of SCALE) {
        const row = { profile, stage: s.en, index: s.index };
        for (const v of ['OLD', 'A', 'B', 'C']) {
            row[v] = { push0: chanceAfter(v, s.index, profile, 0), push1: chanceAfter(v, s.index, profile, 1), push2: chanceAfter(v, s.index, profile, 2), push3: chanceAfter(v, s.index, profile, 3), ...outcome(v, s.index, profile) };
        }
        rows.push(row);
    }
}
// deviation of each variant from the four-tier behaviour after one and two pushes (only stages where the old ladder moves, i.e. scarce and harder)
const deviation = {};
for (const v of ['A', 'B', 'C']) {
    for (const k of [1, 2]) {
        const sel = rows.filter((r) => r.index >= 5 && r.index <= 9);
        const diffs = sel.map((r) => Math.abs(r[v][`push${k}`] - r.OLD[`push${k}`]));
        (deviation[v] ??= {})[`meanAbsDiffPush${k}`] = +(diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(1);
    }
    const sel = rows.filter((r) => r.index >= 5 && r.index <= 9);
    deviation[v].meanTotalFound = +(sel.reduce((a, r) => a + r[v].pFoundTotal, 0) / sel.length * 100).toFixed(1);
    deviation[v].meanExpectedFactor = +(sel.reduce((a, r) => a + r[v].expectedFactor, 0) / sel.length).toFixed(3);
}
{
    const sel = rows.filter((r) => r.index >= 5 && r.index <= 9);
    deviation.OLD = { meanTotalFound: +(sel.reduce((a, r) => a + r.OLD.pFoundTotal, 0) / sel.length * 100).toFixed(1), meanExpectedFactor: +(sel.reduce((a, r) => a + r.OLD.expectedFactor, 0) / sel.length).toFixed(3) };
}

// ---------------------------------------------------------------- stock (chapter 15)
/** Proposal: multiplier per stage on the base quantity of the profile (primitive/feudal 1, agrarian/shrine 1d10, hive/forge GM). null = unlimited, 'release' = SL only */
export const STOCK_MULTIPLIER = [null, null, 4, 3, 2, 1, 0.5, 0.5, 'one', 'one', 'release'];
const stockQty = (stage, base) => {
    const m = STOCK_MULTIPLIER[stage];
    if (m === null) return 'unbegrenzt';
    if (m === 'release') return 'SL-Freigabe';
    if (m === 'one') return 1;
    return Math.max(1, Math.ceil(base * m));
};
const OLD_TIER_MULT = { widespread: 2, scarce: 1, rare: 0.5, exotic: 'release' };
const oldQty = (stage, base) => {
    const m = OLD_TIER_MULT[TIER_OF_INDEX[stage]];
    return m === 'release' ? 'SL-Freigabe' : Math.ceil(base * m);
};
const stock = SCALE.map((s) => ({
    stage: s.en,
    index: s.index,
    multiplier: STOCK_MULTIPLIER[s.index],
    qtyBase1: stockQty(s.index, 1),
    qtyBase5: stockQty(s.index, 5),
    qtyBase10: stockQty(s.index, 10),
    oldQtyBase1: oldQty(s.index, 1),
    oldQtyBase5: oldQty(s.index, 5),
    oldQtyBase10: oldQty(s.index, 10),
}));

// ---------------------------------------------------------------- ammunition (chapter 6)
const ammo = SCALE.slice(0, 10).map((s) => ({ weapon: s.en, weaponIndex: s.index, weaponTier: TIER_OF_INDEX[s.index], ammo: SCALE[AMMO_FOR_WEAPON_INDEX[s.index]].en, ammoIndex: AMMO_FOR_WEAPON_INDEX[s.index], ammoTier: TIER_OF_INDEX[AMMO_FOR_WEAPON_INDEX[s.index]], steps: s.index - AMMO_FOR_WEAPON_INDEX[s.index] }));

writeFileSync(new URL('../../docs/availability-audit/simulations.json', import.meta.url), `${JSON.stringify({ note: 'Phase 1 simulations. Not active in the system.', variants: { A: '1 Stufe je Halbierung', B: '2 Stufen', C: '3 Stufen' }, deviation, sale: rows, stock, stockMultiplier: STOCK_MULTIPLIER, ammo, profileNames: PROFILE_DE }, null, 2)}\n`);
console.log('deviation', JSON.stringify(deviation, null, 1));
console.table(ammo);
console.table(stock);
const ex = rows.filter((r) => r.profile === 'hive' && r.index >= 5);
console.table(ex.map((r) => ({ stage: r.stage, old0: r.OLD.push0, old1: r.OLD.push1, A1: r.A.push1, B1: r.B.push1, C1: r.C.push1, old2: r.OLD.push2, A2: r.A.push2, B2: r.B.push2, C2: r.C.push2 })));
