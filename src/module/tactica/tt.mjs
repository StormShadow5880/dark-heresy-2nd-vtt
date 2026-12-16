/**
 * Tactica Imperialis: group budget (Threat Threshold) - pure, no Foundry.
 *
 * Rule basis: Dark Heresy 2, core rulebook (English), chapter XII, p. 382-383, table 12-1: factor by the average of the spent XP.
 * HOUSE RULES (Dark Maledictum extensions, not from the book): the percentage targets, the warning limits of the comparison
 * display, rounding of the final result, wave management and the creature estimate.
 */

/** Table 12-1: [lowest average of spent XP, factor] */
export const TT_TABLE = Object.freeze([
    [0, 4], [500, 5], [1000, 6], [1300, 7], [2300, 8], [4500, 10], [7000, 12],
    [10000, 14], [13500, 17], [17500, 20], [22000, 23], [27000, 27], [31000, 31], [36000, 35],
]);

/** HOUSE RULE: percentage goals of the Dark Maledictum mode */
export const DM_TARGETS = Object.freeze({ trivial: 30, light: 50, moderate: 75, balanced: 100, hard: 120, veryHard: 140, extreme: 160 });
export const DM_TARGET_KEYS = Object.freeze(Object.keys(DM_TARGETS));

/** HOUSE RULE: allowed corrections of the group strength (advantages / disadvantages of the characters) */
export const CIRCUMSTANCES = Object.freeze([-1, -0.5, 0, 0.5, 1]);

/** HOUSE RULE: limits of the comparison display against the unchanged group TT (percent of the group TT) */
export const DIFFICULTY_BANDS = Object.freeze([
    { key: 'trivial', below: 40 },
    { key: 'light', below: 65 },
    { key: 'moderate', below: 85 },
    { key: 'balanced', atMost: 105 },
    { key: 'hard', atMost: 125 },
    { key: 'veryHard', atMost: 150 },
    { key: 'extreme', atMost: Infinity },
]);

const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

/** Index of the table level for an (unrounded) average: the highest lower limit that is reached */
export function levelIndex(average) {
    const a = Number(average);
    if (!Number.isFinite(a)) return null;
    let index = 0;
    TT_TABLE.forEach(([from], i) => { if (a >= from) index = i; });
    return index;
}

/** Table factor for an average of spent XP (unrounded); null when there is no valid average */
export function factorFor(average) {
    const i = levelIndex(average);
    return i === null ? null : TT_TABLE[i][1];
}

/** Commercial rounding of a final result (half up) */
export const roundFinal = (v) => Math.floor(Number(v) + 0.5);

/**
 * The group: members are { id, name, xp, manualXp }. The same id counts once (several tokens of one character).
 * xp = spent XP of the sheet (null/undefined = missing, 0 is a real value); manualXp overrides it for the planner only.
 * @returns {{count, members, missing: string[], complete: boolean, totalXp, average, level, factor, tt, status}}
 */
export function summarizeGroup(list) {
    const seen = new Map();
    for (const m of list ?? []) {
        if (!m || m.id === undefined || m.id === null || seen.has(m.id)) continue;
        const manual = isNum(m.manualXp) ? Number(m.manualXp) : null;
        const sheet = isNum(m.xp) ? Number(m.xp) : null;
        const xp = manual !== null ? manual : sheet;
        seen.set(m.id, { id: m.id, name: m.name ?? '', xp: xp !== null && xp >= 0 ? xp : null, sheetXp: sheet, manual: manual !== null });
    }
    const members = [...seen.values()];
    const missing = members.filter((m) => m.xp === null).map((m) => m.name || String(m.id));
    const count = members.length;
    const complete = count > 0 && missing.length === 0;
    if (!complete) return { count, members, missing, complete: false, totalXp: null, average: null, level: null, factor: null, tt: null, status: count === 0 ? 'empty' : 'missing-xp' };
    const totalXp = members.reduce((s, m) => s + m.xp, 0);
    const average = totalXp / count;
    const level = levelIndex(average);
    const factor = TT_TABLE[level][1];
    return { count, members, missing, complete: true, totalXp, average, level, factor, tt: factor * count, status: 'ok' };
}

/**
 * The goal of the encounter. Two alternative modes, never both:
 * - { mode: 'dh2', step: -1|0|1 }: table level lower / normal / higher; goal = factor of that level x (PCs + circumstances)
 * - { mode: 'dm', percent: n }: goal = group TT x percent / 100 + base factor x circumstances
 * Only the final result is rounded. A goal of 0 or less is an invalid combination (nothing is divided by it).
 */
export function targetFor(group, goal, circumstances = 0) {
    if (!group?.complete) return { valid: false, reason: group?.status ?? 'empty', target: null };
    const circ = isNum(circumstances) ? Number(circumstances) : 0;
    let raw;
    let factor = group.factor;
    let step = 0;
    if (goal?.mode === 'dh2') {
        step = [-1, 0, 1].includes(Number(goal.step)) ? Number(goal.step) : 0;
        const idx = group.level + step;
        if (idx < 0 || idx >= TT_TABLE.length) return { valid: false, reason: 'table-end', target: null, mode: 'dh2', step };
        factor = TT_TABLE[idx][1];
        raw = factor * (group.count + circ);
    } else {
        const percent = Number(goal?.percent);
        if (!(percent > 0)) return { valid: false, reason: 'percent', target: null, mode: 'dm' };
        raw = (group.tt * percent) / 100 + group.factor * circ;
    }
    const target = roundFinal(raw);
    if (!(target > 0)) return { valid: false, reason: 'non-positive', target, raw, mode: goal?.mode ?? 'dm' };
    return { valid: true, target, raw, factor, step, mode: goal?.mode === 'dh2' ? 'dh2' : 'dm', circumstances: circ };
}

/** Which steps of the DH2 mode are possible for this group (a step beyond the ends of the table is not) */
export function dh2StepsAvailable(group) {
    return [-1, 0, 1].map((step) => ({ step, allowed: !!group?.complete && group.level + step >= 0 && group.level + step < TT_TABLE.length, factor: group?.complete && TT_TABLE[group.level + step] ? TT_TABLE[group.level + step][1] : null }));
}

/** Key of the comparison display from the real percentage of the group TT (unrounded values) */
export function difficultyOf(percent) {
    const p = Number(percent);
    if (!Number.isFinite(p)) return null;
    for (const b of DIFFICULTY_BANDS) {
        if (b.below !== undefined ? p < b.below : p <= b.atMost) return b.key;
    }
    return 'extreme';
}

/**
 * Budget figures of an encounter: goal, spent points, rest, over-budget points, utilisation (of the chosen goal) and the real
 * difficulty (of the unchanged group TT). Missing values stay missing: `complete` is false when a value is unrated.
 */
export function budgetOf(group, goal, circumstances, spent) {
    const t = targetFor(group, goal, circumstances);
    const out = { target: t, spent, groupTT: group?.tt ?? null, rest: null, over: 0, utilisation: null, ttPercent: null, difficulty: null, reliable: false };
    if (!t.valid) return out;
    const known = Number(spent?.known) || 0;
    out.rest = t.target - known;
    out.over = Math.max(0, known - t.target);
    out.utilisation = (known / t.target) * 100;
    out.ttPercent = group.tt > 0 ? (known / group.tt) * 100 : null;
    out.reliable = !(spent?.unrated > 0);
    out.difficulty = out.reliable && out.ttPercent !== null ? difficultyOf(out.ttPercent) : null;
    return out;
}
