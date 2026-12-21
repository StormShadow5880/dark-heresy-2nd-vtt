/**
 * Manufactorum: selling. Steps (all decided and rolled by the executor GM, a player only asks): search a buyer -> [push after a failure] -> accept.
 * The open offers are kept in the world setting `market-sales` (nothing secret in it). The booking itself is the existing sell flow
 * (actions/trade.mjs sellItem -> trade-flow.mjs): Solar first, then the removal, taken back when that fails; the sale id is the transaction id.
 */
import { conditionOf } from '../rules/loot/condition.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { readFresh, writeFresh } from './fresh.mjs';
import { intake, marketStamp } from './intake.mjs';
import { hasGM, isExecutor, sendRequest } from '../actions/gm-executor.mjs';
import { sellItem } from '../actions/trade.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';
import { remainingParts } from '../rules/market/retry.mjs';
import { dropRecord, checkSale, emptySales, planSearch, pushAllowed, recordFor, searchResult, setRecord, stale } from '../rules/market/sale.mjs';
import { newEntry } from '../rules/market/history.mjs';
import { locationLabel, recordHistory } from './history-service.mjs';
import { marketOn, marketState, currentLocation } from './location-store.mjs';
import { evaluateItem } from './availability-service.mjs';
import { catalog } from './catalog-service.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
export const SALES = 'market-sales';
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const card = (lines, cls = '') => ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate ${cls}"><div class="dh-card__eyebrow">${esc(T('Selling'))}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>` });

export function registerSaleSettings() {
    game.settings.register(SYSTEM_ID, SALES, { scope: 'world', config: false, type: Object, default: emptySales() });
}
export const storedSales = () => readFresh(SALES, emptySales());
const save = (sales) => writeFresh(SALES, sales);

function mayAct(userId, actor) {
    const user = game.users.get(userId);
    return !!user && actor?.type === 'acolyte' && (user.isGM || actor.testUserPermission(user, 'OWNER'));
}

async function d100() {
    return new Roll('1d100').evaluate();
}

/** One search step (first search with pushes 0, or a push) */
async function searchStep({ actor, item, qty, pushes, userId, id, previousId = null }) {
    await catalog(); // the access of the item (not tradable, SL exclusive) comes from the catalogue
    const ctx = evaluateItem(item, actor);
    const loc = ctx.location;
    if (!ctx.trade.ok || loc?.sellEnabled === false) return card([T(ctx.trade.ok ? 'Reason.sell-disabled' : `Reason.${ctx.trade.reason}`)]);
    const check = checkSale({ item: { listPrice: Number(item.system?.price), owned: quantityOf(item), equipped: !!item.system?.equipped }, evaluation: ctx.evaluation, qty });
    if (!check.ok) return card([`${item.name}: ${T(`SaleRefused.${check.reason}`)}`]);
    const roll = await d100();
    const state = marketState();
    const base = { id, actorId: actor.id, itemId: item.id, key: ctx.key, name: item.name, qty, listPrice: Number(item.system.price), craftsmanship: item.system.craftsmanship ?? 'Common', condition: conditionOf(item).state, tier: ctx.evaluation.tier };
    const record = searchResult({ base, evaluation: ctx.evaluation, profile: ctx.trade.profile, pushes, factorPercent: loc?.sellFactor ?? 100, roll: roll.total, now: game.time.worldTime, visitId: state.visit.visitId, by: userId });
    let sales = storedSales();
    if (previousId) sales = dropRecord(sales, previousId);
    await save(setRecord(sales, record));
    const lines = record.status === 'found' ? [`${item.name}: ${T('BuyerFound', { unit: record.unit, qty })}`] : [`${item.name}: ${T('NoBuyer')}`];
    lines.push(T('RollVsChance', { roll: record.roll, chance: record.chance ?? 0 }));
    await ChatMessage.create({ rolls: [roll], content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(T('Selling'))}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>`, speaker: ChatMessage.getSpeaker({ actor }) });
}

async function run(data) {
    const actor = game.actors.get(data.actorId);
    if (!marketOn() || !actor || !mayAct(data.userId, actor)) return;
    const sales = storedSales();
    if (data.type === 'sale-search') {
        const item = actor.items.get(data.itemId);
        if (!item) return;
        const prev = Object.values(sales.records).find((r) => r.actorId === actor.id && r.itemId === item.id);
        const state = marketState();
        const plan = planSearch({ previous: prev ? { ...prev, visitId: prev.visitId } : null, now: game.time.worldTime, visitId: state.visit.visitId, routesOpen: currentLocation()?.routesOpen !== false });
        if (!plan.allowed) {
            const p = remainingParts(plan.retry.remaining);
            return card([`${item.name}: ${T('NoBuyer')}`, plan.retry.reason === 'routes-closed' ? T('RoutesClosed') : T('RetryIn', p)]);
        }
        return searchStep({ actor, item, qty: Number(data.qty), pushes: 0, userId: data.userId, id: data.opId, previousId: prev?.id });
    }
    const record = sales.records[data.saleId];
    if (!record || record.actorId !== actor.id) return;
    if (data.type === 'sale-cancel') return save(dropRecord(sales, record.id));
    if (stale(record, marketState().visit.visitId)) {
        await save(dropRecord(sales, record.id));
        return card([`${record.name}: ${T('OfferExpired')}`]);
    }
    const item = actor.items.get(record.itemId);
    if (!item) return save(dropRecord(sales, record.id));
    if (data.type === 'sale-push') {
        if (!pushAllowed(record) || data.expectPushes !== record.pushes) return;
        return searchStep({ actor, item, qty: record.qty, pushes: record.pushes + 1, userId: data.userId, id: data.opId, previousId: record.id });
    }
    if (data.type === 'sale-accept') {
        if (record.status !== 'found' || !record.unit) return;
        const snapshot = item.toObject();
        const r = await sellItem(actor, { itemId: item.id, qty: record.qty, unitPrice: record.unit, txId: record.id });
        if (r?.status === 'done') {
            await recordHistory(newEntry({ id: record.id, kind: 'sell', at: game.time.worldTime, actorId: actor.id, actorName: actor.name, userName: game.users.get(data.userId)?.name ?? '', locationName: locationLabel(), lines: [{ name: record.name, qty: record.qty, unit: record.unit, sum: record.qty * record.unit }], total: record.qty * record.unit, removed: { itemId: item.id, name: record.name, qty: record.qty } }), snapshot);
        }
        if (r?.status === 'done' || r?.status === 'duplicate') await save(dropRecord(storedSales(), record.id));
    }
}

const shared = (raw) => intake(raw, run);

/** type: sale-search { itemId, qty } | sale-push { saleId, expectPushes } | sale-accept { saleId } | sale-cancel { saleId } */
export function requestSale(type, actor, params = {}) {
    if (!marketOn()) return;
    const opId = foundry.utils.randomID(16);
    const data = { type, actorId: actor.id, userId: game.user.id, opId, stamp: marketStamp(), ...params };
    if (isExecutor()) return shared(data);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    return sendRequest(data);
}

export function registerSales() {
    game.socket.on(SOCKET, (data) => {
        if (!String(data?.type).startsWith('sale-') || !isExecutor()) return;
        shared(data);
    });
}

export { recordFor };
