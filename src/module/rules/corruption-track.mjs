/**
 * The Corruption Track (Core Rulebook p. 290, Table 8-14) and the tests it causes (pure).
 *  - every 10 Corruption points gained: a Willpower test (Malignancy), modified by the track at that value; a failure rolls on Table 8-15
 *  - every 30 Corruption points: a test against two characteristics of the character's choice (never the same ones twice), both must pass,
 *    a failure of either means ONE mutation (Table 8-16)
 *  - 100: Damned, the character is out of play (nothing is removed by the system)
 * The printed track puts the first mutation at 31; the text says every 30. The project follows the text for WHEN and the table for the modifier.
 * A skipped threshold is not lost: every one that was crossed is its own open test, Malignancy before Mutation, in the order of the values.
 */
import { hasTalent } from './talent-query.mjs';

export const TRACK = [
    { id: 'uncorrupted', from: 0, to: 0, en: 'Uncorrupted', malignancy: null, color: '#e8e0c8' },
    { id: 'tainted', from: 1, to: 30, en: 'Tainted', malignancy: 0, color: '#c9a227' },
    { id: 'soiled', from: 31, to: 60, en: 'Soiled', malignancy: -10, color: '#d2691e' },
    { id: 'debased', from: 61, to: 90, en: 'Debased', malignancy: -20, color: '#8b1a1a' },
    { id: 'profane', from: 91, to: 99, en: 'Profane', malignancy: -30, color: '#7b3fa0' },
    { id: 'damned', from: 100, to: Infinity, en: 'Damned', malignancy: null, color: '#4a0a0a' },
];

export const MUTATION_CHARACTERISTICS = ['weaponSkill', 'ballisticSkill', 'strength', 'toughness', 'agility', 'intelligence', 'perception', 'willpower', 'fellowship'];

const whole = (v) => Math.max(0, Math.trunc(Number(v)) || 0);

export const trackOf = (cp) => TRACK.find((t) => whole(cp) >= t.from && whole(cp) <= t.to) ?? TRACK[0];

/** The modifier of the Willpower test at this value of the track (null: no test) */
export const malignancyModifier = (cp) => trackOf(cp).malignancy;

/** The Corruption Bonus (tens digit) */
export const corruptionBonus = (cp) => Math.floor(whole(cp) / 10);

/** Next Malignancy test and next Mutation test above this value */
export const nextThresholds = (cp) => ({ malignancy: (Math.floor(whole(cp) / 10) + 1) * 10, mutation: (Math.floor(whole(cp) / 30) + 1) * 30 });

/** The tests of the values in (from, to], in order; Damned at 100 ends them */
export function thresholdsBetween(from, to) {
    const a = whole(from);
    const b = whole(to);
    const out = [];
    for (let cp = (Math.floor(a / 10) + 1) * 10; cp <= b; cp += 10) {
        if (cp >= 100) { out.push({ id: 'damned', cp: 100, kind: 'damned', modifier: null }); break; }
        out.push({ id: `${cp}:malignancy`, cp, kind: 'malignancy', modifier: malignancyModifier(cp) });
        if (cp % 30 === 0) out.push({ id: `${cp}:mutation`, cp, kind: 'mutation', modifier: 0 });
    }
    return out;
}

export const emptyTrack = (cp = 0) => ({ high: whole(cp), queue: [], used: [], damned: false });

/** The state after the value changed: new open tests only for values above everything that was reached before (a fall and a rise do not repeat them) */
export function advance(state, to) {
    const s = state ? { ...emptyTrack(0), ...state, queue: [...(state.queue ?? [])], used: [...(state.used ?? [])] } : emptyTrack(0);
    const n = whole(to);
    if (n <= s.high) return { state: s, added: [] };
    const found = thresholdsBetween(s.high, n).filter((t) => !s.queue.some((q) => q.id === t.id) && !(t.kind === 'damned' && s.damned));
    s.high = n;
    if (found.some((t) => t.kind === 'damned')) s.damned = true;
    s.queue.push(...found.filter((t) => t.kind !== 'damned'));
    return { state: s, added: found };
}

/** The characteristics that can still be chosen */
export const freeCharacteristics = (used = []) => MUTATION_CHARACTERISTICS.filter((k) => !used.includes(k));

/** Checks the choice of two characteristics: two different, free ones */
export function checkChoice(choice = [], used = []) {
    const [a, b] = choice;
    if (!a || !b || a === b) return { ok: false, reason: 'Choose two different characteristics.' };
    if (![a, b].every((k) => MUTATION_CHARACTERISTICS.includes(k))) return { ok: false, reason: 'That is not a characteristic that can mutate.' };
    if ([a, b].some((k) => used.includes(k))) return { ok: false, reason: 'A characteristic that was used before cannot be chosen again.' };
    return { ok: true, reason: '' };
}

/** Either test failed: one mutation (two failures are still one) */
export const mutationHappens = (successA, successB) => !(successA && successB);

/** Dark Soul: the mutation test is passed, nothing is chosen or used up; a Malignancy comes (no test) and 1d10 Corruption */
export const darkSoulAvailable = (talents) => hasTalent(talents, 'Dark Soul');

/** The entry of a roll that the character does not have yet; `owned` are lower-case names. Gives up (null) when nothing new is left. */
export function drawNew(entries, owned, roll) {
    const have = new Set(owned.map((n) => String(n).toLowerCase()));
    const free = entries.filter((e) => !have.has(String(e.name).toLowerCase()));
    if (!free.length) return { entry: null, rolls: [] };
    const rolls = [];
    for (let i = 0; i < 500; i++) {
        const n = roll();
        rolls.push(n);
        const hit = entries.find((e) => n >= Number(e.min) && n <= Number(e.max));
        if (hit && !have.has(String(hit.name).toLowerCase())) return { entry: hit, rolls };
    }
    // the table has gaps near the free entries: the first free one
    return { entry: free[0], rolls };
}
