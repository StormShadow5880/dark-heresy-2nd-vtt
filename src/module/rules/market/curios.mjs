/**
 * Curios (pure): small keepsakes of the MRG, rolled on a D100 table and handed out by the GM. They are no goods: no price, no trade.
 * The table (pack mrg-tables) has one result per number 1..100; each curio item carries its number in `flags.dark-heresy-2nd.mrg.d100`.
 */
import { mrgOf } from './mrg.mjs';

export const isCurio = (raw) => Number.isInteger(mrgOf(raw)?.d100) && mrgOf(raw).d100 >= 1 && mrgOf(raw).d100 <= 100;

/** Map number (1..100) -> curio entry; refuses doubles and gaps so a roll always finds exactly one curio */
export function curioIndex(entries) {
    const map = new Map();
    for (const e of entries) {
        const n = mrgOf(e)?.d100;
        if (!Number.isInteger(n) || n < 1 || n > 100 || map.has(n)) return null;
        map.set(n, e);
    }
    return map.size === 100 ? map : null;
}

/** A valid result of a D100 roll */
export const validRoll = (n) => Number.isInteger(n) && n >= 1 && n <= 100;
