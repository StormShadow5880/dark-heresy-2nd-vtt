/**
 * Warp Instability (Core Rulebook p. 139, pure): a creature with this trait that takes damage and does not deal damage or Insanity to another creature
 * by the end of its next turn makes a Willpower test. A failure: 1 damage plus 1 for each degree of failure. Damage equal to (or above) the wounds of the
 * creature casts it back into the Warp (shown as a note, the creature is not removed by the system).
 * Daemonic Disruption (Enemies Beyond p. 60): a successful attack of such a creature against the talent's owner makes it test at once.
 * The system cannot see who dealt damage, so the end of the next turn asks the GM.
 */
export const TRAIT = 'Warp Instability';

export const hasWarpInstability = (traitNames = []) => traitNames.some((n) => /^warp instability$/i.test(String(n ?? '').trim()));

/** The watch over the creature: nothing -> 'hit' (took damage) -> 'begun' (its next turn started) -> asks at the end of that turn */
export function watchStep(state, event) {
    if (event === 'damage') return { state: state ?? 'hit', ask: false };
    if (event === 'turn-begin') return { state: state === 'hit' ? 'begun' : state ?? null, ask: false };
    if (event === 'turn-end') return state === 'begun' ? { state: null, ask: true } : { state: state ?? null, ask: false };
    return { state: state ?? null, ask: false };
}

/** The result of the test */
export function instabilityResult({ success = false, ruleDof = 0, wounds = 0 } = {}) {
    const damage = success ? 0 : 1 + Math.max(0, Math.trunc(Number(ruleDof)) || 0);
    const limit = Number(wounds) || 0;
    return { damage, banished: damage > 0 && limit > 0 && damage >= limit };
}
