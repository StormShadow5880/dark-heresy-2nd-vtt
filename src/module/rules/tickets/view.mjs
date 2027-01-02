/**
 * Tickets: what the window shows without Foundry (pure, tested): filters, "mine", unread markers, counters, the diff for notices, rich text.
 */
import { isClosed } from './store.mjs';

export const isMine = (t, userId) => t.author?.id === userId || t.assignee === userId || t.watchers.includes(userId);
const lastBy = (t) => t.events[t.events.length - 1]?.by?.id ?? t.author?.id;

/** seen = { since, ids: { id: ts } } (client setting): unread = changed by somebody else after the baseline / after the last look */
export function isUnread(t, seen, userId) {
    if (lastBy(t) === userId) return false;
    const mark = Math.max(Number(seen?.since) || 0, Number(seen?.ids?.[t.id]) || 0);
    return (t.updatedAt ?? 0) > mark;
}

/**
 * filter: { scope: 'mine' | 'all' | 'unread', status: 'active' (open or in progress) | 'closed' (done or dropped) | 'any' | exactly one status ('open', 'progress', 'done', 'wontfix'), type, label, assignee, archived, q }
 * Newest change first.
 */
export function listTickets(state, filter = {}, me = {}, seen = null) {
    const f = { scope: 'all', status: 'any', ...filter };
    const q = String(f.q ?? '').trim().toLowerCase();
    const byNumber = /^#?(\d+)$/.exec(q);
    return state.tickets.filter((t) => {
        if (!!t.archived !== !!f.archived) return false;
        if (f.scope === 'mine' && !isMine(t, me.userId)) return false;
        if (f.scope === 'unread' && !isUnread(t, seen, me.userId)) return false;
        if (f.status === 'active' && isClosed(t)) return false;
        if (f.status === 'closed' && !isClosed(t)) return false;
        if (!['any', 'active', 'closed'].includes(f.status) && t.status !== f.status) return false;
        if (f.type && t.type !== f.type) return false;
        if (f.label && !t.labels.includes(f.label)) return false;
        if (f.assignee && t.assignee !== f.assignee) return false;
        if (q) {
            if (byNumber) return t.id === Number(byNumber[1]);
            const hay = `${t.title} ${t.body} ${t.labels.join(' ')} ${t.events.filter((e) => e.kind === 'comment').map((e) => e.text).join(' ')}`.toLowerCase();
            return q.split(/\s+/).every((w) => hay.includes(w));
        }
        return true;
    }).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export function counts(state, me, seen) {
    const live = state.tickets.filter((t) => !t.archived);
    return {
        open: live.filter((t) => !isClosed(t)).length,
        mine: live.filter((t) => isMine(t, me.userId) && !isClosed(t)).length,
        unread: live.filter((t) => isUnread(t, seen, me.userId)).length,
        all: live.length,
    };
}

export const labelsUsed = (state) => [...new Set(state.tickets.flatMap((t) => t.labels))].sort();

/** What changed for somebody who follows tickets: [{ id, title, kind: 'new'|'comment'|'status'|'assigned' }], only changes by OTHERS on tickets of `me` */
export function diffForUser(prev, next, userId, isGM = false) {
    const out = [];
    if (!prev) return out;
    const had = new Map(prev.tickets.map((t) => [t.id, t]));
    for (const t of next.tickets) {
        const old = had.get(t.id);
        const fresh = old ? t.events.slice(old.events.length) : t.events;
        const others = fresh.filter((e) => e.by?.id !== userId);
        if (!others.length || t.archived) continue;
        if (!old) { if (isGM || t.assignee === userId) out.push({ id: t.id, title: t.title, kind: isGM ? 'new' : 'assigned' }); continue; }
        if (!isMine(t, userId)) continue;
        const e = others[others.length - 1];
        out.push({ id: t.id, title: t.title, kind: e.kind === 'comment' ? 'comment' : e.field === 'status' ? 'status' : e.field === 'assignee' && t.assignee === userId ? 'assigned' : 'change' });
    }
    return out;
}

/**
 * Who should hear about what when he comes back: the tickets that changed after his last look, by somebody else.
 * A player: only tickets that are his (author, assignee, watcher); the GM: every ticket. Newest first.
 */
export function unreadFor(state, { userId, isGM = false }, seen) {
    return state.tickets.filter((t) => !t.archived && (isGM || isMine(t, userId)) && isUnread(t, seen, userId)).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

/**
 * The status filter a tab starts with: "Mine" shows EVERY status (a player keeps seeing his ticket when it is set to done and can filter himself),
 * the other tabs hide what is finished.
 */
export const defaultStatus = (scope) => (scope === 'mine' ? 'any' : 'active');
