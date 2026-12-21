/**
 * Loot damage table (HOUSE RULE of Dark Maledictum, not in the core book). The ONE place of the probabilities (pure, tested).
 * One D100 per item (or per original stack): 1..intact = intact, up to damaged = damaged, the rest = destroyed.
 * The cause is the SPECIFIC weapon kind (structured data of the weapon: `system.type`, specials, class), never a translated name.
 */
export const CAUSES = Object.freeze(['poison', 'mental', 'melee', 'projectile', 'laser', 'chain', 'bolt', 'flame', 'explosion', 'plasma', 'melter']);

/** [highest roll that stays intact, highest roll that is only damaged] */
export const DAMAGE_TABLE = Object.freeze({
    poison: [100, 100],
    mental: [100, 100],
    melee: [80, 95],
    projectile: [75, 95],
    laser: [70, 95],
    chain: [60, 90],
    bolt: [50, 85],
    flame: [40, 80],
    explosion: [30, 75],
    plasma: [25, 70],
    melter: [10, 40],
});

export const isCause = (c) => CAUSES.includes(c);
/** Causes that never damage anything */
export const HARMLESS = Object.freeze(['poison', 'mental']);

/** The three ranges of a cause for the tooltip: { intact: [1, a], damaged: [a+1, b] | null, destroyed: [b+1, 100] | null } */
export function rangesOf(cause) {
    const row = DAMAGE_TABLE[cause];
    if (!row) return null;
    const [a, b] = row;
    return { intact: [1, a], damaged: b > a ? [a + 1, b] : null, destroyed: b < 100 ? [b + 1, 100] : null };
}

/** The state a D100 roll gives for a cause (null: unknown cause or an invalid roll) */
export function classifyRoll(cause, roll) {
    const row = DAMAGE_TABLE[cause];
    const n = Number(roll);
    if (!row || !Number.isInteger(n) || n < 1 || n > 100) return null;
    if (n <= row[0]) return 'intact';
    if (n <= row[1]) return 'damaged';
    return 'destroyed';
}

/* ---------------------------------- cause of a weapon ---------------------------------- */

/** weapon `system.type` (lower case) -> cause. The specific kind beats the generic damage type (Boltgun with Explosive damage is a bolter). */
const TYPE_CAUSE = Object.freeze({
    bolt: 'bolt', las: 'laser', laser: 'laser', plasma: 'plasma', melta: 'melter', melter: 'melter', chain: 'chain', flame: 'flame',
    'solid projectile': 'projectile', projectile: 'projectile',
    'low-tech': 'melee', power: 'melee', shock: 'melee', primitive: 'melee',
    explosives: 'explosion', 'grenades/missiles': 'explosion', grenade: 'explosion', missile: 'explosion',
});

/** Specials that make an attack an area attack (the whole carried gear is at risk). `scatter` is NOT one: it is a spread of shots on one target. */
export const AREA_SPECIALS = Object.freeze(['blast', 'flame', 'spray']);

const lc = (v) => String(v ?? '').trim().toLowerCase();

/** Names of the enabled specials of a weapon: from nested attackSpecial items or from the old `system.special` map */
export function specialsOf(weapon) {
    const out = new Map();
    const nested = weapon?.flags?.['dark-heresy-2nd']?.nested ?? weapon?.items ?? [];
    for (const n of [...nested]) {
        if (n?.type !== 'attackSpecial') continue;
        if (n.system?.hasLevel ? Number(n.system?.level) > 0 : n.system?.enabled !== false) out.set(lc(n.name), Number(n.system?.level) || 1);
    }
    for (const [k, v] of Object.entries(weapon?.system?.special ?? {})) if (v) out.set(lc(k), Number(v) || 1);
    return out;
}

/**
 * The cause of a hit by a weapon. Order: flame / melta specials, then the weapon type, then the class (melee), else null (the GM decides).
 * @param weapon item data (toObject()) or an Item
 * @returns {{ cause: string|null, area: boolean, source: 'special'|'type'|'class'|null }}
 */
export function causeOfWeapon(weapon) {
    if (!weapon) return { cause: null, area: false, source: null };
    const sp = specialsOf(weapon);
    const area = AREA_SPECIALS.some((s) => (sp.get(s) ?? 0) > 0);
    if (sp.has('flame')) return { cause: 'flame', area, source: 'special' };
    if (sp.has('melta')) return { cause: 'melter', area, source: 'special' };
    const byType = TYPE_CAUSE[lc(weapon.system?.type)];
    if (byType) return { cause: byType, area, source: 'type' };
    if (lc(weapon.system?.class) === 'melee') return { cause: 'melee', area, source: 'class' };
    return { cause: null, area, source: null };
}
