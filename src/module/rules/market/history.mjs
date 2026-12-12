/**
 * Manufactorum: the trade history and the undo of a purchase or a sale (pure). A GM may undo a booking; the undo is a booking of its own
 * (refund / take back, with its own id), never an edit of the old one, and it is refused when the goods or the money are no longer there.
 * Entry: { id, kind: 'buy'|'sell', at (world time), actorId, actorName, userName, locationName, lines [{ name, qty, unit, sum }], total,
 *          created [{ id, name, qty }] (buy), removed { itemId, name, qty } (sell), undoneAt|null }
 * The data to restore a sold item (a snapshot of the item) is kept apart from the entry (GM only, see history-service.mjs).
 */
export const HISTORY_LIMIT = 200;
export const emptyHistory = () => ({ entries: [] });

export function newEntry(e) {
    return { undoneAt: null, lines: [], created: [], removed: null, ...e };
}
export const appendEntry = (history, entry) => ({ ...history, entries: [...history.entries, entry].slice(-HISTORY_LIMIT) });
export const markUndone = (history, id, at) => ({ ...history, entries: history.entries.map((e) => (e.id === id ? { ...e, undoneAt: at } : e)) });
export const findEntry = (history, id) => history.entries.find((e) => e.id === id) ?? null;

/** What a user may see: the GM everything, a player the entries of the characters they own; newest first */
export const visibleTo = (history, { isGM, actorIds = [] }) => [...history.entries].filter((e) => isGM || actorIds.includes(e.actorId)).reverse();

/**
 * Undo of a purchase: the Solar total comes back, the created items go. Only when every created item is still there with at least the bought
 * quantity (a used or sold item cannot be undone silently).
 * @param items Map itemId -> quantity now (items of the character)
 * @returns {{ ok, reason?: 'undone'|'wrong-kind'|'items-gone'|'items-changed', refund?, ops? }}
 */
export function planUndoBuy({ entry, items }) {
    if (!entry || entry.kind !== 'buy') return { ok: false, reason: 'wrong-kind' };
    if (entry.undoneAt != null) return { ok: false, reason: 'undone' };
    const ops = [];
    for (const c of entry.created) {
        const have = items.get(c.id);
        if (have === undefined) return { ok: false, reason: 'items-gone' };
        if (have < c.qty) return { ok: false, reason: 'items-changed' };
        ops.push({ itemId: c.id, remove: c.qty, destroy: have === c.qty });
    }
    return { ok: true, refund: entry.total, ops };
}

/**
 * Undo of a sale: the Solar proceeds are taken back (the character must still have them), the item comes back.
 * @param balance Solar of the character now
 * @param existing quantity of the sold item if it still exists (a partial sale), else null
 */
export function planUndoSell({ entry, balance, existing = null }) {
    if (!entry || entry.kind !== 'sell') return { ok: false, reason: 'wrong-kind' };
    if (entry.undoneAt != null) return { ok: false, reason: 'undone' };
    if (!(Number(balance) >= entry.total)) return { ok: false, reason: 'funds', total: entry.total, balance };
    return { ok: true, take: entry.total, restore: existing === null ? 'create' : 'quantity', qty: entry.removed.qty };
}
