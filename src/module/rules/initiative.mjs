/**
 * Initiative (pure). Constant Vigilance: two dice, the higher counts; the Initiative Bonus comes from Intelligence or Perception instead of Agility.
 * "Constant Vigilance (Intelligence)" names the one; without a name the better of the two is taken. The base is not changed for anybody else.
 */
import { namedTalents } from './test-offers.mjs';

const KEYS = { intelligence: 'intelligence', int: 'intelligence', perception: 'perception', per: 'perception' };

/**
 * @param p { items, characteristics: { key: { bonus } }, characteristic (stored), base (stored dice, "1d10") }
 * @returns {{ base: string, bonus: number, characteristic: string, note: string }}
 */
export function initiativeFor({ items = [], characteristics = {}, characteristic = 'agility', base = '1d10' } = {}) {
    const own = (characteristics[characteristic]?.bonus) ?? 0;
    const t = namedTalents(items).find((x) => x.base === 'constantvigilance');
    if (!t) return { base, bonus: own, characteristic, note: '' };
    const named = KEYS[String(t.spec ?? '').toLowerCase().trim()];
    const options = named ? [named] : ['intelligence', 'perception'];
    const best = options.map((k) => ({ k, b: Number(characteristics[k]?.bonus) || 0 })).sort((a, c) => c.b - a.b)[0];
    const useIt = best.b > own;
    const doubled = /^\d*d\d+$/i.test(String(base)) ? `2${String(base).replace(/^\d*/, '')}kh` : base;
    return {
        base: doubled,
        bonus: useIt ? best.b : own,
        characteristic: useIt ? best.k : characteristic,
        note: `Constant Vigilance: two dice, the higher counts${useIt ? `; ${best.k} bonus ${best.b} instead of ${characteristic} bonus ${own}` : ''}.`,
    };
}
