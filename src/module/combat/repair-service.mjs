/**
 * Repair of a damaged item with a Tech-Use test (Core Rulebook p. 141-142; rules in rules/loot/condition.mjs).
 * Flow: the player starts the native Tech-Use dialog (craftsmanship modifier already in it) -> the roll card is posted with a `repair` flag
 * (item, dice total, target) -> the executor GM reads THAT message, recomputes the result and changes the condition once.
 * The state changes only here, after the final evaluation; a card is applied once (flag `applied`), and a changed item is never touched.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { isExecutor, sendRequest, hasGM } from '../actions/gm-executor.mjs';
import { CONDITION_FLAG, conditionOf, evaluateRepair, normalizeCondition, repairCheck } from '../rules/loot/condition.mjs';
import { degreesOfFailure } from '../rules/degrees.mjs';

const T = (k, d) => tr(`DH2.Repair.${k}`, d);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const FLAG = 'repair';

/** May this user start the repair? Owner of the character with the item, or a GM */
export const mayRepair = (user, item) => !!user && !!item?.parent && (user.isGM || item.parent.testUserPermission?.(user, 'OWNER'));

/** Starts the native Tech-Use test with the craftsmanship modifier */
export async function startRepair(item) {
    const actor = item?.parent;
    const check = repairCheck(item);
    if (!actor || !check.ok) return ui.notifications.warn(T(check.reason === 'destroyed' ? 'Destroyed' : 'NotDamaged'));
    if (!mayRepair(game.user, item)) return ui.notifications.warn(T('NotAllowed'));
    return actor.rollSkill('techUse', undefined, { repair: { itemUuid: item.uuid, itemName: item.name, modifier: check.modifier, craftsmanship: item.system?.craftsmanship ?? 'Common' } });
}

/** Called by the roll flow after the card was posted */
export async function submitRepair(message) {
    if (!message?.getFlag?.(SYSTEM_ID, FLAG)) return;
    if (isExecutor()) return apply(message.id, game.user.id);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    sendRequest({ type: 'repair-apply', messageId: message.id, userId: game.user.id });
}

async function apply(messageId, userId) {
    const message = game.messages.get(messageId);
    const data = message?.getFlag(SYSTEM_ID, FLAG);
    if (!data || data.applied) return;
    const user = game.users.get(userId);
    // only the author of the roll card can have it applied
    if (!user || (message.author?.id !== userId && !user.isGM)) return;
    const item = await fromUuid(data.itemUuid);
    if (!item || !mayRepair(user, item)) return;
    const roll = message.rolls?.[0];
    const result = evaluateRepair({ item, total: roll?.total, target: data.target, degreesOfFailure });
    await message.setFlag(SYSTEM_ID, FLAG, { ...data, applied: true, result: result.ok ? result.outcome : result.reason });
    if (!result.ok) return;
    const before = conditionOf(item).state;
    if (result.outcome !== before) {
        const key = `flags.${SYSTEM_ID}.${CONDITION_FLAG}`;
        // repaired = intact = no flag (like a new item); a failed repair keeps cause and damage, a ruined one becomes scrap
        await item.update(result.outcome === 'intact' ? { [`flags.${SYSTEM_ID}.-=${CONDITION_FLAG}`]: null } : { [key]: normalizeCondition({ state: result.outcome, cause: conditionOf(item).cause }) });
    }
    const key = result.outcome === 'intact' ? 'Success' : result.outcome === 'destroyed' ? 'Ruined' : 'Failed';
    await ChatMessage.create({ content: `<div class="dh-ui dh-card"><div class="dh-card__eyebrow">${esc(T('Title'))}</div><p class="dh-note">${esc(T(key, { name: item.name, dof: result.dof }))}</p></div>`, speaker: ChatMessage.getSpeaker({ actor: item.parent }) });
}

export function registerRepair() {
    game.socket.on(`system.${SYSTEM_ID}`, (d) => {
        if (d?.type === 'repair-apply' && isExecutor()) apply(d.messageId, d.userId);
    });
}
