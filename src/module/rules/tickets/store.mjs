/**
 * Tickets (bugs, questions, wishes, tasks of the table): the data model and the ONE reducer that decides what an operation does (pure, no Foundry).
 * The executor GM applies `applyOp` and saves the state; players only send wishes (create, comment, edit own, watch ...).
 * State: { v: 1, next, tickets: [ticket] }. A ticket keeps its whole history in `events` (created, changes, comments).
 */
export const STATUSES = Object.freeze(['open', 'progress', 'done', 'wontfix']);
export const TYPES = Object.freeze(['bug', 'question', 'wish', 'task']);
export const PRIORITIES = Object.freeze(['low', 'normal', 'high']);
export const LIMITS = Object.freeze({ title: 120, body: 8000, comment: 4000, labels: 8, label: 24, tickets: 2000, context: 600 });
const CLOSED = new Set(['done', 'wontfix']);
export const isClosed = (t) => CLOSED.has(t.status);

const randomId = () => Math.random().toString(36).slice(2, 10);
const clean = (s, max) => String(s ?? '').replace(/\r/g, '').trim().slice(0, max);

export const emptyState = () => ({ v: 1, next: 1, tickets: [] });

/** Repairs a stored state (a missing field never breaks the window) */
export function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.tickets)) return emptyState();
    const s = structuredClone(raw);
    s.tickets = s.tickets.filter((t) => t && Number.isInteger(t.id)).map((t) => ({
        title: '', body: '', type: 'task', status: 'open', priority: 'normal', labels: [], assignee: null, watchers: [], events: [], context: '', archived: false,
        ...t, labels: Array.isArray(t.labels) ? t.labels : [], watchers: Array.isArray(t.watchers) ? t.watchers : [], events: Array.isArray(t.events) ? t.events : [],
    }));
    s.next = Math.max(Number.isInteger(s.next) ? s.next : 1, ...s.tickets.map((t) => t.id + 1), 1);
    return s;
}

export const findTicket = (state, id) => state.tickets.find((t) => t.id === Number(id));
const normLabels = (list) => [...new Set((Array.isArray(list) ? list : String(list ?? '').split(',')).map((l) => clean(l, LIMITS.label).toLowerCase()).filter(Boolean))].slice(0, LIMITS.labels);
const who = (ctx) => ({ id: ctx.userId, name: ctx.userName ?? '?' });
const touch = (t, ctx, event) => { t.events.push({ id: ctx.newId(), at: ctx.now, by: who(ctx), ...event }); t.updatedAt = ctx.now; };
const watch = (t, userId) => { if (userId && !t.watchers.includes(userId)) t.watchers.push(userId); };

/**
 * @param op { op, args }
 * @param ctx { userId, userName, isGM, now, users?: Set of valid user ids (for assignment), newId? }
 * @returns {{ ok: boolean, reason?: string, state?: object, id?: number }}
 */
export function applyOp(state, { op, args = {} }, ctx = {}) {
    const c = { newId: randomId, now: Date.now(), isGM: false, ...ctx };
    if (!c.userId) return { ok: false, reason: 'forbidden' };
    const s = normalizeState(state);
    if (op === 'create') {
        const title = clean(args.title, LIMITS.title);
        if (!title) return { ok: false, reason: 'title' };
        if (s.tickets.length >= LIMITS.tickets) return { ok: false, reason: 'full' };
        const t = {
            id: s.next, title, body: clean(args.body, LIMITS.body), type: TYPES.includes(args.type) ? args.type : 'task', status: 'open',
            priority: c.isGM && PRIORITIES.includes(args.priority) ? args.priority : 'normal', labels: normLabels(args.labels), assignee: null,
            author: who(c), createdAt: c.now, updatedAt: c.now, watchers: [], events: [], context: clean(args.context, LIMITS.context), archived: false,
        };
        watch(t, c.userId);
        touch(t, c, { kind: 'created' });
        s.tickets.push(t);
        s.next += 1;
        return { ok: true, state: s, id: t.id };
    }
    const t = findTicket(s, args.id);
    if (!t) return { ok: false, reason: 'no-ticket' };
    const author = t.author?.id === c.userId;
    const change = (field, from, to) => touch(t, c, { kind: 'change', field, from, to });

    if (op === 'update') {
        const p = args.patch ?? {};
        if (!c.isGM && !author) return { ok: false, reason: 'forbidden' };
        if ('title' in p) {
            const title = clean(p.title, LIMITS.title);
            if (!title) return { ok: false, reason: 'title' };
            if (title !== t.title) { touch(t, c, { kind: 'edit', field: 'title', from: t.title, to: title }); t.title = title; }
        }
        if ('body' in p) { const body = clean(p.body, LIMITS.body); if (body !== t.body) { t.body = body; touch(t, c, { kind: 'edit', field: 'body' }); } }
        if ('type' in p && TYPES.includes(p.type) && p.type !== t.type) { change('type', t.type, p.type); t.type = p.type; }
        if ('labels' in p) { const l = normLabels(p.labels); if (l.join() !== t.labels.join()) { change('labels', t.labels.join(', '), l.join(', ')); t.labels = l; } }
        if (('priority' in p || 'assignee' in p) && !c.isGM) return { ok: false, reason: 'gm-only' };
        if ('priority' in p && PRIORITIES.includes(p.priority) && p.priority !== t.priority) { change('priority', t.priority, p.priority); t.priority = p.priority; }
        if ('assignee' in p) {
            const a = p.assignee || null;
            if (a && c.users && !c.users.has(a)) return { ok: false, reason: 'user' };
            if (a !== t.assignee) { change('assignee', t.assignee, a); t.assignee = a; watch(t, a); }
        }
    } else if (op === 'status') {
        if (!STATUSES.includes(args.status)) return { ok: false, reason: 'status' };
        if (!c.isGM && !(author && ['open', 'done'].includes(args.status))) return { ok: false, reason: 'forbidden' };
        if (args.status !== t.status) { change('status', t.status, args.status); t.status = args.status; }
    } else if (op === 'comment') {
        const text = clean(args.text, LIMITS.comment);
        if (!text) return { ok: false, reason: 'text' };
        touch(t, c, { kind: 'comment', text });
        watch(t, c.userId);
    } else if (op === 'editComment' || op === 'deleteComment') {
        const e = t.events.find((x) => x.id === args.eventId && x.kind === 'comment');
        if (!e) return { ok: false, reason: 'no-comment' };
        if (!c.isGM && e.by?.id !== c.userId) return { ok: false, reason: 'forbidden' };
        if (op === 'deleteComment') t.events = t.events.filter((x) => x !== e);
        else {
            const text = clean(args.text, LIMITS.comment);
            if (!text) return { ok: false, reason: 'text' };
            e.text = text;
            e.edited = c.now;
        }
        t.updatedAt = c.now;
    } else if (op === 'delete') {
        // the GM may remove any ticket; the author only a ticket of his own that nobody else has answered or taken up (a mistake he made)
        const others = t.events.some((e) => e.kind === 'comment' && e.by?.id !== c.userId);
        if (!c.isGM && !(author && t.status === 'open' && !others && !t.assignee)) return { ok: false, reason: 'forbidden' };
        s.tickets = s.tickets.filter((x) => x !== t);
        return { ok: true, state: s, id: t.id, deleted: true };
    } else if (op === 'watch') watch(t, c.userId);
    else if (op === 'unwatch') t.watchers = t.watchers.filter((w) => w !== c.userId);
    else if (op === 'archive' || op === 'unarchive') {
        if (!c.isGM) return { ok: false, reason: 'gm-only' };
        t.archived = op === 'archive';
        touch(t, c, { kind: 'change', field: 'archived', from: String(!t.archived), to: String(t.archived) });
    } else return { ok: false, reason: 'unknown-op' };
    return { ok: true, state: s, id: t.id };
}
