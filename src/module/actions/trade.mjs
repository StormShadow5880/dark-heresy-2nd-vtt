/** Buying and selling for Solar: the Foundry side (the booking service is trade-flow.mjs) */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { tradeFlow } from './trade-flow.mjs';
import { accountOf } from './transfers-view.mjs';
import { EQUIPMENT_PACKS } from '../creator/finalize.mjs';
import { cloneItemData } from '../rules/item-copy.mjs';
import { itemsForLine } from '../rules/creator-equipment.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
let catalogue = null;

/** The items of the equipment compendia that have a price (the price list is the source of the offer) */
export async function buyableItems() {
    if (catalogue) return catalogue;
    const list = [];
    for (const name of EQUIPMENT_PACKS) {
        const pack = game.packs.get(`${SYSTEM_ID}.${name}`);
        if (!pack) continue;
        for (const e of await pack.getIndex({ fields: ['system.price', 'type'] })) list.push({ uuid: e.uuid, name: e.name, type: e.type, price: Number(e.system?.price) || 0 });
    }
    catalogue = list.filter((i) => i.price > 0).sort((a, b) => a.name.localeCompare(b.name));
    return catalogue;
}

const writeAccount = (actor, account) => actor.update({ 'system.solar': account.balance, [`flags.${SYSTEM_ID}.solarLog`]: account.log });
const chat = (title, lines) => ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(title)}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>` });

const base = (actor, p) => ({
    kind: p.kind, txId: p.txId, qty: p.qty, unitPrice: p.unitPrice, itemName: p.itemName, actorName: actor.name, userName: game.user.name, at: game.time?.worldTime ?? null,
    readAccount: () => accountOf(actor),
    writeAccount: (a) => writeAccount(actor, a),
    warn: (t) => ui.notifications.warn(t),
    tell: (title, lines) => chat(title, lines),
});

/** Buy: `uuid` of the compendium item. The unit price is the one the user confirmed. */
export async function buyItem(actor, { uuid, qty, unitPrice, txId }) {
    const source = await fromUuid(uuid);
    if (!source) return ui.notifications.warn(tr('DH2.Trade.Gone'));
    const raw = source.toObject();
    return tradeFlow({
        ...base(actor, { kind: 'buy', txId, qty, unitPrice, itemName: source.name }),
        addItems: async (plan) => {
            const lines = itemsForLine({ name: source.name, quantity: plan.qty }, raw, raw);
            const data = lines.map((l) => cloneItemData({ ...l, _id: undefined }, { quantity: l.system.quantity }).data);
            await actor.createEmbeddedDocuments('Item', data);
        },
    });
}

/** Sell pieces of an item the character owns; the proceeds are the confirmed unit price × quantity */
export async function sellItem(actor, { itemId, qty, unitPrice, txId }) {
    const item = actor.items.get(itemId);
    return tradeFlow({
        ...base(actor, { kind: 'sell', txId, qty, unitPrice, itemName: item?.name ?? '' }),
        stock: () => {
            const now = actor.items.get(itemId);
            return now ? { owned: quantityOf(now), equipped: !!now.system?.equipped } : null;
        },
        removeItems: async (plan) => {
            const now = actor.items.get(itemId);
            if (plan.whole) await now.delete();
            else await now.update({ 'system.quantity': quantityOf(now) - plan.qty });
        },
    });
}
