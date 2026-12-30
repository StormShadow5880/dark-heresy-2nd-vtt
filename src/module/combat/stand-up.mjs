/** Stand Up (rules/stand-up.mjs): ends the Prone condition; costs a Half Action, nothing with Leap Up */
import { talentsOf } from '../rules/talent-query.mjs';
import { standUpCost } from '../rules/stand-up.mjs';
import { conditionsOf } from './condition-list.mjs';
import { guardAction } from './action-account.mjs';
import { chat, notify } from '../tactical/texts.mjs';

export const isProne = (actor) => !!actor && conditionsOf(actor).some((c) => c.id === 'prone');
export const standUpCostOf = (actor) => standUpCost(talentsOf(actor?.items));

export async function startStandUp(actor) {
    const prone = conditionsOf(actor).find((c) => c.id === 'prone');
    if (!prone) return notify.warn('Stand Up: the character is not Prone.'), false;
    const cost = standUpCostOf(actor);
    if (cost > 0 && !(await guardAction(actor, { name: 'Stand Up', cost }))) return false;
    await prone.effect.delete();
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Stand Up</h3><p>${foundry.utils.escapeHTML(`${actor.name} gets up${cost === 0 ? ' as a Free Action (Leap Up)' : ' (Half Action)'}.`)}</p></div>` });
    return true;
}
