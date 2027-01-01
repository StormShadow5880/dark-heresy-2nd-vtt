/**
 * Test offers of traits and talents that start their own roll (pure).
 *  - Soul Bound: the Perils of the Warp roll gets one extra d10 that may replace the tens OR the units digit of the d100 (no full re-roll); 0 and 0 is 100.
 *  - Fear (X): the Willpower test of the viewer is -10 per level above 1 (Fear 1 = +0, 2 = -10, 3 = -20, 4 = -30); on a failure the Fear table is rolled
 *    with +10 for every degree of failure after the first (the table's own text).
 *  - Flash of Insight: one Fate Point for a clue; the clue itself comes from the GM.
 */
import { traitLevel } from './tactical/daemonic.mjs';

const hasTraitNamed = (items, name) => (items ?? []).some((i) => i.type === 'trait' && String(i.name ?? '').toLowerCase().replace(/\(.*\)\s*$/, '').trim() === name.toLowerCase());
export const hasSoulBound = (items) => hasTraitNamed(items, 'Soul Bound');

const wrap = (n) => (n === 0 ? 100 : n);
/** The d100 with one digit swapped for the extra d10 (10 counts as 0). @returns [{ id, label, roll }] without duplicates */
export function soulBoundOptions(roll, extra) {
    const r = Math.trunc(Number(roll)) % 100;
    const e = Math.trunc(Number(extra)) % 10;
    const tens = Math.floor(r / 10);
    const units = r % 10;
    const all = [
        { id: 'keep', label: 'Keep the roll', roll: wrap(r) },
        { id: 'tens', label: `Extra die ${e} as tens digit`, roll: wrap(e * 10 + units) },
        { id: 'units', label: `Extra die ${e} as units digit`, roll: wrap(tens * 10 + e) },
    ];
    return all.filter((o, i) => all.findIndex((x) => x.roll === o.roll) === i);
}

export const fearModifier = (level) => (-10 * Math.max(0, (Math.trunc(Number(level)) || 1) - 1)) || 0;
/** The strongest Fear (X) of the creatures: { level, name } or null */
export function strongestFear(creatures = []) {
    const best = creatures.map((c) => ({ name: c.name, level: traitLevel((c.traits ?? []).map((t) => ({ name: t.name, level: t.level })), 'Fear') })).filter((c) => c.level > 0).sort((a, b) => b.level - a.level)[0];
    return best ?? null;
}
/** +10 per degree of failure after the first, the table roll */
export const fearTableBonus = (ruleDof) => 10 * Math.max(0, (Number(ruleDof) || 0) - 1);

export function flashOfInsightStart({ hasTalent = false, fate = 0 } = {}) {
    if (!hasTalent) return { ok: false, reason: 'no Flash of Insight' };
    if (Number(fate) < 1) return { ok: false, reason: 'no Fate Point left' };
    return { ok: true, reason: '' };
}

/** Jaded (Core Rulebook p. 128): the texts of the Fear dialog; the player answers, the GM decides, nothing is classified by the creature type */
export const JADED_TEXT = 'Jaded – Mundane horrors (death, mutilation, bloodshed, and xenos abominations that count as mundane) cause neither Fear tests nor Insanity Points. Daemons, Warp manifestations and other supernatural horrors remain effective. Xenos are no general exception: the player says whether this horror is mundane, the Game Master decides.';
export const JADED_SKIP = 'Ordinary horror – skip the test';
export const JADED_TEST = 'Supernatural horror – make the test';
