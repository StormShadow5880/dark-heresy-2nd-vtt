/**
 * Solar: the money of a character as one whole number (project rule, not a Dark Heresy rule). No coins as items.
 * An account is { balance, log }. Every booking has an id; a booking with an id that is in the log is refused, so a double click, a repeated
 * request or a second client cannot book twice. The balance never goes below 0 and amounts are positive whole numbers.
 */
export const LOG_LIMIT = 60;
export const KINDS = ['earn', 'spend', 'out', 'in'];

/** A positive whole amount, or null */
export function amountOf(value) {
    const text = String(value ?? '').trim();
    if (!/^\d+$/.test(text)) return null;
    const n = Number(text);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export const balanceOf = (account) => (Number.isSafeInteger(Number(account?.balance)) && Number(account.balance) >= 0 ? Number(account.balance) : 0);

/**
 * One booking: kind 'earn' (income) and 'in' (transfer in) add, 'spend' and 'out' (transfer out) take away.
 * @returns { ok, reason?, account? } reason: 'amount' | 'kind' | 'id' | 'duplicate' | 'funds'
 */
export function book(account, { id, kind, amount, who = '', note = '', at = null, meta = null }) {
    if (!KINDS.includes(kind)) return { ok: false, reason: 'kind' };
    const n = amountOf(amount);
    if (n === null) return { ok: false, reason: 'amount' };
    if (!id) return { ok: false, reason: 'id' };
    const log = account?.log ?? [];
    if (log.some((e) => e.id === id && e.kind === kind)) return { ok: false, reason: 'duplicate' };
    const before = balanceOf(account);
    const delta = kind === 'earn' || kind === 'in' ? n : -n;
    if (before + delta < 0) return { ok: false, reason: 'funds' };
    if (!Number.isSafeInteger(before + delta)) return { ok: false, reason: 'amount' };
    const entry = { id, kind, amount: n, who, note, at, balance: before + delta, ...(meta ? { meta } : {}) };
    return { ok: true, account: { balance: before + delta, log: [...log, entry].slice(-LOG_LIMIT) } };
}

/** Takes a booking back (a transfer whose second half failed): removes its log entry and restores the amount */
export function unbook(account, id, kind) {
    const log = account?.log ?? [];
    const entry = log.find((e) => e.id === id && e.kind === kind);
    if (!entry) return { ok: false, account };
    const delta = kind === 'earn' || kind === 'in' ? -entry.amount : entry.amount;
    return { ok: true, account: { balance: Math.max(0, balanceOf(account) + delta), log: log.filter((e) => e !== entry) } };
}
