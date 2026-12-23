/**
 * Experience request of a player (pure). A player cannot give himself EP: the sheet button files a request (amount and a reason) that the GM sees on a chat card
 * and approves or rejects. The state lives on the card; only the first decision counts (a second click, a second GM window or a re-render change nothing).
 * `status`: 'open' -> 'approved' | 'rejected'.
 */
export const MAX_AMOUNT = 100000;

const whole = (n) => { const x = Number(n); return Number.isFinite(x) ? Math.floor(x) : NaN; };

/** @returns {{ok:true, request:object}|{ok:false, reason:string}} the reason is mandatory: the GM has to know what the EP are for */
export function newRequest({ amount, note, actorUuid, actorName, userId, userName }) {
    const a = whole(amount);
    if (!(a >= 1) || a > MAX_AMOUNT) return { ok: false, reason: 'Enter a positive EP amount.' };
    const n = String(note ?? '').trim();
    if (!n) return { ok: false, reason: 'Say what the EP are for: the GM needs a reason.' };
    if (!actorUuid || !userId) return { ok: false, reason: 'No character.' };
    return { ok: true, request: { status: 'open', amount: a, note: n.slice(0, 300), actorUuid, actorName: String(actorName ?? ''), userId, userName: String(userName ?? '') } };
}

/** The GM decides once; `amount` may be corrected by the GM when approving (a positive whole number) */
export function decide(request, { approve, by, amount = null }) {
    if (!request || request.status !== 'open') return { ok: false, reason: 'Already decided.', request };
    if (!approve) return { ok: true, request: { ...request, status: 'rejected', decidedBy: by ?? '' }, award: 0 };
    const a = amount == null || amount === '' ? request.amount : whole(amount);
    if (!(a >= 1) || a > MAX_AMOUNT) return { ok: false, reason: 'Enter a positive EP amount.', request };
    return { ok: true, request: { ...request, status: 'approved', decidedBy: by ?? '', granted: a }, award: a };
}

/** The note that goes into the experience log */
export const logNote = (r) => `Requested by ${r.userName || 'a player'}: ${r.note}${r.granted && r.granted !== r.amount ? ` (asked ${r.amount} EP)` : ''}`;
