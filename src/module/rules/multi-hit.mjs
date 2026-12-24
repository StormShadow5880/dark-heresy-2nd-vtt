/**
 * Several hits from one melee attack roll (pure). Swift Attack gives one additional hit per two degrees of success, Lightning Attack one per
 * degree; in melee the total number of hits cannot exceed the Weapon Skill Bonus of the attacker (ranged fire is limited by the rate of fire,
 * see rolls/action-data.mjs). Hits above the cap are lost, never moved to another attack.
 */
export const MELEE_MULTI_ACTIONS = Object.freeze(['Swift Attack', 'Lightning Attack']);

/** Additional hits before any cap */
export function additionalHits(action, ruleDos) {
    const dos = Math.max(0, Math.trunc(Number(ruleDos)) || 0);
    if (dos < 1) return 0;
    if (action === 'Swift Attack') return Math.floor((dos - 1) / 2);
    if (action === 'Lightning Attack') return dos - 1;
    return 0;
}

/**
 * The additional hits after the Weapon Skill Bonus cap of a melee attack.
 * @returns {{ additional, capped, max }} max = the most hits in total (null = no cap applies)
 */
export function meleeCap(action, additional, wsBonus) {
    if (!MELEE_MULTI_ACTIONS.includes(action)) return { additional, capped: false, max: null };
    const bonus = Math.trunc(Number(wsBonus));
    if (!Number.isFinite(bonus)) return { additional, capped: false, max: null };
    const max = Math.max(1, bonus);
    const allowed = Math.min(additional, max - 1);
    return { additional: allowed, capped: allowed < additional, max };
}
