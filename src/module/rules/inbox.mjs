/**
 * GM inbox (pure, tested): everything that waits for a decision of the GM, as one list.
 * Sources: EP requests (chat cards), Elite Advance petitions, market orders that need attention, unclear bookings, tickets.
 * The sources are read in ui/gm-dashboard.mjs; here they are turned into plain items { id, kind, title, who, detail, at, actions, urgent }.
 * An action is { id, kind }: 'approve' | 'reject' | 'open' (the decision itself is made by the dashboard through the owner of the data).
 */
export const KINDS = ['xp', 'elite', 'order', 'op', 'ticket'];
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const text = (v, max = 200) => String(v ?? '').slice(0, max);

export const xpItem = ({ messageId, request: r, at = 0 }) => ({
    id: `xp:${messageId}`, kind: 'xp', title: `${num(r.amount)} EP`, who: text(r.actorName), by: text(r.userName), detail: text(r.note, 300), at: num(at),
    amount: num(r.amount), ref: { messageId }, actions: ['approve', 'reject'],
});

export const eliteItem = ({ actorId, actorName, request: r }) => ({
    id: `elite:${actorId}:${r.id}`, kind: 'elite', title: text(r.name, 80), who: text(actorName), by: text(r.userName), detail: `${num(r.cost)} EP${r.note ? ` · ${text(r.note, 200)}` : ''}`, at: num(r.requestedAt),
    ref: { actorId, requestId: r.id }, actions: r.status === 'pending' ? ['approve', 'reject', 'open'] : ['open'], busy: r.status === 'applying',
});

/** statuses that need the GM: approval (a once-release), conflict (limited stock), requisition, priceChanged (waits for the player) */
export const ORDER_STATUSES = ['approval', 'conflict', 'requisition', 'priceChanged'];
export const orderItem = ({ actorId, actorName, request: r, record }) => ({
    id: `order:${r.orderId}`, kind: 'order', title: `${num(r.quantity) || 1}× ${text(r.name, 80)}`, who: text(actorName), by: '', detail: record.status, status: record.status, at: num(r.at ?? r.createdAt),
    ref: { orderId: r.orderId, actorId }, actions: record.status === 'approval' ? ['approve', 'reject', 'open'] : ['open'], urgent: record.status === 'conflict',
});

export const opItem = (o) => ({ id: `op:${o.id}`, kind: 'op', title: text(o.label || o.kind, 120), who: '', by: '', detail: '', at: num(o.at), ref: { id: o.id }, actions: ['booked', 'notBooked'] });

export const ticketItem = ({ open, unread }) => (open || unread ? { id: 'ticket:all', kind: 'ticket', title: '', who: '', by: '', detail: '', at: 0, open: num(open), unread: num(unread), ref: {}, actions: ['open'] } : null);

/** Sorted: urgent first, then the oldest (it waited longest); tickets last. */
export function buildInbox(items) {
    const list = items.filter(Boolean);
    const rank = (i) => (i.kind === 'ticket' ? 2 : i.urgent ? 0 : 1);
    list.sort((a, b) => rank(a) - rank(b) || a.at - b.at || a.id.localeCompare(b.id));
    const counts = Object.fromEntries(KINDS.map((k) => [k, list.filter((i) => i.kind === k).length]));
    // tickets count by what is open, the others one each
    const total = list.filter((i) => i.kind !== 'ticket').length + (list.find((i) => i.kind === 'ticket') ? 1 : 0);
    return { list, counts, total };
}
