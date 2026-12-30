/**
 * Disarm as an entry of the action list (sheet "Take an action" and the HUD list): a Full Action, its own Attack action, only with the talent.
 * It opens the melee attack dialog with the action Disarm chosen; the dialog books the Full Action (once) and rolls the opposed Weapon Skill test
 * (rules/action-offers.mjs, rolls/action-data.mjs). Nothing is booked here, so the action is never charged twice.
 */
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { notify } from '../tactical/texts.mjs';

export const hasDisarm = (actor) => hasTalent(talentsOf(actor?.items), 'Disarm');

export async function startDisarm(actor) {
    if (!hasDisarm(actor)) return false;
    const melee = actor.items.filter((i) => i.type === 'weapon' && i.system?.equipped && i.isMelee);
    if (!melee.length) return notify.warn('Disarm needs a wielded melee weapon.'), false;
    const { DHTargetedActionManager } = await import('../actions/targeted-action-manager.mjs');
    // one melee weapon: it is used; several: the dialog lists them (the ranged ones are not offered)
    await DHTargetedActionManager.performWeaponAttack(actor, null, melee.length === 1 ? melee[0] : null, { presetAction: 'Disarm', meleeOnly: true });
    return true;
}
