/**
 * Solar and item transfers between characters (project rules, see rules/solar.mjs and rules/item-transfer.mjs).
 * Own bookings (earn, spend) are written by the owner directly into one document (balance and log together). A transfer touches two characters
 * and always runs on the active GM client: players ask through the socket, the GM checks who may do it and runs the flow.
 */
import { isContainer, stowedIn } from '../rules/containers.mjs';
import { conditionOf } from '../rules/loot/condition.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from './gm-executor.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { book } from '../rules/solar.mjs';
import { cloneItemData, verifyCopy } from '../rules/item-copy.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';
import { itemTransferFlow, solarTransferFlow } from './transfer-flows.mjs';
import { accountOf } from './transfers-view.mjs';
import { tr } from '../i18n.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
const IDS = 'transferIds';
const ID_LIMIT = 50;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const isActiveGM = () => isExecutor();
/** One operation per transfer id: the ledger of the GM coordination makes a repeated request a no-op (actions/gm-executor.mjs) */
const shared = (data, fn) => enqueue(() => runOnce({ id: data.txId, kind: data.type, label: data.type }, () => fn(data)));
const newId = () => foundry.utils.randomID(16);

let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | transfer', e)));

const resolveActor = async (uuid) => {
    const doc = await fromUuid(uuid);
    return doc?.actor ?? doc ?? null;
};
const writeAccount = (actor, account) => actor.update({ 'system.solar': account.balance, [`flags.${SYSTEM_ID}.solarLog`]: account.log });
const chat = (title, lines) =>
    ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(title)}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>` });

/** Income or expense of the own character (one document, one write); `txId` is made when the dialog opens, so a double click books once */
export async function bookOwnSolar(actor, { txId, kind, amount, note = '' }) {
    const result = book(accountOf(actor), { id: txId, kind, amount, note, who: game.user.name, at: game.time?.worldTime ?? null });
    if (!result.ok) {
        ui.notifications.warn(tr(`DH2.Solar.Refused.${result.reason}`));
        return result;
    }
    await writeAccount(actor, result.account);
    return result;
}

const mayAct = (user, actor) => !!user && !!actor && (user.isGM || actor.testUserPermission(user, 'OWNER'));
const isCharacter = (actor, types) => types.includes(actor?.type);

/* ------------------------------ Solar between characters ------------------------------ */

async function runSolarTransfer({ fromUuid, toUuid, amount, txId, userId }) {
    const from = await resolveActor(fromUuid);
    const to = await resolveActor(toUuid);
    const user = game.users.get(userId);
    if (!mayAct(user, from) || !isCharacter(from, ['acolyte']) || !isCharacter(to, ['acolyte'])) return (ui.notifications.warn(tr('DH2.Transfer.Refused.type')), { status: 'refused' });
    return solarTransferFlow({
        txId, amount, fromName: from.name, toName: to.name, sameActor: from.uuid === to.uuid, at: game.time?.worldTime ?? null,
        readFrom: () => accountOf(from),
        readTo: () => accountOf(to),
        writeFrom: (a) => writeAccount(from, a),
        writeTo: (a) => writeAccount(to, a),
        warn: (t) => ui.notifications.warn(t),
        tell: (title, lines) => chat(title, lines),
    });
}

export function requestSolarTransfer({ from, to, amount, txId }) {
    const data = { type: 'solar-transfer', fromUuid: from.uuid, toUuid: to.uuid, amount, txId, userId: game.user.id };
    data.opId = txId;
    if (isActiveGM()) return shared(data, runSolarTransfer);
    if (!hasGM()) return ui.notifications.warn('No GM is here to witness this.');
    return sendRequest(data);
}

/* ------------------------------ items between characters ------------------------------ */

const flatItem = (item) => (item ? { id: item.id, type: item.type, name: item.name, equipped: !!item.system?.equipped, price: item.system?.price ?? 0, nestedCount: item.items?.size ?? 0, quantity: quantityOf(item), condition: conditionOf(item).state } : null);

async function runItemTransfer({ fromUuid, itemId, toUuid, qty, txId, userId, copy = false }) {
    const from = await resolveActor(fromUuid);
    const to = await resolveActor(toUuid);
    const user = game.users.get(userId);
    if (!mayAct(user, from) || !isCharacter(from, ['acolyte', 'npc']) || !isCharacter(to, ['acolyte', 'npc'])) return (ui.notifications.warn(tr('DH2.Transfer.Refused.type')), { status: 'refused' });
    // copying is a GM tool: the source stays complete, nothing is taken away
    if (copy && !user.isGM) return (ui.notifications.warn(tr('DH2.Transfer.Refused.type')), { status: 'refused' });
    const item = from.items.get(itemId);
    // a container is not handed over with its contents (they would stay behind with a dangling link): empty it first
    if (item && isContainer(item) && from.items.some((i) => stowedIn(i) === item.id)) return (ui.notifications.warn(tr('DH2.Container.GiveFilled', { name: item.name })), { status: 'refused' });
    return itemTransferFlow({
        txId, qty, copy, sameActor: !copy && from.uuid === to.uuid, itemName: item?.name ?? '', fromName: from.name, toName: to.name,
        getItem: () => {
            const flat = flatItem(from.items.get(itemId));
            return flat && copy ? { ...flat, equipped: false } : flat;
        },
        receiverItems: () => to.items.map(flatItem),
        // the transfer id is kept on the giver: a repeated request is a no-op
        claim: async () => {
            const ids = from.getFlag(SYSTEM_ID, IDS) ?? [];
            if (ids.includes(txId)) return false;
            await from.update({ [`flags.${SYSTEM_ID}.${IDS}`]: [...ids, txId].slice(-ID_LIMIT) });
            return true;
        },
        release: () => from.update({ [`flags.${SYSTEM_ID}.${IDS}`]: (from.getFlag(SYSTEM_ID, IDS) ?? []).filter((x) => x !== txId) }),
        giveToReceiver: async (plan) => {
            if (plan.mergeInto) {
                const target = to.items.get(plan.mergeInto);
                const before = quantityOf(target);
                await target.update({ 'system.quantity': before + plan.qty });
                return () => target.update({ 'system.quantity': before });
            }
            // the complete source data, with new ids for the nested items and the references following them
            const source = from.items.get(itemId).toObject();
            const { data, idMap } = cloneItemData(source, { quantity: plan.qty });
            const [created] = await to.createEmbeddedDocuments('Item', [data]);
            const problems = verifyCopy(source, created.toObject(), idMap);
            if (problems.length) {
                await created.delete().catch(() => {});
                throw new Error(`The copy is incomplete: ${problems.join('; ')}`);
            }
            return () => created.delete();
        },
        takeFromGiver: async (plan) => {
            const mine = from.items.get(itemId);
            if (plan.whole) await mine.delete();
            else await mine.update({ 'system.quantity': quantityOf(mine) - plan.qty });
        },
        warn: (t) => ui.notifications.warn(t),
        tell: (title, lines) => chat(title, lines),
    });
}

export function requestItemTransfer({ from, itemId, to, qty, txId, copy = false }) {
    const data = { type: 'item-transfer', fromUuid: from.uuid, itemId, toUuid: to.uuid, qty, txId, userId: game.user.id, copy };
    data.opId = txId;
    if (isActiveGM()) return shared(data, runItemTransfer);
    if (!hasGM()) return ui.notifications.warn('No GM is here to witness this.');
    return sendRequest(data);
}

export function registerTransfers() {
    game.socket.on(SOCKET, (data) => {
        if (!isActiveGM()) return;
        if (data?.type === 'solar-transfer') shared(data, runSolarTransfer);
        else if (data?.type === 'item-transfer') shared(data, runItemTransfer);
    });
}

export { newId };
