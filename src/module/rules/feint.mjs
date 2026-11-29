/**
 * Feint and Defensive Stance as records of the combat (pure). Used only by the optional melee rules.
 *
 * Feint (stored text): "Opposed WS test; if character wins, his next Melee attack cannot be Evaded", the attack text: "The next melee Standard Attack
 * action against that same target during this turn cannot be Evaded". The system records a Feint only when its test WAS won against a target actor
 * (never assumed), for exactly this target, this combat, this round and this turn, and it is used up by the next melee Standard Attack against that target.
 * Without a combat or without a target actor nothing is recorded: the GM marks the attack on the card.
 */
export const FEINT_FLAG = 'feint';
export const STANCE_FLAG = 'defensiveStance';

export const feintRecord = ({ targetUuid, combatId, round, turn }) => ({ targetUuid, combatId, round, turn });

/** Does a recorded Feint cover THIS attack? (same target, same combat, same round and turn) */
export function feintApplies(record, { targetUuid, combatId, round, turn }) {
    return !!record && record.targetUuid === targetUuid && record.combatId === combatId && record.round === round && record.turn === turn;
}

/** Is it the kind of attack a Feint prepares? A melee WEAPON Standard Attack (by the real class and the action, not a name) */
export const feintAttack = ({ melee, action }) => !!melee && action === 'Standard Attack';

/** Defensive Stance counts for the round in which it was taken */
export const stanceRecord = (round) => ({ round });
export const stanceActive = (record, round) => !!record && record.round === round;
