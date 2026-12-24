/**
 * Permanent numeric effects of installed weapon modifications on the values of a weapon (pure). The stored weapon is never changed: the
 * original values stay on the item, these helpers give the value that counts while the modification is installed and switched on.
 * Source: DH2 core rulebook p. 162 (Compact); rounding of the halved clip size is NOT stated there and rounds up here (open decision).
 */
const has = (names, n) => (names ?? []).some((x) => String(x).trim().toLowerCase() === n);

/** Compact: weight, clip size and range halved, damage -1, penetration unchanged, -20 to find the hidden weapon (narrative) */
export const COMPACT = Object.freeze({ weightFactor: 0.5, damage: -1, penetration: 0, concealment: -20 });

/** `names` = the switched-on modifications of the weapon */
export const weightOf = (base, names) => (has(names, 'compact') ? (Number(base) || 0) * COMPACT.weightFactor : Number(base) || 0);
export const clipMaxOf = (base, names) => (has(names, 'compact') ? Math.ceil((Number(base) || 0) / 2) : Number(base) || 0);
export const rangeOf = (base, names) => (has(names, 'compact') ? Math.floor((Number(base) || 0) * 0.5) : Number(base) || 0);
export const damageModifierOf = (names) => (has(names, 'compact') ? COMPACT.damage : 0);
