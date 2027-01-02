/**
 * The result line of a roll dialog: which modifiers are really calculated, and the target number that comes out.
 * Same limits as the roll itself: the sum of all modifiers is at most +60 and at least -60.
 */
export const MODIFIER_LIMIT = 60;

export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '+0');

const LABELS = { bonus: 'Rating Bonus', focus: 'Focus', power: 'Power', difficulty: 'Difficulty', modifier: 'Modifier', 'target-size': 'Target size', aim: 'Aim', attack: 'Attack', weapon: 'Weapon', relation: 'Relationship' };
const labelOf = (key) => LABELS[key] ?? String(key).replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * @param base the base target (characteristic or skill)
 * @param modifiers { key: number|string }, anything that is not a whole number or is 0 is left out
 * @returns {{ lines: {label:string, value:number, text:string}[], sum:number, applied:number, capped:boolean, target:number, text:string }}
 */
export function summariseModifiers(base, modifiers = {}, sources = {}) {
    const lines = [];
    for (const [key, raw] of Object.entries(modifiers)) {
        const value = Number.parseInt(raw, 10);
        if (!Number.isFinite(value) || value === 0) continue;
        lines.push({ label: Object.hasOwn(sources, key) ? key : labelOf(key), value, text: signed(value) });
    }
    const sum = lines.reduce((a, l) => a + l.value, 0);
    const applied = Math.max(-MODIFIER_LIMIT, Math.min(MODIFIER_LIMIT, sum));
    const b = Number(base) || 0;
    const target = b + applied;
    const parts = [`${b}`, ...lines.map((l) => `${l.text} ${l.label}`)];
    return { lines, sum, applied, capped: applied !== sum, target, text: `${parts.join(' ')} = ${target}` };
}

/**
 * The result of a dialog as it is really rolled: the lines of the modifiers, the adjustment that other rules make (a penalty reduced by a weapon
 * modification: `modifierTotal` is the authoritative sum) and the target number. `modifierTotal` already respects the limit of ±60.
 */
export function resultSummary(base, modifiers = {}, modifierTotal = null, reductions = [], sources = {}) {
    const s = summariseModifiers(base, modifiers, sources);
    const lines = [...s.lines];
    let applied = s.applied;
    if (modifierTotal !== null && Number.isFinite(Number(modifierTotal)) && Number(modifierTotal) !== s.applied) {
        const delta = Number(modifierTotal) - s.applied;
        if (reductions.length && reductions.reduce((sum, line) => sum + line.value, 0) === delta) {
            for (const { label, value } of reductions) lines.push({ label, value, text: signed(value) });
        } else {
            // Legacy totals have no source. Never attribute a discrepancy to an item by guesswork.
            lines.push({ label: 'Other modifiers', value: delta, text: signed(delta) });
        }
        applied = Number(modifierTotal);
    }
    const b = Number(base) || 0;
    const target = b + applied;
    return { base: b, lines, applied, capped: s.capped, target, text: `${[`${b}`, ...lines.map((l) => `${l.text} ${l.label}`)].join(' ')} = ${target}` };
}

/** Build the weapon modifier snapshot without mutating remembered form values. */
export const isSuppressing = (action) => String(action).startsWith('Suppressing Fire');

export function attackModifiers({ action, modifiers, specialModifiers, weaponModifiers, rangeBonus, suppressionTraining }) {
    const result = { ...modifiers, ...specialModifiers, ...weaponModifiers, range: rangeBonus };
    if (!isSuppressing(action)) return result;
    result.attack = -20;
    // The area is selected before any victim is known.
    for (const key of ['target stunned', 'target size', 'target-size', 'hard target',
        'shooting into melee', 'double tap', 'outnumbering', 'unarmed vs armed']) delete result[key];
    if (suppressionTraining) result['weapon training missing'] = suppressionTraining;
    return result;
}

// DH2 p. 229, Ganging Up. Older forms saved a checkbox.
export function gangingUp(value) {
    if (value === true || Number(value) === 10) return 10;
    return Number(value) === 20 ? 20 : 0;
}
