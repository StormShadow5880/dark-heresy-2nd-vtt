/**
 * Who wins the opposed test of a psychic power (DH2 core rules, opposed tests, p. 24 – only the order is implemented, no rule text):
 * 1. only one test succeeds  2. both succeed: more degrees of success  3. equal: higher characteristic bonus of the characteristic used
 * 4. equal: lower d100 roll  5. both fail: no result (the GM may let both roll again).  Pure function.
 * Each side: { success, degrees, bonus, roll }.
 */
export function psychicOpposedWinner(attacker, defender) {
    const a = attacker ?? {};
    const d = defender ?? {};
    if (!a.success && !d.success) return { winner: 'none', reason: 'both-failed' };
    if (a.success !== d.success) return { winner: a.success ? 'attacker' : 'defender', reason: 'only-success' };
    const by = (x, y, reason, lowerWins = false) => {
        const nx = Number(x), ny = Number(y);
        if (!Number.isFinite(nx) || !Number.isFinite(ny) || nx === ny) return null;
        return { winner: (nx > ny) !== lowerWins ? 'attacker' : 'defender', reason };
    };
    return by(a.degrees, d.degrees, 'degrees') ?? by(a.bonus, d.bonus, 'bonus') ?? by(a.roll, d.roll, 'roll', true) ?? { winner: 'none', reason: 'tie' };
}

const REASONS = {
    'only-success': 'only one test succeeded',
    degrees: 'more degrees of success',
    bonus: 'equal degrees, higher characteristic bonus',
    roll: 'equal degrees and bonus, lower roll',
    'both-failed': 'both tests failed: no result (the GM may let both roll again)',
    tie: 'complete tie: the GM decides',
};
export const reasonText = (reason) => REASONS[reason] ?? '';
