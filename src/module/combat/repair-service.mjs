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
import { createGrants, helperCandidates } from '../rules/loot/repair-grants.mjs';

const grants = createGrants(); // lives on the executor GM client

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
    // somebody else (tech-priest) may do it: the owner offers the repair to one other character, whose player accepts and rolls
    const helpers = helperCandidates(game.actors.map((a) => ({ id: a.id, name: a.name, type: a.type, owners: game.users.filter((u) => u.active && !u.isGM && a.testUserPermission(u, 'OWNER')).map((u) => u.id) })), actor.id);
    if (helpers.length) {
        const buttons = [{ action: 'self', label: T('Myself', { name: actor.name }), default: true }, ...helpers.map((h) => ({ action: h.id, label: h.name }))];
        const pick = await foundry.applications.api.DialogV2.wait({ window: { title: T('WhoTitle') }, content: `<p>${esc(T('Who'))}</p>`, buttons, rejectClose: false }).catch(() => null);
        if (!pick) return;
        if (pick !== 'self') {
            const msg = { type: 'repair-offer', itemUuid: item.uuid, helperActorId: pick, userId: game.user.id };
            if (isExecutor()) return offer(msg);
            if (!hasGM()) return ui.notifications.warn(T('NoGm'));
            sendRequest(msg);
            return ui.notifications.info(T('Offered'));
        }
    }
    const pick = await weaponSkill(actor, item);
    if (pick === null) return;
    return actor.rollSkill(pick.key, pick.spec, { presetModifier: pick.bonus, repair: { itemUuid: item.uuid, itemName: item.name, modifier: check.modifier, craftsmanship: item.system?.craftsmanship ?? 'Common' } });
}

/** House rule: a damaged WEAPON may be repaired with Trade (Armourer) +10 or Tech-Use; everything else stays Tech-Use. undefined-safe: returns the plain Tech-Use option */
async function weaponSkill(actor, item) {
    const plain = { key: 'techUse', spec: undefined, bonus: 0 };
    if (item.type !== 'weapon') return plain;
    const { chooseSkill } = await import('../ui/skill-choice.mjs');
    return chooseSkill({ actor, availabilityModifier: 0, title: `Repair ${item.name}` });
}

/** Called by the roll flow after the card was posted */
export async function submitRepair(message) {
    if (!message?.getFlag?.(SYSTEM_ID, FLAG)) return;
    if (isExecutor()) return apply(message.id, game.user.id);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    sendRequest({ type: 'repair-apply', messageId: message.id, userId: game.user.id });
}

/** Executor: checks the offer, remembers the grant and asks the helper's player(s) */
async function offer(d) {
    const user = game.users.get(d.userId);
    const item = await fromUuid(d.itemUuid);
    const helper = game.actors.get(d.helperActorId);
    if (!user || !item || !helper || helper.type === 'npc' || helper.id === item.parent?.id) return;
    if (!mayRepair(user, item) || !repairCheck(item).ok) return;
    const owners = game.users.filter((u) => u.active && !u.isGM && helper.testUserPermission(u, 'OWNER')).map((u) => u.id);
    if (!owners.length || !grants.offer(d.itemUuid, helper.id, user.id)) return;
    const check = repairCheck(item);
    game.socket.emit(`system.${SYSTEM_ID}`, { type: 'repair-invite', userIds: owners, itemUuid: d.itemUuid, itemName: item.name, craftsmanship: item.system?.craftsmanship ?? 'Common', modifier: check.modifier, helperActorId: helper.id, holder: item.parent?.name ?? '' });
}

/** Helper's client: the player decides, then the native Tech-Use test opens for the helper character */
async function invite(d) {
    if (!d.userIds?.includes(game.user.id)) return;
    const helper = game.actors.get(d.helperActorId);
    if (!helper?.isOwner) return;
    const yes = await foundry.applications.api.DialogV2.confirm({ window: { title: T('Title') }, content: `<p>${esc(T('Invite', { holder: d.holder, item: d.itemName, helper: helper.name }))}</p>`, rejectClose: false }).catch(() => false);
    if (!yes) return;
    const pick = (await (async () => { const it = await fromUuid(d.itemUuid); return it ? weaponSkill(helper, it) : { key: 'techUse', spec: undefined, bonus: 0 }; })());
    if (pick === null) return;
    return helper.rollSkill(pick.key, pick.spec, { presetModifier: pick.bonus, repair: { itemUuid: d.itemUuid, itemName: d.itemName, modifier: d.modifier, craftsmanship: d.craftsmanship, helperActorId: helper.id } });
}

async function apply(messageId, userId) {
    const message = game.messages.get(messageId);
    const data = message?.getFlag(SYSTEM_ID, FLAG);
    if (!data || data.applied) return;
    const user = game.users.get(userId);
    // only the author of the roll card can have it applied
    if (!user || (message.author?.id !== userId && !user.isGM)) return;
    const item = await fromUuid(data.itemUuid);
    const helper = data.helperActorId ? game.actors.get(data.helperActorId) : null;
    const byHelper = !!helper && helper.testUserPermission(user, 'OWNER') && grants.valid(data.itemUuid, helper.id);
    if (!item || !(mayRepair(user, item) && !helper) && !byHelper) return;
    const roll = message.rolls?.[0];
    const result = evaluateRepair({ item, total: roll?.total, target: data.target, degreesOfFailure });
    if (byHelper) grants.consume(data.itemUuid, helper.id);
    await message.setFlag(SYSTEM_ID, FLAG, { ...data, applied: true, result: result.ok ? result.outcome : result.reason });
    if (!result.ok) return;
    const before = conditionOf(item).state;
    if (result.outcome !== before) {
        const key = `flags.${SYSTEM_ID}.${CONDITION_FLAG}`;
        // repaired = intact = no flag (like a new item); a failed repair keeps cause and damage, a ruined one becomes scrap
        await item.update(result.outcome === 'intact' ? { [`flags.${SYSTEM_ID}.-=${CONDITION_FLAG}`]: null } : { [key]: normalizeCondition({ state: result.outcome, cause: conditionOf(item).cause }) });
    }
    const key = result.outcome === 'intact' ? 'Success' : result.outcome === 'destroyed' ? 'Ruined' : 'Failed';
    await ChatMessage.create({ content: `<div class="dh-ui dh-card"><div class="dh-card__eyebrow">${esc(T('Title'))}</div><p class="dh-note">${esc(T(key, { name: item.name, dof: result.dof }))}</p></div>`, speaker: ChatMessage.getSpeaker({ actor: helper ?? item.parent }) });
}

export function registerRepair() {
    game.socket.on(`system.${SYSTEM_ID}`, (d) => {
        if (d?.type === 'repair-apply' && isExecutor()) apply(d.messageId, d.userId);
        if (d?.type === 'repair-offer' && isExecutor()) offer(d);
        if (d?.type === 'repair-invite') invite(d);
    });
}
