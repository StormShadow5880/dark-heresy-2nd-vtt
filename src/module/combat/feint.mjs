/** Feint and Defensive Stance on the combatant (Foundry side of rules/feint.mjs). Used only by the optional melee rules. */
import { SYSTEM_ID } from '../system-id.mjs';
import { combatantOfActor } from './action-account.mjs';
import { FEINT_FLAG, STANCE_FLAG, feintApplies, feintRecord, stanceActive, stanceRecord } from '../rules/feint.mjs';

const context = (combat) => ({ combatId: combat?.id, round: combat?.round, turn: combat?.turn });

/** A Feint was WON against this target: remember it for the next melee Standard Attack of this turn */
export async function recordFeint(attacker, target) {
    const combat = game.combat;
    const combatant = combatantOfActor(attacker, combat);
    if (!combat || !combatant || !target?.uuid) return false;
    await combatant.setFlag(SYSTEM_ID, FEINT_FLAG, feintRecord({ targetUuid: target.uuid, ...context(combat) }));
    return true;
}

/** The attack takes the Feint (if it covers it): used up, also when the attack fails. Returns true when the attack follows a Feint. */
export async function consumeFeint(attacker, target) {
    const combat = game.combat;
    const combatant = combatantOfActor(attacker, combat);
    const record = combatant?.getFlag(SYSTEM_ID, FEINT_FLAG);
    if (!record) return false;
    const applies = feintApplies(record, { targetUuid: target?.uuid, ...context(combat) });
    // a Feint of another target or turn is stale: it is used up by this attack only when it covers it, and removed when it is out of date
    if (applies || record.round !== combat?.round || record.turn !== combat?.turn) await combatant.unsetFlag(SYSTEM_ID, FEINT_FLAG);
    return applies;
}

export async function recordStance(actor) {
    const combat = game.combat;
    const combatant = combatantOfActor(actor, combat);
    if (combat && combatant) await combatant.setFlag(SYSTEM_ID, STANCE_FLAG, stanceRecord(combat.round));
}

export function inStance(actor) {
    const combat = game.combat;
    const combatant = combatantOfActor(actor, combat);
    return !!combat && !!combatant && stanceActive(combatant.getFlag(SYSTEM_ID, STANCE_FLAG), combat.round);
}
