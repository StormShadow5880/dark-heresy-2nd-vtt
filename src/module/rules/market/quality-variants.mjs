/**
 * Manufactorum 2.0: which qualities of an item can be bought (pure), and the entry of ONE quality variant.
 *
 * One catalogue row per item. The variants are NOT copies of the item: a variant is the same entry with another `craftsmanship` text and the
 * variant key of availability.mjs (`standard` for Common, otherwise `poor` / `good` / `best`), so the stored availability results and stocks of
 * the earlier versions are exactly the results of the variants (an item that was stored as Good keeps its `good` results).
 *
 * Rules (order, chapter 4), decided in this order:
 *  1. not tradable (access 'none')                         -> no variant
 *  2. originally Unique                                    -> fixed (protected)
 *  3. stored quality is not Common                         -> fixed at the stored quality (never reset to Common)
 *  4. flag `market.qualityMode` 'fixed' | 'locked'         -> fixed / no variant (quest items)
 *  5. flag `market.allowedQualities` (a subset)            -> selectable among those (Common always stays in it)
 *  6. default by type: melee and ranged weapons, armour    -> selectable; cybernetics only when the item has quality effects or the flag
 *     says so; tools only by flag; everything else (ammunition, consumables, modifications, gear, services, ...) -> fixed
 */
import { QUALITIES, craftOf, isQuality, qualityOf, qualityText } from './craftsmanship.mjs';
import { variantKey } from './availability.mjs';
import { UNIQUE_INDEX } from './stages.mjs';

const SELECTABLE_BY_DEFAULT = new Set(['weapon', 'armour']);

/** @returns {{ mode: 'selectable' | 'fixed' | 'none', allowed: string[], fixed: string | null }} */
export function qualityPlan({ type, craftsmanship = 'Common', baseIndex = null, access = 'regular', flag = {}, hasQualityEffects = false } = {}) {
    if (access === 'none' || flag?.qualityMode === 'locked') return { mode: 'none', allowed: [], fixed: null };
    const stored = qualityOf(craftsmanship);
    if (baseIndex === UNIQUE_INDEX) return { mode: 'fixed', allowed: [stored], fixed: stored };
    if (stored !== 'common') return { mode: 'fixed', allowed: [stored], fixed: stored };
    if (flag?.qualityMode === 'fixed') return { mode: 'fixed', allowed: ['common'], fixed: 'common' };
    const wants = flag?.qualityMode === 'selectable' || SELECTABLE_BY_DEFAULT.has(type) || (type === 'cybernetic' && hasQualityEffects);
    if (!wants) return { mode: 'fixed', allowed: ['common'], fixed: 'common' };
    let allowed = [...QUALITIES];
    if (Array.isArray(flag?.allowedQualities)) {
        const wanted = new Set(flag.allowedQualities.map(String).map((q) => q.toLowerCase()).filter(isQuality));
        wanted.add('common');
        allowed = QUALITIES.filter((q) => wanted.has(q));
    }
    return allowed.length > 1 ? { mode: 'selectable', allowed, fixed: null } : { mode: 'fixed', allowed: ['common'], fixed: 'common' };
}

/** Is this quality a valid choice for the entry? (never trust a quality a client sent) */
export const isAllowedQuality = (entry, quality) => isQuality(quality) && (entry?.qualities ?? []).includes(String(quality).toLowerCase());

/** The entry as the chosen quality variant; null when the quality is not allowed. The list price stays the base price of the item. */
export function withQuality(entry, quality) {
    const q = String(quality ?? entry?.quality ?? 'common').toLowerCase();
    if (!isAllowedQuality(entry, q)) return null;
    return { ...entry, quality: q, craftsmanship: qualityText(q), variant: variantKey(q) };
}

/** The quality of a line request: the one asked for, or the only/stored one when nothing was asked; null when invalid */
export function chosenQuality(entry, asked) {
    if (asked === undefined || asked === null || asked === '') return entry?.quality ?? 'common';
    return isAllowedQuality(entry, asked) ? String(asked).toLowerCase() : null;
}

/** The variants of an entry in table order, each as an entry */
export const variantsOf = (entry) => (entry?.qualities ?? []).map((q) => withQuality(entry, q)).filter(Boolean);

/** The tooltip data: what a quality changes mechanically (text keys + numbers, the window translates) */
export function describeQuality(entry, quality) {
    const c = craftOf(quality);
    const out = { price: `×${c.mul === 1 && c.div === 2 ? '0.5' : c.mul}`, shift: c.shift, requisition: c.requisition, effects: [] };
    if (entry?.type === 'weapon') {
        const melee = String(entry.subcategory ?? '').toLowerCase() === 'melee';
        const key = c.key;
        if (melee) out.effects.push(key === 'poor' ? ['ws', -10] : key === 'good' ? ['ws', 5] : key === 'best' ? ['ws', 10] : null, key === 'best' ? ['damage', 1] : null);
        else out.effects.push(key === 'poor' ? ['unreliable'] : key === 'good' ? ['reliable'] : key === 'best' ? ['reliable'] : null, key === 'best' ? ['noJam'] : null);
    }
    if (entry?.type === 'armour') out.effects.push(c.key === 'poor' ? ['maxAgility', -10] : c.key === 'common' ? null : ['maxAgility', 10], c.key === 'best' ? ['ap', 1] : null);
    out.effects = out.effects.filter(Boolean);
    return out;
}
