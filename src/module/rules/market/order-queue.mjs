/**
 * Orders that wait for a GM (pure): when no GM is online a player's order is kept on the own character (flag) and run
 * by the executor as soon as a GM is there, with all the usual checks of that moment (price, availability, stock, Solar, the market of the
 * order must still be the active one). Nothing is booked while it waits.
 */
export const QUEUE_FLAG = 'marketQueue';
/** At most 15 items (order lines) wait for the GM per character, in any number of orders */
export const MAX_QUEUED = 15;
export const linesOfQueue = (list) => readQueue(list).reduce((n, e) => n + e.lines.length, 0);

const text = (v, n = 80) => String(v ?? '').slice(0, n);

/** A stored entry cleaned up; null when it cannot be an order */
export function cleanEntry(e) {
    if (!e || typeof e !== 'object') return null;
    const lines = (Array.isArray(e.lines) ? e.lines : []).map((l) => ({ key: text(l?.key, 200), name: text(l?.name), qty: Math.trunc(Number(l?.qty)), ...(l?.profile ? { profile: text(l.profile) } : {}), ...(l?.quality ? { quality: text(l.quality, 12) } : {}) })).filter((l) => l.key && Number.isFinite(l.qty) && l.qty > 0);
    if (!text(e.orderId, 40) || !lines.length) return null;
    return { orderId: text(e.orderId, 40), userId: text(e.userId, 40), stamp: e.stamp ?? null, at: Number(e.at) || 0, lines };
}

export const readQueue = (raw) => (Array.isArray(raw) ? raw.map(cleanEntry).filter(Boolean) : []);

/** Adds an order; the same order id is kept once; at most 15 item lines wait per character (all orders together) */
export function enqueueOrder(list, entry) {
    const q = readQueue(list);
    const e = cleanEntry(entry);
    if (!e) return { ok: false, reason: 'invalid', queue: q };
    if (q.some((x) => x.orderId === e.orderId)) return { ok: true, repeated: true, queue: q };
    if (linesOfQueue(q) + e.lines.length > MAX_QUEUED) return { ok: false, reason: 'full', queue: q };
    return { ok: true, repeated: false, queue: [...q, e] };
}

export const withdrawOrder = (list, orderId) => readQueue(list).filter((x) => x.orderId !== orderId);

/** The orders to run now, in the order they were made; what is left in the queue after taking them */
export const takeAll = (list) => ({ run: readQueue(list).sort((a, b) => a.at - b.at), rest: [] });

/** One line of text for the GM: "2x Lasgun, 1x Flak Vest" */
export const summaryOf = (entry) => (entry?.lines ?? []).map((l) => `${l.qty}x ${l.name || '?'}`).join(', ');
