/**
 * Tickets: storage and the executor side (Foundry glue; the rules are in rules/tickets/store.mjs).
 * All tickets are ONE world setting (only the executor GM writes it, every client reads it and repaints on `createSetting` / `updateSetting`).
 * Everybody sends wishes (create, comment, ...) to the executor GM (actions/gm-executor.mjs), which asks the reducer WHO may do WHAT.
 * Per client: which tickets were seen (setting `ticketSeen`, client scope), so "unread" is personal.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from '../actions/gm-executor.mjs';
import { applyOp, normalizeState } from '../rules/tickets/store.mjs';
import { counts, diffForUser, unreadFor } from '../rules/tickets/view.mjs';
import { OUTBOX_FLAG, RECEIPT_FLAG, addReceipt, addWish, dropWish, inOrder, readReceipts } from '../rules/tickets/outbox.mjs';

export const TICKETS = 'tickets';
const SEEN = 'ticketSeen';
const SOCKET = `system.${SYSTEM_ID}`;
const T = (k, p) => tr(`DH2.Tickets.${k}`, p);

export function registerTicketSettings() {
    game.settings.register(SYSTEM_ID, TICKETS, { scope: 'world', config: false, type: Object, default: {} });
    game.settings.register(SYSTEM_ID, SEEN, { scope: 'client', config: false, type: Object, default: {} });
}

export const currentState = () => normalizeState(game.settings.get(SYSTEM_ID, TICKETS));
const save = (state) => game.settings.set(SYSTEM_ID, TICKETS, state);

/* ------------------------------- seen (per client) ------------------------------- */

/** { since, ids }: the first time everything that exists counts as seen (no flood of "unread") */
export function seenNow() {
    const s = game.settings.get(SYSTEM_ID, SEEN) ?? {};
    return { since: Number(s.since) || 0, ids: s.ids ?? {} };
}
export async function ensureBaseline() {
    const s = game.settings.get(SYSTEM_ID, SEEN) ?? {};
    if (!s.since) await game.settings.set(SYSTEM_ID, SEEN, { since: Date.now(), ids: {} });
}
export async function markSeen(id, ts) {
    const s = seenNow();
    if ((s.ids[id] ?? 0) >= ts) return;
    await game.settings.set(SYSTEM_ID, SEEN, { since: s.since, ids: { ...s.ids, [id]: ts } });
}
export const unreadCount = () => counts(currentState(), { userId: game.user.id }, seenNow()).unread;

/* --------------------------------- executor --------------------------------- */

let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | tickets', e)));

function notice(userId, key, params = {}) {
    if (userId === game.user.id) return ui.notifications.warn(T(key, params));
    game.socket.emit(SOCKET, { type: 'ticket-notice', userId, key, params });
}

async function run(d) {
    const user = game.users.get(d.userId);
    if (!user) return;
    // a wish that waited for the GM counts with the time it was made
    const at = Number(d.at) > 0 && Number(d.at) <= Date.now() ? Number(d.at) : Date.now();
    const r = applyOp(currentState(), { op: d.op, args: d.args ?? {} }, { userId: user.id, userName: user.name, isGM: user.isGM, now: at, users: new Set(game.users.map((u) => u.id)) });
    if (!r.ok) {
        notice(d.userId, `Rejected.${r.reason}`);
        return { ok: false, reason: r.reason };
    }
    await save(r.state);
    return { ok: true, id: r.id, title: r.state.tickets.find((t) => t.id === r.id)?.title ?? '' };
}

const shared = (d) => enqueue(() => runOnce({ id: d.opId, kind: 'tickets', label: d.op }, () => run(d)));

/** The character that keeps this user's waiting wishes */
const outboxActor = () => game.user.character ?? game.actors.find((a) => a.type === 'acolyte' && a.isOwner);

/** Own entries that wait for a GM (new ticket, comment, ...), oldest first */
export const pendingWishes = () => inOrder(outboxActor()?.getFlag(SYSTEM_ID, OUTBOX_FLAG)).filter((w) => w.userId === game.user.id);

/** The player takes back a waiting entry */
export async function withdrawWish(opId) {
    const actor = outboxActor();
    if (actor) await actor.setFlag(SYSTEM_ID, OUTBOX_FLAG, dropWish(actor.getFlag(SYSTEM_ID, OUTBOX_FLAG), opId));
}

/** Receipts of waiting entries, as the player has not seen them yet */
export const receipts = () => game.actors.filter((a) => a.type === 'acolyte' && a.isOwner).flatMap((a) => readReceipts(a.getFlag(SYSTEM_ID, RECEIPT_FLAG)).map((r) => ({ ...r, actorId: a.id })));

/** One notice at the start: how many of my tickets have news, with the newest titles (the unread marks stay until the ticket is opened) */
export function announceUnread() {
    const list = unreadFor(currentState(), { userId: game.user.id, isGM: game.user.isGM }, seenNow());
    if (!list.length) return;
    const names = list.slice(0, 3).map((t) => `#${t.id} ${t.title}`).join(' · ');
    ui.notifications.info(T('News', { n: list.length, titles: names }), { permanent: false });
}

/** Tells the player what became of the entries that waited, once, and clears the receipts */
export async function showReceipts() {
    for (const actor of game.actors.filter((a) => a.type === 'acolyte' && a.isOwner)) {
        const list = readReceipts(actor.getFlag(SYSTEM_ID, RECEIPT_FLAG));
        if (!list.length) continue;
        await actor.unsetFlag(SYSTEM_ID, RECEIPT_FLAG);
        for (const r of list.slice(-5)) {
            if (r.ok) ui.notifications.info(T('Receipt.ok', { id: r.ticketId ?? '–' }));
            else ui.notifications.warn(T('Receipt.refused', { reason: T(`Rejected.${r.reason}`) }));
        }
    }
}

/** Every client asks through here (op: see rules/tickets/store.mjs applyOp) */
export function ticketOp(op, args = {}) {
    const d = { type: 'ticket-op', op, args, userId: game.user.id, opId: foundry.utils.randomID(16) };
    if (isExecutor()) return shared(d);
    if (!hasGM()) return keepForGM(d);
    return sendRequest(d);
}

/** No GM: the wish waits on the own character (flag), the executor takes it in as soon as a GM is there */
async function keepForGM(d) {
    const actor = game.user.character ?? game.actors.find((a) => a.type === 'acolyte' && a.isOwner);
    if (!actor) return ui.notifications.warn(T('NoCharacter'));
    const r = addWish(actor.getFlag(SYSTEM_ID, OUTBOX_FLAG), { op: d.op, opId: d.opId, userId: d.userId, at: Date.now(), args: d.args });
    if (!r.ok) return ui.notifications.warn(T(r.reason === 'full' ? 'QueueFull' : 'NoGm'));
    await actor.setFlag(SYSTEM_ID, OUTBOX_FLAG, r.queue);
    ui.notifications.info(T('Queued'));
    Hooks.callAll('dhTicketOutboxChanged');
}

let draining = false;
/** Executor: takes the waiting wishes of all characters into the tickets (each leaves the outbox first: it never runs twice) */
export async function drainOutboxes() {
    if (draining || !isExecutor()) return;
    draining = true;
    try {
        for (const actor of game.actors.filter((a) => a.type === 'acolyte')) {
            const wishes = inOrder(actor.getFlag(SYSTEM_ID, OUTBOX_FLAG));
            if (!wishes.length) continue;
            await actor.unsetFlag(SYSTEM_ID, OUTBOX_FLAG);
            let receipts = actor.getFlag(SYSTEM_ID, RECEIPT_FLAG);
            for (const w of wishes) {
                const out = await shared({ type: 'ticket-op', op: w.op, args: w.args, userId: w.userId, opId: w.opId, at: w.at });
                // the answer of the executor is kept for the player (he may be offline now): accepted or refused, and why
                const res = out?.result ?? (out?.status === 'duplicate' ? { ok: true } : { ok: false, reason: 'unknown-op' });
                receipts = addReceipt(receipts, { opId: w.opId, op: w.op, ok: !!res.ok, reason: res.reason, ticketId: res.id ?? Number(w.args?.id) ?? null, title: res.title ?? '', at: Date.now() });
            }
            await actor.setFlag(SYSTEM_ID, RECEIPT_FLAG, receipts);
        }
    } catch (e) {
        console.warn('Dark Heresy 2e | waiting tickets', e);
    } finally {
        draining = false;
    }
}

/** What a report should carry along (so a bug is findable): versions, modules, scene, character */
export function ticketContext() {
    const mods = game.modules.filter((m) => m.active).map((m) => `${m.id} ${m.version ?? ''}`.trim()).slice(0, 25);
    return [`System ${game.system.version} · Foundry ${game.version}`, `${T('CtxScene')}: ${canvas?.scene?.name ?? '–'}`, `${T('CtxCharacter')}: ${game.user.character?.name ?? '–'}`, `${T('CtxModules')}: ${mods.join(', ') || '–'}`].join('\n');
}

/* ----------------------------------- client ----------------------------------- */

let previous = null;

export function registerTickets() {
    previous = currentState();
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'ticket-op' && isExecutor()) shared(data);
        if (data?.type === 'ticket-notice' && data.userId === game.user.id) ui.notifications.warn(T(data.key, data.params));
    });
    ensureBaseline();
    // answers to entries that waited for a GM: shown when this client starts and whenever the character gets one
    setTimeout(showReceipts, 3000);
    // news in the tickets of this user since his last look (he may have been offline when they happened)
    setTimeout(announceUnread, 4000);
    Hooks.on('updateActor', (a, change) => { if (a.isOwner && change?.flags?.[SYSTEM_ID]?.[RECEIPT_FLAG]) showReceipts(); });
    // a GM arrives (or this window is the GM): the waiting wishes of the players are taken in
    const later = () => setTimeout(drainOutboxes, 4500);
    if (game.user.isGM) later();
    Hooks.on('updateUser', (user, change) => { if (change.active === true && user.isGM) later(); });
    const note = { new: 'NoticeNew', comment: 'NoticeComment', status: 'NoticeStatus', assigned: 'NoticeAssigned', change: 'NoticeChange' };
    // the very first save CREATES the setting document (createSetting), later saves update it (updateSetting)
    for (const h of ['createSetting', 'updateSetting']) {
        Hooks.on(h, (s) => {
            if (s.key !== `${SYSTEM_ID}.${TICKETS}`) return;
            const next = currentState();
            for (const d of diffForUser(previous, next, game.user.id, game.user.isGM).slice(0, 3)) ui.notifications.info(T(note[d.kind], { id: d.id, title: d.title }));
            previous = next;
            ui.controls?.render?.();
        });
    }
}
