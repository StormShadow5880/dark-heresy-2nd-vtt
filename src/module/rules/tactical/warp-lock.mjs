/**
 * Warp Lock (Core Rulebook p. 133, v3 matrix), pure. Once per game SESSION the character annuls its own Psychic Phenomenon (a Perils of the Warp result included).
 * Price: 1d5 Energy damage to the head that ignores armour and Toughness Bonus. Until the start of its next turn it can neither use Focus Power nor sustain
 * other powers. The session is a number that only the GM changes (setting "Game session"); combat rounds never reset it.
 */
export function mayUse({ usedSession = null, session = 1 } = {}) {
    if (usedSession !== null && usedSession !== undefined && Number(usedSession) === Number(session)) return { ok: false, reason: 'Warp Lock was already used in this game session. Only the GM starts a new session.' };
    return { ok: true, reason: '' };
}
/** The lock on powers: set in round `flagRound`, over when the combatant's turn starts in a later round */
export const lockActive = ({ flagRound = null, round = 0 } = {}) => flagRound !== null && flagRound !== undefined && Number(round) >= 0 && Number.isFinite(Number(flagRound));
export const lockEnds = ({ flagRound = null, round = 0 } = {}) => lockActive({ flagRound, round }) && Number(round) > Number(flagRound);
