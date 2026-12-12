/**
 * Manufactorum: placing an order. The client sends keys and quantities only; the executor GM loads the items, decides the right to buy
 * (trade on, buying allowed, status found/always) and the prices again, and books through actions/market-order-flow.mjs.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from '../actions/gm-executor.mjs';
import { orderFlow } from '../actions/market-order-flow.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { cloneItemData } from '../rules/item-copy.mjs';
import { itemsForLine } from '../rules/creator-equipment.mjs';
import { buildEntry } from '../rules/market/catalog.mjs';
import { rowView } from '../rules/market/row-view.mjs';
import { gate } from '../rules/market/release.mjs';
import { resolveModifier } from '../rules/market/modifiers.mjs';
import { marketAreaOf, tradeStatus } from '../rules/market/location.mjs';
import { byIdOf } from '../rules/market/location-model.mjs';
import { newEntry } from '../rules/market/history.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';
import { locationLabel, recordHistory } from './history-service.mjs';
import { MAX_LINES } from '../rules/market/cart.mjs';
import { marketOn, marketState, currentLocation } from './location-store.mjs';
import { authorizationsOf, storedAvailability } from './availability-service.mjs';
import { consumeRelease } from './location-store.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const chat = (title, lines) => ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(title)}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>` });
const writeAccount = (actor, account) => actor.update({ 'system.solar': account.balance, [`flags.${SYSTEM_ID}.solarLog`]: account.log });

/** Executor: may this user act for this character? */
function mayAct(userId, actor) {
    const user = game.users.get(userId);
    return !!user && actor?.type === 'acolyte' && (user.isGM || actor.testUserPermission(user, 'OWNER'));
}

/** Executor: the lines of the request with the status and the unit price decided here */
async function resolveLines(requested, actor) {
    const state = marketState();
    const loc = currentLocation();
    const trade = tradeStatus(loc, byIdOf(state));
    const stored = storedAvailability();
    const ctxBase = { trade, stored, areaId: marketAreaOf(loc), visitId: state.visit.visitId, now: game.time.worldTime, routesOpen: loc?.routesOpen !== false, buyFactor: loc?.buyFactor ?? 100 };
    const out = [];
    for (const r of requested.slice(0, MAX_LINES)) {
        const source = typeof r?.key === 'string' ? await fromUuid(r.key) : null;
        if (!source || source.documentName !== 'Item' || !source.pack?.startsWith(SYSTEM_ID)) {
            out.push({ key: r?.key, name: String(r?.name ?? '?'), qty: Number(r?.qty), status: 'missingData', unit: null });
            continue;
        }
        const entry = buildEntry({ uuid: source.uuid, name: source.name, type: source.type, system: source.system, flags: source.flags }, { explicitTier: source.flags?.[SYSTEM_ID]?.market?.availability ?? null, itemTags: source.flags?.[SYSTEM_ID]?.market?.tags ?? null });
        const desc = { uuid: entry.key, category: entry.category, subcategory: entry.subcategory, tags: entry.tags };
        const held = authorizationsOf(actor);
        const found = resolveModifier(loc?.modifiers ?? [], desc, { id: actor.id, authorizations: held }).modifier;
        const g = gate({ location: loc, desc, modifier: found, actorId: actor.id, held });
        const v = rowView(entry, { ...ctxBase, modifier: g.modifier, released: g.released, authorised: g.authorised });
        out.push({ key: entry.key, name: entry.name, qty: Number(r.qty), status: loc?.buyEnabled === false ? 'tradeDisabled' : v.status, unit: v.price, source, release: g.release });
    }
    return out;
}

async function runOrder({ actorId, userId, orderId, lines }) {
    const actor = game.actors.get(actorId);
    if (!actor || !mayAct(userId, actor)) return (ui.notifications.warn(tr('DH2.Transfer.Refused.type')), { status: 'refused' });
    if (!Array.isArray(lines) || lines.length > MAX_LINES) return { status: 'refused' };
    const resolved = await resolveLines(lines, actor);
    const sources = new Map(resolved.map((l) => [l.key, l.source]));
    const result = await orderFlow({
        orderId,
        actorName: actor.name,
        userName: game.users.get(userId)?.name ?? '',
        at: game.time?.worldTime ?? null,
        lines: resolved.map(({ source, release, ...l }) => l),
        readAccount: () => accountOf(actor),
        writeAccount: (a) => writeAccount(actor, a),
        warn: (t) => ui.notifications.warn(t),
        tell: (title, ls) => chat(title, ls),
        addItems: async (planned) => {
            const data = [];
            for (const l of planned) {
                const raw = sources.get(l.key).toObject();
                for (const x of itemsForLine({ name: l.name, quantity: l.qty }, raw, raw)) data.push(cloneItemData({ ...x, _id: undefined }, { quantity: x.system.quantity }).data);
            }
            return actor.createEmbeddedDocuments('Item', data);
        },
    });
    // a release for "once" is used up by the purchase
    if (result?.status === 'done') {
        await recordHistory(newEntry({ id: orderId, kind: 'buy', at: game.time.worldTime, actorId: actor.id, actorName: actor.name, userName: game.users.get(userId)?.name ?? '', locationName: locationLabel(), lines: result.plan.lines.map((l) => ({ name: l.name, qty: l.qty, unit: l.unit, sum: l.sum })), total: result.plan.total, created: (result.created ?? []).map((d) => ({ id: d.id, name: d.name, qty: quantityOf(d) })) }));
    }
    if (result?.status === 'done') for (const l of resolved) if (l.release?.once) await consumeRelease(l.release);
    return result;
}

let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | market order', e)));
const shared = (data) => enqueue(() => runOnce({ id: data.opId, kind: data.type, label: data.type }, () => runOrder(data)));

/** `lines`: [{ key, qty }]; `orderId` is made when the button is pressed (a double click orders once) */
export function requestOrder({ actor, lines, orderId = foundry.utils.randomID(16) }) {
    if (!marketOn()) return;
    const data = { type: 'market-order', actorId: actor.id, userId: game.user.id, orderId, opId: orderId, lines: lines.map((l) => ({ key: l.key, name: l.name, qty: l.qty })) };
    if (isExecutor()) return shared(data);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    return sendRequest(data);
}

export function registerOrders() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type !== 'market-order' || !isExecutor()) return;
        shared(data);
    });
}
