/**
 * Manufactorum 2.0: the global trade mode (pure). The GM sets it at the Imperial Clock; it belongs to the ACTIVE market and is closed whenever the
 * market changes. Persisted in the public half of the market state: `trade: { mode, exceptions: [{ id, actorId, mode, locationId, visitId }] }`.
 *
 *   closed  - browsing only (catalogue, quality preview); a waiting order may be cancelled
 *   orders  - plus: place orders, prepare a requisition, ask the GM; nothing is booked
 *   open    - plus: buy and sell directly, execute a requisition (needs a GM window that executes)
 * Open without a GM present counts as `orders` (the effective mode). A closed market never opens because the GM is away.
 * An exception lets ONE character trade as if the market were in another mode; it is bound to the character, the market and the visit,
 * can be withdrawn at any time and ends with the market change.
 */
export const MODES = Object.freeze(['closed', 'orders', 'open']);
export const emptyTrade = () => ({ mode: 'closed', exceptions: [] });

export const normalizeMode = (m) => (MODES.includes(m) ? m : 'closed');

/** What each mode allows (the matrix of the order, chapter 7.2) */
export const ACTIONS = Object.freeze({
    browse: ['closed', 'orders', 'open'],
    preview: ['closed', 'orders', 'open'],
    cancelOrder: ['closed', 'orders', 'open'],
    order: ['orders', 'open'],
    check: ['orders', 'open'], // a new availability roll (also a requisition-like step): not while the trade is closed
    requisitionPrepare: ['orders', 'open'],
    gmRequest: ['orders', 'open'],
    buy: ['open'],
    sell: ['open'],
    requisitionExecute: ['open'],
});

/** Which action a client request is (the executor checks this again for every request) */
export const ACTION_OF_REQUEST = Object.freeze({
    'market-check': 'check',
    'market-preroll': 'check',
    'market-undo': 'browse',
    'market-order': 'buy',
    'market-service': 'buy',
    'sale-search': 'sell',
    'sale-push': 'sell',
    'sale-accept': 'sell',
    'sale-cancel': 'cancelOrder',
    'acq-request': 'requisitionPrepare',
    'acq-approve': 'requisitionExecute',
    'acq-decline': 'browse',
});

/**
 * The mode that counts now.
 * @param trade stored { mode, exceptions }
 * @param hasLocation an active location with a valid market profile exists (no location, no global trade)
 * @param gmPresent a GM window can execute
 * @param actorId the character (an exception applies to this one only)
 * @param market { locationId, visitId } of the active market
 */
export function effectiveMode({ trade, hasLocation, gmPresent, actorId = null, market = {} }) {
    if (!hasLocation) return 'closed';
    const t = trade ?? emptyTrade();
    const own = actorId ? (t.exceptions ?? []).find((x) => x.actorId === actorId && x.locationId === market.locationId && x.visitId === market.visitId) : null;
    // an exception raises the mode of that one character; it never lowers it
    const wanted = own ? MODES[Math.max(MODES.indexOf(normalizeMode(t.mode)), MODES.indexOf(normalizeMode(own.mode)))] : normalizeMode(t.mode);
    return wanted === 'open' && !gmPresent ? 'orders' : wanted;
}

export const mayDo = (mode, action) => (ACTIONS[action] ?? []).includes(mode);

/** The user-facing reason a request was refused: a key of DH2.Market.TradeMode.Refused.* */
export const refusedKey = (action) => (['order', 'requisitionPrepare', 'gmRequest', 'check'].includes(action) ? 'orders' : action);

export function setMode(trade, mode) {
    if (!MODES.includes(mode)) return trade ?? emptyTrade();
    return { ...(trade ?? emptyTrade()), mode };
}

/** An exception for one character (mode 'orders' or 'open'); one per character */
export function grantException(trade, { id, actorId, mode, locationId, visitId }) {
    if (!actorId || !locationId || !visitId || !['orders', 'open'].includes(mode)) return trade ?? emptyTrade();
    const t = trade ?? emptyTrade();
    return { ...t, exceptions: [...(t.exceptions ?? []).filter((x) => x.actorId !== actorId), { id, actorId, mode, locationId, visitId }] };
}
export const revokeException = (trade, id) => ({ ...(trade ?? emptyTrade()), exceptions: (trade?.exceptions ?? []).filter((x) => x.id !== id) });

/** The market changed (another place or a new visit): closed, every exception gone */
export const afterMarketChange = (before, after) => (before.activeId !== after.activeId || before.visit?.visitId !== after.visit?.visitId ? emptyTrade() : null);
