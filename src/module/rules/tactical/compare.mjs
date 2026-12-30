/**
 * The comparison of two tests (Core Rulebook p. 24), pure. Used by Interaction Attack.
 *  1. a success beats a failure
 *  2. two successes: more degrees, then the higher characteristic bonus, then the LOWER roll
 *  3. two failures: the GM decides between a draw and a repeat of both tests (a repeat costs no second action)
 *  4. everything equal: the GM decides
 * The net degrees of a won comparison are the degrees of the winner minus the degrees of a successful loser (a failure counts 0); a won
 * comparison is worth at least 1 (house rule of the project: the minimum level at a win on a tie-break).
 * @param a, b { success, ruleDos, bonus (characteristic bonus), roll }
 * @returns {{ winner: 'a'|'b'|null, needsGm: boolean, options: string[], reason, net }}
 */
export function compareTests(a, b) {
    const ra = Number(a?.rule ?? a?.ruleDos) || 0;
    const rb = Number(b?.rule ?? b?.ruleDos) || 0;
    const win = (w, reason) => {
        const loserOk = (w === 'a' ? b : a)?.success;
        const wd = w === 'a' ? ra : rb;
        const ld = loserOk ? (w === 'a' ? rb : ra) : 0;
        return { winner: w, needsGm: false, options: [], reason, net: Math.max(1, wd - ld) };
    };
    if (a?.success && !b?.success) return win('a', 'success-beats-failure');
    if (!a?.success && b?.success) return win('b', 'success-beats-failure');
    if (!a?.success && !b?.success) return { winner: null, needsGm: true, options: ['draw', 'repeat'], reason: 'both-failed', net: 0 };
    if (ra !== rb) return win(ra > rb ? 'a' : 'b', 'degrees');
    const ba = Number(a.bonus) || 0;
    const bb = Number(b.bonus) || 0;
    if (ba !== bb) return win(ba > bb ? 'a' : 'b', 'characteristic-bonus');
    const la = Number(a.roll);
    const lb = Number(b.roll);
    if (Number.isFinite(la) && Number.isFinite(lb) && la !== lb) return win(la < lb ? 'a' : 'b', 'lower-roll');
    return { winner: null, needsGm: true, options: ['draw', 'repeat'], reason: 'tie', net: 0 };
}
