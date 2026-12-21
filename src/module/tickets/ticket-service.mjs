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
import { counts, diffForUser } from '../rules/tickets/view.mjs';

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
    const r = applyOp(currentState(), { op: d.op, args: d.args ?? {} }, { userId: user.id, userName: user.name, isGM: user.isGM, now: Date.now(), users: new Set(game.users.map((u) => u.id)) });
    if (!r.ok) return notice(d.userId, `Rejected.${r.reason}`);
    await save(r.state);
}

const shared = (d) => enqueue(() => runOnce({ id: d.opId, kind: 'tickets', label: d.op }, () => run(d)));

/** Every client asks through here (op: see rules/tickets/store.mjs applyOp) */
export function ticketOp(op, args = {}) {
    const d = { type: 'ticket-op', op, args, userId: game.user.id, opId: foundry.utils.randomID(16) };
    if (isExecutor()) return shared(d);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    return sendRequest(d);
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
