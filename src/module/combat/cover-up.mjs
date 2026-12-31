/**
 * Cover-Up (rules/subtlety.mjs): the character spends points of Influence voluntarily, the warband gains 1d5 Subtlety per point. Booked only after the
 * GM approves; nothing is spent when Subtlety is already 100. The player never learns the value or the dice (the result goes to the GMs only).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { coverUpFormula, coverUpStatus } from '../rules/subtlety.mjs';
import { isExecutor } from '../actions/gm-executor.mjs';
import { applyInfluenceLoss } from '../actions/origin-actions.mjs';
import { changeSubtlety, subtletyState } from '../actions/subtlety-store.mjs';
import { chat, notify } from '../tactical/texts.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
export const hasCoverUp = (actor) => hasTalent(talentsOf(actor?.items), 'Cover-Up');
const influenceOf = (actor) => Number(actor?.system?.characteristics?.influence?.total ?? actor?.system?.characteristics?.influence?.value ?? 0) || 0;

/** The player asks: how many points of Influence */
export async function startCoverUp(actor) {
    const max = influenceOf(actor);
    const points = await foundry.applications.api.DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'], window: { title: 'Cover-Up' }, rejectClose: false, modal: false,
        content: `<p>Spend points of Influence (you have ${max}) to cover the warband's tracks. Each point gives 1d5 Subtlety. The GM has to approve it.</p><label>Points <input type="number" name="points" min="1" max="${max}" value="1" step="1"></label>`,
        ok: { label: 'Ask the GM', callback: (event, button) => Number(button.form.elements.points.value) },
    });
    if (!points) return false;
    if (points < 1 || points > max) return notify.warn('Cover-Up: not enough Influence.'), false;
    const request = { type: 'cover-up', actorUuid: actor.uuid, points, requestId: foundry.utils.randomID(10), userId: game.user.id };
    if (isExecutor()) await approve(request);
    else if (game.users.activeGM) game.socket.emit(SOCKET, request);
    else return notify.warn('No GM is here to approve the Cover-Up.'), false;
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Cover-Up</h3><p>${esc(`${actor.name} offers ${points} point${points === 1 ? '' : 's'} of Influence to cover the warband's tracks. The GM decides.`)}</p></div>` });
    return true;
}

/** GM client: the approval, then the booking (Influence with source 'voluntary', then Subtlety), once per request */
async function approve({ actorUuid, points, requestId }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return;
    const state = subtletyState();
    const status = coverUpStatus({ talents: talentsOf(actor.items), points, influence: influenceOf(actor), subtlety: state?.value ?? 0 });
    const gmNote = (html) => ChatMessage.create({ whisper: game.users.filter((u) => u.isGM).map((u) => u.id), speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Cover-Up</h3>${html}</div>` });
    if (!status.ok) return gmNote(`<p>${esc(`${actor.name}: refused, nothing was spent (${status.reason}).`)}</p>`);
    const yes = await foundry.applications.api.DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Cover-Up' }, content: `<p>${esc(`${actor.name} spends ${points} Influence for ${points}d5 Subtlety. Approve?`)}</p>`, rejectClose: false, modal: false });
    if (yes !== true) return gmNote(`<p>${esc(`${actor.name}: not approved, nothing was spent.`)}</p>`);
    const paid = await applyInfluenceLoss(actor, points, { source: 'voluntary', reason: 'Cover-Up', requestId });
    if (!paid.ok) return gmNote(`<p>${esc(`${actor.name}: ${paid.reason}`)}</p>`);
    const roll = await new Roll(coverUpFormula(points)).evaluate();
    const result = await changeSubtlety({ to: (state?.value ?? 0) + roll.total, kind: 'cover-up', reason: `Cover-Up: ${actor.name}, ${points} Influence`, opId: `cover-up:${requestId}`, actor: actor.name, influence: { actorUuid: actor.uuid, points } });
    await gmNote(`<p>${esc(`${actor.name} spent ${points} Influence: ${roll.result} = +${roll.total}. Subtlety ${result?.entry?.before} → ${result?.entry?.after}.`)}</p>`);
}

export function registerCoverUp() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'cover-up' && isExecutor()) approve(data).catch((e) => console.error('Dark Heresy 2e | cover-up', e));
    });
}
