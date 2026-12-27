/**
 * Manufactorum: placing an order. The client sends keys and quantities only; the executor GM loads the items, decides the right to buy
 * (trade on, buying allowed, status found/always) and the prices again, and books through actions/market-order-flow.mjs.
 */
import { openTransaction } from './journal-service.mjs';
import { chosenQuality, withQuality } from '../rules/market/quality-variants.mjs';
import { qualityText } from '../rules/market/craftsmanship.mjs';
import { effectsOf, getDefaults as getItemEffectDefaults } from '../rules/item-effects.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { intake, marketStamp } from './intake.mjs';
import { hasGM, isExecutor, sendRequest } from '../actions/gm-executor.mjs';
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
import { roundsOfPurchase, stackToMerge } from '../rules/ammo-supply.mjs';
import { QUEUE_FLAG, enqueueOrder, readQueue, summaryOf, takeAll, withdrawOrder } from '../rules/market/order-queue.mjs';
import { locationLabel, recordHistory } from './history-service.mjs';
import { MAX_LINES } from '../rules/market/cart.mjs';
import { marketOn, marketState, currentLocation } from './location-store.mjs';
import { canBuyStatus } from '../rules/market/availability.mjs';
import { authorizationsOf, storedAvailability } from './availability-service.mjs';
import { useRequest } from './acquisition-service.mjs';
import { consumeRelease } from './location-store.mjs';
import { catalog } from './catalog-service.mjs';
import { determineStock, releaseStock, reserveStock } from './stock-service.mjs';
import { applyProfile, profilesOf } from '../rules/market/mrg.mjs';
import { entryKey } from '../rules/market/availability-store.mjs';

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
export async function resolveLines(requested, actor) {
    await catalog();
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
        // a profile choice (weapons with two profiles): one purchase, the buyer names the profile; an unknown profile refuses the line
        const profile = typeof r?.profile === 'string' && r.profile ? r.profile : null;
        const pf = profilesOf(source);
        if (profile && (!pf.choice || !pf.profiles.some((x) => x.id === profile))) {
            out.push({ key: r.key, name: String(r?.name ?? source.name), qty: Number(r?.qty), status: 'missingData', unit: null });
            continue;
        }
        const base = buildEntry({ uuid: source.uuid, name: source.name, type: source.type, system: source.system, flags: source.flags }, { market: source.flags?.[SYSTEM_ID]?.market ?? {}, hasQualityEffects: source.type === 'cybernetic' && effectsOf(source, getItemEffectDefaults()).some((e) => e.quality) });
        // the quality the buyer chose: only an allowed quality counts (the client's value is never trusted), without a choice the stored one
        const quality = chosenQuality(base, r?.quality);
        const entry = quality ? withQuality(base, quality) : null;
        if (!entry) {
            out.push({ key: r.key, name: String(r?.name ?? source.name), qty: Number(r?.qty), status: 'missingData', unit: null });
            continue;
        }
        const desc = { uuid: entry.key, category: entry.category, subcategory: entry.subcategory, tags: entry.tags, access: entry.access, quality: entry.quality, qty: Number(r?.qty), visitId: state.visit.visitId };
        const held = authorizationsOf(actor);
        const found = resolveModifier(loc?.modifiers ?? [], desc, { id: actor.id, authorizations: held }).modifier;
        const g = gate({ location: loc, desc, modifier: found, actorId: actor.id, held });
        const v = rowView(entry, { ...ctxBase, modifier: g.modifier, released: g.released, accessGranted: !!g.accessGranted, rollRequired: !!g.rollRequired, authorised: g.authorised });
        out.push({ key: entry.key, quality: entry.quality, profile, stockKey: entryKey(entry.key, entry.variant), tier: v.tier, free: g.released && !g.rollRequired, name: entry.name, qty: Number(r.qty), status: entry.access === 'none' ? 'notTradable' : loc?.buyEnabled === false ? 'tradeDisabled' : v.status, unit: v.price, source, release: g.release });
    }
    // the stock (modes 'rules' and 'custom'): determined once per visit, only for goods that are really bought from the market (not for a release of the GM)
    const profile = trade.ok ? trade.profile : null;
    const stocked = await determineStock({ lines: out.filter((l) => canBuyStatus(l.status) && !l.free), profile, areaId: ctxBase.areaId, visitId: ctxBase.visitId, gmBase: loc?.stockBase ?? null });
    for (const l of out) {
        const st = stocked.get(l.stockKey);
        if (!st || l.free) {
            l.stockKey = st ? l.stockKey : null;
            continue;
        }
        l.stock = st.remaining;
        l.stockBlock = st.block;
    }
    return out;
}

/** The stock bookings of the planned lines: only lines that have a stock with a number */
const stockLinesOf = (planned) => planned.filter((l) => l.stockKey && l.stock !== null && l.stock !== undefined).map((l) => ({ areaId: stockScope().areaId, key: l.stockKey, visitId: stockScope().visitId, qty: l.qty }));
const stockScope = () => ({ areaId: marketAreaOf(currentLocation()), visitId: marketState().visit.visitId });

export async function runOrder({ actorId, userId, orderId, lines, given = null, hooks = {} }) {
    const actor = game.actors.get(actorId);
    if (!actor || !mayAct(userId, actor)) return (ui.notifications.warn(tr('DH2.Transfer.Refused.type')), { status: 'refused' });
    if (!Array.isArray(lines) || lines.length > MAX_LINES) return { status: 'refused' };
    // `given`: lines that the caller (a local merchant) resolved from its own record; `hooks`: its own stock handling and the price source
    const resolved = given ?? await resolveLines(lines, actor);
    const sources = new Map(resolved.map((l) => [l.key, l.source]));
    const profileOf = new Map(resolved.map((l) => [`${l.key}|${l.profile ?? ''}`, l.profile ?? null]));
    // the journal: every write of this booking is logged before and after (market/journal-service.mjs)
    const journal = await openTransaction({ id: `t-${orderId}-${Date.now().toString(36)}`, orderId, actorId: actor.id, marketKey: `${marketState().activeId}|${marketState().visit.visitId}`, lines: resolved.map((l) => ({ key: l.key, quality: l.quality ?? 'common', qty: l.qty, unit: l.unit })), total: resolved.reduce((n, l) => n + (Number.isSafeInteger(l.unit) ? l.unit * l.qty : 0), 0) });
    const result = await orderFlow({
        journal,
        stockLinesOf: hooks.stockLinesOf ?? stockLinesOf,
        orderId,
        actorName: actor.name,
        userName: game.users.get(userId)?.name ?? '',
        at: game.time?.worldTime ?? null,
        lines: resolved.map(({ source, release, free, tier, ...l }) => l),
        reserveStock: hooks.reserve ?? ((planned) => reserveStock(stockLinesOf(planned))),
        releaseStock: hooks.release ?? ((planned) => releaseStock(stockLinesOf(planned))),
        readAccount: () => accountOf(actor),
        writeAccount: (a) => writeAccount(actor, a),
        warn: (t) => ui.notifications.warn(t),
        tell: (title, ls) => chat(title, ls),
        addItems: async (planned) => {
            const data = [];
            const merges = [];
            for (const l of planned) {
                const source = sources.get(l.key);
                const raw = source.toObject();
                const base = profileOf.get(`${l.key}|${l.profile ?? ''}`) ? applyProfile(raw, source, l.profile) ?? raw : raw;
                // ammunition is a stock of rounds: one purchase unit is a pack; a second purchase of the same type adds to the stock
                if (base.type === 'ammunition') {
                    const rounds = roundsOfPurchase(base, l.qty);
                    const owned = stackToMerge(actor.items.filter((i) => i.type === 'ammunition').map((i) => ({ id: i.id, name: i.name, system: i.system, nested: !!i.isNestedItem?.(), doc: i })), base.name);
                    if (owned) { merges.push({ doc: owned.doc, rounds }); continue; }
                    const stack = cloneItemData({ ...base, _id: undefined }, { quantity: 1 }).data;
                    stack.system = { ...stack.system, stack: true, stock: rounds, quantity: 1, rounds: -1 };
                    data.push(stack);
                    continue;
                }
                for (const x of itemsForLine({ name: l.name, quantity: l.qty }, base, base)) {
                    const piece = cloneItemData({ ...x, _id: undefined }, { quantity: x.system.quantity }).data;
                    // the item is created in the quality that was bought (base values stay as they are; the effects are derived from the quality)
                    if (l.quality) piece.system.craftsmanship = qualityText(l.quality);
                    data.push(piece);
                }
                // accessory that belongs to the goods (Explosive Collar: exactly one Remote Detonator per collar, no price of its own)
                const accessory = base.flags?.[SYSTEM_ID]?.im?.accessory;
                if (accessory) {
                    const pack = game.packs.get(`${SYSTEM_ID}.gear`);
                    const row = pack?.index.find((i) => i.name === accessory);
                    const acc = row ? (await pack.getDocument(row._id))?.toObject() : null;
                    if (acc) data.push(cloneItemData({ ...acc, _id: undefined }, { quantity: l.qty }).data);
                }
            }
            const created = data.length ? await actor.createEmbeddedDocuments('Item', data) : [];
            // the stocks grow only after everything else was created (all or none)
            for (const m of merges) await m.doc.update({ 'system.stock': (Number(m.doc.system.stock) || 0) + m.rounds });
            return [...created, ...merges.map((m) => m.doc)];
        },
    });
    // a release for "once" is used up by the purchase
    if (result?.status === 'done') {
        await recordHistory(newEntry({ id: orderId, kind: 'buy', at: game.time.worldTime, actorId: actor.id, actorName: actor.name, userName: game.users.get(userId)?.name ?? '', locationName: locationLabel(), lines: result.plan.lines.map((l) => ({ name: l.name, qty: l.qty, unit: l.unit, sum: l.sum })), stock: stockLinesOf(result.plan.lines), total: result.plan.total, created: (result.created ?? []).map((d) => ({ id: d.id, name: d.name, qty: quantityOf(d) })) }));
    }
    if (result?.status === 'done') for (const l of resolved) if (l.release?.once) {
        await consumeRelease(l.release);
        await useRequest(actor.id, l.key, marketState().visit.visitId);
    }
    return result;
}

const shared = (raw) => intake(raw, runOrder);

/** `lines`: [{ key, qty }]; `orderId` is made when the button is pressed (a double click orders once) */
export function requestOrder({ actor, lines, orderId = foundry.utils.randomID(16) }) {
    if (!marketOn()) return;
    const data = { type: 'market-order', actorId: actor.id, userId: game.user.id, orderId, opId: orderId, stamp: marketStamp(), lines: lines.map((l) => ({ key: l.key, name: l.name, qty: l.qty, ...(l.profile ? { profile: l.profile } : {}), ...(l.quality ? { quality: l.quality } : {}) })) };
    if (isExecutor()) return shared(data);
    if (!hasGM()) return queueOrder(actor, data);
    return sendRequest(data);
}

/* ---- orders that wait for a GM: kept on the own character, run by the executor as soon as a GM is there ---- */

async function queueOrder(actor, data) {
    if (!(actor.isOwner || game.user.isGM)) return ui.notifications.warn(T('NoGm'));
    const r = enqueueOrder(actor.getFlag(SYSTEM_ID, QUEUE_FLAG), { orderId: data.orderId, userId: data.userId, stamp: data.stamp, at: Date.now(), lines: data.lines });
    if (!r.ok) return ui.notifications.warn(r.reason === 'full' ? T('OrderQueueFull') : T('NoGm'));
    if (!r.repeated) await actor.setFlag(SYSTEM_ID, QUEUE_FLAG, r.queue);
    ui.notifications.info(T('OrderQueued'));
}

/** The waiting orders of a character (for the window) */
export const queuedOrders = (actor) => readQueue(actor?.getFlag?.(SYSTEM_ID, QUEUE_FLAG));

/** The owner takes a waiting order back */
export async function withdrawQueued(actor, orderId) {
    await actor.setFlag(SYSTEM_ID, QUEUE_FLAG, withdrawOrder(actor.getFlag(SYSTEM_ID, QUEUE_FLAG), orderId));
}

let draining = false;

/** The GM looks at the waiting orders and ticks what may go through (closing the window leaves everything waiting) */
async function askGM(groups) {
    const esc = foundry.utils.escapeHTML;
    const rows = groups.map((g) => `<fieldset><legend>${esc(g.actor.name)}</legend>${g.run.map((e) => `<label style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" name="${esc(e.orderId)}" checked /><span>${esc(summaryOf(e))}</span></label>`).join('')}</fieldset>`).join('');
    return foundry.applications.api.DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: T('QueueTitle') },
        content: `<p>${esc(T('QueueIntro'))}</p>${rows}`,
        ok: { label: T('QueueApprove'), callback: (ev, button) => new Set([...new FormData(button.form).keys()]) },
        rejectClose: false,
        modal: false,
    });
}

/** Executor: shows the waiting orders to the GM, runs the approved ones (each is taken out of the queue first: an order never runs twice) */
export async function runQueuedOrders() {
    if (draining || !isExecutor() || !marketOn()) return;
    draining = true;
    try {
        const groups = game.actors.filter((a) => a.type === 'acolyte').map((actor) => ({ actor, ...takeAll(actor.getFlag(SYSTEM_ID, QUEUE_FLAG)) })).filter((g) => g.run.length);
        if (!groups.length) return;
        const approved = await askGM(groups);
        if (!approved) return; // closed: everything keeps waiting
        for (const { actor, run } of groups) {
            // the answered orders leave the waiting list; what was not shown (made meanwhile) stays
            const answered = new Set(run.map((e) => e.orderId));
            await actor.setFlag(SYSTEM_ID, QUEUE_FLAG, readQueue(actor.getFlag(SYSTEM_ID, QUEUE_FLAG)).filter((e) => !answered.has(e.orderId)));
            for (const e of run) {
                if (approved.has(e.orderId)) await shared({ type: 'market-order', actorId: actor.id, userId: e.userId, orderId: e.orderId, opId: e.orderId, stamp: e.stamp, lines: e.lines });
                else ChatMessage.create({ content: `<div class="dh-ui dh-card"><p class="dh-note">${foundry.utils.escapeHTML(T('QueueRejected', { items: summaryOf(e) }))}</p></div>`, whisper: [e.userId] });
            }
        }
    } catch (e) {
        console.warn('Dark Heresy 2e | waiting orders', e);
    } finally {
        draining = false;
    }
}

export function registerOrders() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type !== 'market-order' || !isExecutor()) return;
        shared(data);
    });
    // a GM arrives (or this window starts as the GM): the waiting orders run
    const later = () => setTimeout(runQueuedOrders, 4000);
    if (game.user.isGM) later();
    Hooks.on('updateUser', (user, change) => { if (change.active === true && user.isGM) later(); });
}
