/**
 * Manufactorum 2.0: local merchants (service). Records live in the world setting `market-merchants` (only a GM can write it: the record is
 * authoritative). A purchase is a request to the executor GM, which decides everything again from the record and books through the SAME
 * central purchase as the global market (runOrder: debit, stock, items, journal). Without a GM the merchant is read-only.
 */
import { sellItem } from '../actions/trade.mjs';
import { conditionOf } from '../rules/loot/condition.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';
import { TRADABLE_TYPES } from '../rules/market/catalog.mjs';
import { newEntry } from '../rules/market/history.mjs';
import { recordHistory } from './history-service.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from '../actions/gm-executor.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { enqueue } from './intake.mjs';
import { runOrder } from './order-service.mjs';
import * as M from '../rules/market/merchants.mjs';

const SETTING = 'market-merchants';
const SOCKET = `system.${SYSTEM_ID}`;
const CHANGED = 'dh-merchants-changed';
const T = (k, d) => tr(`DH2.Market.${k}`, d);

export function registerMerchantSettings() {
    game.settings.register(SYSTEM_ID, SETTING, { scope: 'world', config: false, type: Object, default: M.emptyMerchants(), onChange: () => window.dispatchEvent(new Event(CHANGED)) });
}
export const onMerchantsChanged = (fn) => (window.addEventListener(CHANGED, fn), () => window.removeEventListener(CHANGED, fn));

/** The merchants as stored (cleaned on every read: a hand edited setting cannot carry unknown data) */
export const merchants = () => M.readMerchants(game.settings.get(SYSTEM_ID, SETTING));
export const merchantById = (id) => merchants().byId[id] ?? null;
/** What a player may see: open merchants that let this character in (the GM sees all) */
export const visibleMerchants = (actorId = null) => Object.values(merchants().byId).filter((m) => game.user.isGM || M.mayUse(m, actorId).ok);

/* ------------------------------ GM: records ------------------------------ */
const gmOnly = () => (game.user.isGM ? true : (ui.notifications.warn(tr('DH2.Market.GmOnly')), false));
export async function saveMerchant(merchant) {
    if (!gmOnly()) return null;
    const next = M.withMerchant(merchants(), merchant);
    await game.settings.set(SYSTEM_ID, SETTING, next);
    return next.byId[merchant.id];
}
export const newMerchant = (name = '') => ({ ...M.cleanMerchant({ id: foundry.utils.randomID(12), name: name || T('Merchants.NewName'), rows: [] }) });
export const newRowId = () => foundry.utils.randomID(10);
export async function removeMerchant(id) { if (gmOnly()) await game.settings.set(SYSTEM_ID, SETTING, M.withoutMerchant(merchants(), id)); }
export async function duplicateMerchant(id) {
    const m = merchantById(id);
    if (!m || !gmOnly()) return null;
    return saveMerchant(M.duplicate(m, foundry.utils.randomID(12), newRowId, ` ${T('Merchants.CopySuffix')}`));
}
export const setOpen = async (id, open) => { const m = merchantById(id); if (m) await saveMerchant({ ...m, open: !!open }); };

/** A row from a dropped / picked item (any Item with a price) */
export async function rowFromUuid(uuid) {
    const doc = await fromUuid(uuid).catch(() => null);
    if (!doc || doc.documentName !== 'Item') return null;
    return M.newRow(newRowId(), doc.uuid, doc.name, doc.img ?? '');
}
export const listPriceOf = async (uuid) => Number((await fromUuid(uuid).catch(() => null))?.system?.price) || 0;

/** The GM's picker for the random assortment: items of the system compendia (index only) of a type */
export async function candidatesOfType(type) {
    const out = [];
    for (const pack of game.packs.filter((p) => p.documentName === 'Item' && p.metadata.packageName === SYSTEM_ID)) {
        const index = await pack.getIndex({ fields: ['system.price', 'type', 'img'] });
        for (const i of index) if ((!type || i.type === type) && Number(i.system?.price) > 0) out.push({ uuid: i.uuid, name: i.name, img: i.img ?? '' });
    }
    return out;
}

/* ------------------------------ player: purchase ------------------------------ */

/** Distance between the buyer's token and the merchant token on the merchant's scene (grid units); null when it cannot be measured */
function distanceTo(merchant, actor) {
    const scene = merchant.sceneId ? game.scenes.get(merchant.sceneId) : null;
    const target = scene?.tokens.get(merchant.tokenId);
    const mine = scene?.tokens.find((t) => t.actorId === actor.id);
    if (!scene || !target || !mine) return null;
    const size = scene.grid.size || 100;
    const dx = (mine.x + (mine.width * size) / 2) - (target.x + (target.width * size) / 2);
    const dy = (mine.y + (mine.height * size) / 2) - (target.y + (target.height * size) / 2);
    return (Math.hypot(dx, dy) / size) * (scene.grid.distance || 1);
}

/** The player's click (or the GM's): the quantity and the row, nothing else is sent */
export function requestMerchantPurchase({ actor, merchantId, rowId, qty }) {
    if (!hasGM()) return ui.notifications.warn(T('Merchants.NoGm'));
    const data = { type: 'merchant-buy', actorId: actor.id, userId: game.user.id, merchantId, rowId, qty, opId: foundry.utils.randomID(16) };
    return isExecutor() ? handle(data) : sendRequest(data);
}

const tell = (userId, text) => ChatMessage.create({ content: `<div class="dh-ui dh-card"><p class="dh-note">${foundry.utils.escapeHTML(text)}</p></div>`, whisper: [userId] });

/** Executor: the purchase. Everything is decided here again; the client's values are only the ids and the quantity. */
export function handle(raw) {
    if (isExecutor() && raw?.type === 'merchant-sell') return handleSell(raw);
    if (!isExecutor() || !raw || raw.type !== 'merchant-buy') return;
    const data = { actorId: String(raw.actorId ?? ''), userId: String(raw.userId ?? ''), merchantId: String(raw.merchantId ?? ''), rowId: String(raw.rowId ?? ''), qty: raw.qty, opId: String(raw.opId ?? '').slice(0, 40) };
    if (!data.opId || !Number.isSafeInteger(data.qty)) return;
    return enqueue(() => runOnce({ id: data.opId, kind: 'merchant-buy', label: 'merchant-buy' }, () => buy(data)));
}

async function buy(data) {
    const user = game.users.get(data.userId);
    const actor = game.actors.get(data.actorId);
    if (!user || actor?.type !== 'acolyte' || !(user.isGM || actor.testUserPermission(user, 'OWNER'))) return { status: 'refused' };
    const refuse = (reason) => (tell(data.userId, T(`Merchants.Refused.${reason}`)), { status: 'refused', reason });
    const merchant = merchantById(data.merchantId);
    if (!merchant) return refuse('merchant');
    const row = merchant.rows.find((r) => r.id === data.rowId);
    if (!row) return refuse('row');
    const source = await fromUuid(row.uuid).catch(() => null);
    if (!source || source.documentName !== 'Item') return refuse('item');
    if (!M.withinDistance(merchant, distanceTo(merchant, actor))) return refuse('distance');
    const plan = M.planPurchase(merchant, { rowId: row.id, qty: data.qty, actorId: actor.id, balance: Number(accountOf(actor)?.balance) || 0, listPrice: Number(source.system?.price) || 0 });
    if (!plan.ok) return refuse(plan.reason);
    const line = { key: row.uuid, name: row.name || source.name, qty: data.qty, status: 'found', unit: plan.unit, gift: plan.unit === 0, quality: row.quality, source, rowId: row.id, merchantId: merchant.id, actorId: actor.id, total: plan.total, free: false };
    const sale = (qty, total) => ({ rowId: row.id, qty, actorId: actor.id, total });
    return runOrder({
        actorId: actor.id, userId: data.userId, orderId: data.opId, lines: [], given: [line],
        hooks: {
            stockLinesOf: (planned) => planned.filter((l) => l.merchantId).map((l) => ({ merchantId: l.merchantId, rowId: l.rowId, qty: l.qty, actorId: l.actorId, total: l.unit * l.qty })),
            // the row is booked first (all or none), the record is read again so that two buyers cannot take the same piece
            reserve: async (planned) => {
                const fresh = merchantById(merchant.id);
                const p = M.planPurchase(fresh, { rowId: row.id, qty: data.qty, actorId: actor.id, balance: Number.MAX_SAFE_INTEGER, listPrice: Number(source.system?.price) || 0 });
                if (!p.ok) return false;
                await saveMerchant(M.applySale(fresh, sale(data.qty, p.total)));
                return true;
            },
            release: async (planned) => releaseRow(planned.filter((l) => l.merchantId).map((l) => ({ merchantId: l.merchantId, rowId: l.rowId, qty: l.qty, actorId: l.actorId, total: l.unit * l.qty }))),
        },
    });
}

/* ------------------------------ player: sale to the merchant (buy-in) ------------------------------ */

/** What the merchant would pay for these pieces (client preview and executor decision use the same function) */
export function offerFor(merchant, actor, item, qty) {
    return M.buyInOffer(merchant, { listPrice: Number(item.system?.price), craftsmanship: item.system?.craftsmanship ?? 'Common', condition: conditionOf(item).state, qty, owned: quantityOf(item), equipped: !!item.system?.equipped, actorId: actor.id });
}
/** The items of a character that can be offered (a type that is traded, with a price, not worn) */
export const sellableItems = (actor) => actor.items.filter((i) => TRADABLE_TYPES.includes(i.type) && Number(i.system?.price) > 0 && !i.system?.equipped && !i.isNestedItem?.());

export function requestMerchantSale({ actor, merchantId, itemId, qty }) {
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    const data = { type: 'merchant-sell', actorId: actor.id, userId: game.user.id, merchantId, itemId, qty, opId: foundry.utils.randomID(16) };
    return isExecutor() ? handleSell(data) : sendRequest(data);
}

function handleSell(raw) {
    const data = { actorId: String(raw.actorId ?? ''), userId: String(raw.userId ?? ''), merchantId: String(raw.merchantId ?? ''), itemId: String(raw.itemId ?? ''), qty: raw.qty, opId: String(raw.opId ?? '').slice(0, 40) };
    if (!data.opId || !Number.isSafeInteger(data.qty)) return;
    return enqueue(() => runOnce({ id: data.opId, kind: 'merchant-sell', label: 'merchant-sell' }, () => sell(data)));
}

/** Executor: the merchant's purse is reserved first, then the existing sell flow books Solar and removal (Solar back when the removal fails); the purse is restored on any failure */
async function sell(data) {
    const user = game.users.get(data.userId);
    const actor = game.actors.get(data.actorId);
    if (!user || actor?.type !== 'acolyte' || !(user.isGM || actor.testUserPermission(user, 'OWNER'))) return { status: 'refused' };
    const refuse = (reason) => (tell(data.userId, T(`Refused.${reason}`)), { status: 'refused', reason });
    const merchant = merchantById(data.merchantId);
    const item = actor.items.get(data.itemId);
    if (!merchant) return refuse('merchant');
    if (!item || !TRADABLE_TYPES.includes(item.type)) return refuse('item');
    if (!M.withinDistance(merchant, distanceTo(merchant, actor))) return refuse('distance');
    const offer = offerFor(merchant, actor, item, data.qty);
    if (!offer.ok) return refuse(offer.reason);
    await saveMerchant(M.payOut(merchant, offer.total));
    const snapshot = item.toObject();
    let r;
    try {
        r = await sellItem(actor, { itemId: item.id, qty: data.qty, unitPrice: offer.unit, txId: data.opId });
    } catch (e) {
        r = { status: 'failed', error: e };
    }
    if (r?.status !== 'done') {
        const fresh = merchantById(merchant.id);
        if (fresh) await saveMerchant(M.payBack(fresh, offer.total));
        return r?.status === 'duplicate' ? r : refuse('failed');
    }
    await recordHistory(newEntry({ id: data.opId, kind: 'sell', at: game.time.worldTime, actorId: actor.id, actorName: actor.name, userName: user.name, locationName: merchant.name, lines: [{ name: item.name, qty: data.qty, unit: offer.unit, sum: offer.total }], total: offer.total }), snapshot);
    return r;
}

/** Gives the pieces of a failed or reversed purchase back to the row of the merchant */
export async function releaseRow(lines) {
    for (const l of lines ?? []) {
        const m = merchantById(l.merchantId);
        if (m) await saveMerchant(M.revertSale(m, l));
    }
}

export function registerMerchants() {
    game.socket.on(SOCKET, (data) => handle(data));
    // an opened merchant is announced to the players once
    Hooks.on('updateSetting', (setting) => { if (setting.key === `${SYSTEM_ID}.${SETTING}` && !game.user.isGM) window.dispatchEvent(new Event(CHANGED)); });
}
