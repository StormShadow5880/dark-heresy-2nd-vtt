/** Hard Target on the combatant (Foundry side of rules/defence-offers.mjs): remembered after a Run or a Charge */
import { SYSTEM_ID } from '../system-id.mjs';
import { combatantOfActor } from './action-account.mjs';
import { hardTargetActive, hardTargetRecord, isHardTargetAction } from '../rules/defence-offers.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';

export const HARD_TARGET_FLAG = 'hardTarget';

/** After a booked Run or Charge: a character with Hard Target remembers it (no talent, no record) */
export async function noteMovementAction(actor, name) {
    if (!isHardTargetAction(name) || !hasTalent(talentsOf(actor?.items), 'Hard Target')) return false;
    const combat = game.combat;
    const combatant = combatantOfActor(actor, combat);
    if (!combat || !combatant) return false;
    await combatant.setFlag(SYSTEM_ID, HARD_TARGET_FLAG, hardTargetRecord({ round: combat.round, turnIndex: combat.turns.findIndex((c) => c.id === combatant.id) }));
    return true;
}

export function hardTargetOn(actor) {
    const combat = game.combat;
    const combatant = combatantOfActor(actor, combat);
    if (!combat || !combatant) return false;
    return hardTargetActive({ record: combatant.getFlag(SYSTEM_ID, HARD_TARGET_FLAG), round: combat.round, turn: combat.turn });
}
