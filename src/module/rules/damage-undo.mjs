/**
 * Taking back an applied hit (pure). The stored change of the hit (wounds lost, critical damage taken, Fatigue taken) is given back
 * RELATIVE to the character as it is now, never as the old absolute values: a healing or a second hit that came in between stays.
 * Data model: `wounds.value` are the remaining wounds (up to `wounds.max`), `wounds.critical` and `fatigue.value` count up.
 */

/** The change of one applied result: { wounds, critical, fatigue } (whole numbers, never negative) */
export function deltaOf(result) {
    const n = (v) => Math.max(0, Math.trunc(Number(v)) || 0);
    return { wounds: n(result?.damage ?? result?.wounds), critical: n(result?.critical), fatigue: n(result?.fatigue) };
}

export const hasDelta = (d) => !!d && (d.wounds > 0 || d.critical > 0 || d.fatigue > 0);

/** Can this row be taken back: it was applied, has something to give back and was not taken back before */
export function canUndoRow(row) {
    return row?.state === 'done' && !row.undone && hasDelta(deltaOf(row.result));
}

/**
 * The values to store after the hit is taken back.
 * @param current { wounds: {value, max, critical}, fatigue: {value} } as it is now
 * @returns {{ 'system.wounds.value': number, 'system.wounds.critical': number, 'system.fatigue.value': number }}
 */
export function undoPatch(current, delta) {
    const max = Number(current?.wounds?.max);
    const value = Number(current?.wounds?.value) || 0;
    const wounds = value + delta.wounds;
    return {
        'system.wounds.value': Number.isFinite(max) && max > 0 ? Math.min(max, wounds) : wounds,
        'system.wounds.critical': Math.max(0, (Number(current?.wounds?.critical) || 0) - delta.critical),
        'system.fatigue.value': Math.max(0, (Number(current?.fatigue?.value) || 0) - delta.fatigue),
    };
}

/** The line of the confirmation: what is given back */
export function undoText(delta) {
    const parts = [];
    if (delta.wounds) parts.push(`${delta.wounds} wound${delta.wounds === 1 ? '' : 's'}`);
    if (delta.critical) parts.push(`${delta.critical} critical damage`);
    if (delta.fatigue) parts.push(`${delta.fatigue} Fatigue`);
    return parts.join(', ') || 'nothing';
}

/** May this user take the hit back: the GM, or an owner of the character that was hit */
export function mayUndo({ isGM, isOwner }) {
    return !!isGM || !!isOwner;
}
