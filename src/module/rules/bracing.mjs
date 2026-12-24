/**
 * Bracing of Heavy weapons (DH2 core rulebook p. 144 and p. 219; Bulging Biceps p. 123), pure, no Foundry.
 *
 * A ranged weapon of class Heavy that is NOT supported gives -30 to Ballistic Skill tests and cannot fire Semi-Auto or Full Auto Burst.
 * It is supported when
 *  - the wielder braced it (Brace Heavy Weapon, a Half Action; moving ends it),
 *  - the wielder has the talent Bulging Biceps (removes the bracing requirement),
 *  - an armour that is worn counts as braced always (Auto-Stabilised, data op `braced` of the item), or
 *  - the weapon has active Suspensors.
 * Heavy (X) (rules/heavy.mjs) and a missing support are NEVER added: when the weapon is unsupported only the -30 counts.
 */
export const UNBRACED_PENALTY = -30;
export const AUTO_ACTIONS = Object.freeze(['Semi-Auto Burst', 'Full Auto Burst']);

/** A ranged weapon of class Heavy */
export const isHeavyClass = (weapon) => !!weapon && weapon.isRanged !== false && String(weapon.system?.class ?? '') === 'Heavy';

/** { heavyClass, supported, by } — by: 'braced' | 'autoBraced' | 'bulgingBiceps' | 'suspensors' | null */
export function support(weapon, { braced = false, autoBraced = false, bulgingBiceps = false, suspensors = false } = {}) {
    const heavyClass = isHeavyClass(weapon);
    if (!heavyClass) return { heavyClass: false, supported: true, by: null };
    const by = braced ? 'braced' : autoBraced ? 'autoBraced' : bulgingBiceps ? 'bulgingBiceps' : suspensors ? 'suspensors' : null;
    return { heavyClass: true, supported: !!by, by };
}

/** The unbraced penalty (0 when the weapon is not a Heavy-class weapon or is supported) */
export const penalty = (sup) => (sup.heavyClass && !sup.supported ? UNBRACED_PENALTY : 0);

/** Whether this fire mode is blocked (only an unsupported Heavy-class weapon is) */
export const blocksAction = (sup, action) => sup.heavyClass && !sup.supported && AUTO_ACTIONS.includes(action);

/**
 * Merge with a Heavy (X) status: an unsupported Heavy-class weapon takes only the -30, never both.
 * @returns the status with `unbraced: true`, state 'unbraced' and penalty -30; the status unchanged otherwise
 */
export function merge(status, sup) {
    if (!(sup.heavyClass && !sup.supported)) return { ...status, unbraced: false, support: sup.by };
    return { ...status, state: 'unbraced', penalty: UNBRACED_PENALTY, unbraced: true, support: null };
}

/** The brace state kept on the actor: the id of the weapon it braced (or ''). Valid only for that weapon, only while it is equipped. */
export const isBracedWith = (stored, weapon) => !!weapon && !!stored && stored === weapon.id && !!weapon.system?.equipped;
