/**
 * Manufactorum: reading a shared world setting right after it was written. `game.settings.set` resolves before every client (also this one) has
 * the new value in its cache, so two requests that follow each other on the executor could read the OLD state (the second shopper then sees
 * "not found" although the first one just found the item). The executor keeps its own newest copy and numbers every write (`rev`);
 * a read takes whichever copy has the higher number.
 */
import { SYSTEM_ID } from '../system-id.mjs';

const mem = new Map();

export function readFresh(key, empty) {
    const s = { ...empty, ...(game.settings.get(SYSTEM_ID, key) ?? {}) };
    const m = mem.get(key);
    return m && (Number(m.rev) || 0) > (Number(s.rev) || 0) ? { ...empty, ...m } : s;
}

export async function writeFresh(key, state) {
    const next = { ...state, rev: (Number(state.rev) || 0) + 1 };
    mem.set(key, next);
    await game.settings.set(SYSTEM_ID, key, next);
    return next;
}
