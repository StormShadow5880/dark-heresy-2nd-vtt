/**
 * Thunder Charge, the step before the Charge (rules/action-offers.mjs): the enemies in the way are the targeted tokens; each one makes an opposed Strength test
 * against the charger, the loser (charger or blocker) is Prone. The Charge on the original target is then made as usual (it books itself). A draw is left to the GM.
 */
import { thunderChargeResult } from '../rules/action-offers.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { L, chat, notify } from '../tactical/texts.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
export const hasThunderCharge = (actor) => hasTalent(talentsOf(actor?.items), 'Thunder Charge');

export async function startThunderCharge(actor) {
    if (!hasThunderCharge(actor)) return false;
    const blockers = [...game.user.targets].filter((t) => t.actor && t.actor !== actor);
    if (!blockers.length) return notify.warn('Thunder Charge: target the enemies in your way first.'), false;
    const strength = Number(actor.characteristics?.strength?.total);
    if (!Number.isFinite(strength)) return notify.warn('Thunder Charge: no Strength found.'), false;
    const { addCondition } = await import('./conditions.mjs');
    const bonus = (a) => Number(a.characteristics?.strength?.bonus) || 0;
    const lines = [];
    for (const token of blockers) {
        const a = await actor.rollCheck(strength);
        const b = await token.actor.rollCheck(Number(token.actor.characteristics?.strength?.total) || 0);
        const r = thunderChargeResult(
            { success: a.success, ruleDos: a.ruleDos, bonus: bonus(actor), roll: a.roll.total },
            { success: b.success, ruleDos: b.ruleDos, bonus: bonus(token.actor), roll: b.roll.total },
        );
        const nums = `${actor.name} ${a.roll.total} / ${strength}, ${token.name} ${b.roll.total} / ${token.actor.characteristics?.strength?.total}`;
        if (r.needsGm) lines.push(`${token.name}: no result (${nums}). The GM decides.`);
        else {
            const loser = r.loser === 'blocker' ? token.actor : actor;
            await addCondition(loser, { id: 'prone', source: { kind: 'thunder-charge', label: actor.name } });
            lines.push(`${token.name}: ${loser === actor ? `${actor.name} is stopped and falls` : `${token.name} is thrown down`} (${nums}).`);
        }
    }
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Thunder Charge</h3>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}<p class="dh-note">${esc('Now make the Charge against the original target.')}</p></div>` });
    return true;
}
export { L };
