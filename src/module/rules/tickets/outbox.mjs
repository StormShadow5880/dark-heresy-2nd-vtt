/**
 * Ticket wishes that wait for a GM (pure): without a GM online a wish (new ticket, comment, ...) is kept on the own character (flag) and handed to the
 * executor as soon as a GM is there. The reducer (rules/tickets/store.mjs) decides then, with the time the wish was made.
 */
export const OUTBOX_FLAG = 'ticketOutbox';
export const MAX_OUTBOX = 20;
const MAX_BYTES = 20000;

export function cleanWish(w) {
    if (!w || typeof w !== 'object') return null;
    const op = String(w.op ?? '').slice(0, 40);
    const opId = String(w.opId ?? '').slice(0, 40);
    if (!op || !opId) return null;
    const args = w.args && typeof w.args === 'object' ? w.args : {};
    let size = 0;
    try { size = JSON.stringify(args).length; } catch { return null; }
    if (size > MAX_BYTES) return null;
    return { op, opId, userId: String(w.userId ?? '').slice(0, 40), at: Number(w.at) || 0, args };
}

export const readOutbox = (raw) => (Array.isArray(raw) ? raw.map(cleanWish).filter(Boolean) : []);

export function addWish(list, wish) {
    const q = readOutbox(list);
    const w = cleanWish(wish);
    if (!w) return { ok: false, reason: 'invalid', queue: q };
    if (q.some((x) => x.opId === w.opId)) return { ok: true, repeated: true, queue: q };
    if (q.length >= MAX_OUTBOX) return { ok: false, reason: 'full', queue: q };
    return { ok: true, repeated: false, queue: [...q, w] };
}

/** In the order they were made */
export const inOrder = (list) => readOutbox(list).sort((a, b) => a.at - b.at);

/** The author takes back a wish that is still waiting */
export const dropWish = (list, opId) => readOutbox(list).filter((w) => w.opId !== opId);

/**
 * Receipts: what the executor did with a waiting wish, written to the character that waited, so that a player who was offline when the GM
 * arrived still learns later whether the entry was taken in. { opId, op, ok, reason, ticketId, at }
 */
export const RECEIPT_FLAG = 'ticketReceipts';
export const MAX_RECEIPTS = 30;
export function cleanReceipt(r) {
    if (!r || typeof r !== 'object' || !r.opId) return null;
    return { opId: String(r.opId).slice(0, 40), op: String(r.op ?? '').slice(0, 40), ok: r.ok === true, reason: r.ok === true ? '' : String(r.reason ?? 'unknown-op').slice(0, 40), ticketId: Number.isInteger(r.ticketId) ? r.ticketId : null, title: String(r.title ?? '').slice(0, 120), at: Number(r.at) || 0 };
}
export const readReceipts = (raw) => (Array.isArray(raw) ? raw.map(cleanReceipt).filter(Boolean) : []);
export const addReceipt = (raw, r) => {
    const c = cleanReceipt(r);
    const list = readReceipts(raw).filter((x) => x.opId !== c?.opId);
    return c ? [...list, c].slice(-MAX_RECEIPTS) : list;
};
