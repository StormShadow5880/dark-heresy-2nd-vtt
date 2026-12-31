/**
 * Rites of Banishment (Enemies Beyond p. 61, pure): once per round, as a Half Action; until the beginning of his next turn Daemons within twice
 * the Willpower Bonus (metres) of the character suffer -10 on Willpower tests. The text prints "a 10 penalty"; the sign is read as -10.
 */
import { hasTalent } from './talent-query.mjs';

export const PENALTY = -10;

export const banishmentRadius = (willpowerBonus) => 2 * Math.max(0, Math.trunc(Number(willpowerBonus)) || 0);
export const isDaemon = (traitNames = []) => traitNames.some((n) => /^daemonic$/i.test(String(n ?? '').trim()));
export const banishmentRecord = ({ radius = 0, combatId = null, by = '' } = {}) => ({ radius: Number(radius) || 0, combatId: combatId ?? null, by });

export function banishmentStart({ talents = [], active = false } = {}) {
    if (!hasTalent(talents, 'Rites of Banishment')) return { ok: false, reason: 'no Rites of Banishment' };
    if (active) return { ok: false, reason: 'already spoken this round (it lasts until the beginning of the next turn)' };
    return { ok: true, reason: '' };
}

/** The records (with the distance of the Daemon to each) that act on a Willpower test of this creature; the penalty does not stack */
export function banishmentPenalty({ daemon = false, charKey = null, records = [] } = {}) {
    if (!daemon || charKey !== 'willpower') return 0;
    return records.some((r) => Number.isFinite(Number(r.distance)) && Number(r.distance) <= Number(r.radius)) ? PENALTY : 0;
}
