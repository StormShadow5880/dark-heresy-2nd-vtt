import { hasTalent } from './talent-query.mjs';

/** Shooting into a melee: −20 to the attack, unless the shooter has the talent Target Selection (the talent states "without penalty"). */
export const INTO_MELEE_MALUS = -20;

export function shootIntoMeleeModifier({ chosen = false, talents = [] } = {}) {
    if (!chosen) return { malus: 0, note: '' };
    if (hasTalent(talents, 'Target Selection')) return { malus: 0, note: 'Target Selection: no penalty for shooting into a melee.' };
    return { malus: INTO_MELEE_MALUS, note: 'Shooting into a melee: −20.' };
}
