/**
 * State of a modification with charges or an active mode (pure): { active, charges }, stored as flag `modState` on the installed item.
 * unit 'activation' (Tox Dispenser): switching it on uses one charge; unit 'round' (Warpleech Canister): each round fired while it is active uses one.
 */
export const initial = (max) => ({ active: false, charges: Math.max(0, Math.trunc(Number(max)) || 0) });

const clamp = (state, max) => ({ active: !!state?.active, charges: Math.max(0, Math.min(Number(max) || 0, Math.trunc(Number(state?.charges ?? max)) )) });

/** Switch on. @returns {{ok, state, reason?}} */
export function activate(state, { max, unit }) {
    const s = clamp(state, max);
    if (s.active) return { ok: false, state: s, reason: 'Already active.' };
    if (s.charges <= 0) return { ok: false, state: s, reason: 'No charges left: refill it first.' };
    return { ok: true, state: { active: true, charges: unit === 'activation' ? s.charges - 1 : s.charges } };
}

export const deactivate = (state, { max }) => ({ ok: true, state: { ...clamp(state, max), active: false } });

/** Rounds fired while active (unit 'round'): charges go down, the mode ends at 0. Nothing for other units or an inactive modification. */
export function spendRounds(state, { max, unit }, rounds) {
    const s = clamp(state, max);
    if (unit !== 'round' || !s.active) return { state: s, spent: 0 };
    const spent = Math.min(s.charges, Math.max(0, Math.trunc(Number(rounds)) || 0));
    const charges = s.charges - spent;
    return { state: { active: charges > 0, charges }, spent };
}

/** An undone attack (re-roll, refund) gives the rounds back */
export function refundRounds(state, { max, unit }, spent) {
    const s = clamp(state, max);
    if (unit !== 'round') return s;
    return { active: s.active || spent > 0 ? true : s.active, charges: Math.min(max, s.charges + Math.max(0, Math.trunc(Number(spent)) || 0)) };
}

export const refill = ({ max }) => ({ active: false, charges: Math.trunc(Number(max)) || 0 });
