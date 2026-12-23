/**
 * Manacles (Imperium Maledictum p. 149) as bonds (pure).
 * One pair of manacles is one bond: it holds the hands OR the feet of ONE target. The bond lives on the manacles item (the binder owns it, so the
 * binder or the GM can open it; a target player could not write to someone else's item) and the target's sheet derives its bonds from the items
 * that name it. When the item is deleted, given away or destroyed the bond is gone or travels with it: no stale state at the target.
 * Rules shown, not guessed: bound limbs are unusable; opening with the key or code is free; otherwise Dexterity (Lock Picking), Athletics (Might)
 * or Tech (Security) at -30, a self-liberation with disadvantage (no DH2 equivalent: the GM applies it); 10 damage destroy the manacles, 9 do not.
 */
export const BOND_FLAG = 'bond';
export const LIMBS = Object.freeze(['hands', 'feet']);
export const DESTROY_AT = 10;
export const ESCAPE_MODIFIER = -30;
/** IM test -> DH2 skill of the sheet */
export const ESCAPES = Object.freeze([
    { id: 'lockpick', label: 'Dexterity (Lock Picking)', skill: 'security' },
    { id: 'might', label: 'Athletics (Might)', skill: 'athletics' },
    { id: 'security', label: 'Tech (Security)', skill: 'security' },
]);

const whole = (n) => Math.max(0, Math.trunc(Number(n)) || 0);

/**
 * Can the manacles bind this limb of this target? `other`: the bonds that already sit on the target (from other manacles).
 * `helpless`: the binder confirms that the target does not resist (stunned, incapacitated, unconscious).
 */
export function canBind({ bond = null, limb, helpless = false, other = [], targetUuid = null } = {}) {
    if (bond?.limb) return { ok: false, reason: 'These manacles already hold somebody.' };
    if (!LIMBS.includes(limb)) return { ok: false, reason: 'Hands or feet.' };
    if (!targetUuid) return { ok: false, reason: 'No target.' };
    if (!helpless) return { ok: false, reason: 'The target must not resist (stunned, incapacitated or unconscious).' };
    if (other.some((b) => b.limb === limb)) return { ok: false, reason: `The ${limb} of the target are already bound.` };
    return { ok: true, reason: '' };
}

export const bondOf = ({ limb, targetUuid, targetName = '', by = '', at = 0 }) => ({ limb, targetUuid, targetName, by, at, damage: 0 });

/** Damage to the manacles: 10 destroy them; the sum is kept (9 and then 1 more destroys) */
export function damageManacles(bond, amount) {
    const n = whole(amount);
    if (!bond?.limb || n < 1) return { bond, destroyed: false, changed: false };
    const damage = whole(bond.damage) + n;
    return { bond: { ...bond, damage }, destroyed: damage >= DESTROY_AT, changed: true };
}

/** All bonds that name this target. `items`: [{ uuid, name, bond }] of every manacles item that is around */
export const bondsOn = (items, targetUuid) => items.filter((i) => i.bond?.targetUuid === targetUuid && i.bond?.limb).map((i) => ({ itemUuid: i.uuid, limb: i.bond.limb, by: i.bond.by, damage: whole(i.bond.damage) }));

export const isManacles = (name) => String(name ?? '').trim().toLowerCase() === 'manacles';
