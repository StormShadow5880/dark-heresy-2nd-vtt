/**
 * Manufactorum: the stored availability results and the decision "what happens on a check" (pure).
 * A result belongs to a market area (see location.mjs marketAreaOf) and an item variant (item key + craftsmanship key), never to a character:
 * what one character found, the market shows to all (core book p. 119: availability is a property of the market).
 * A found item stays found until the GM resets it. A failed attempt may be repeated by the rules of retry.mjs.
 * State: { areas: { [areaId]: { [entryKey]: { success, roll, chance, tier, visitId, attemptedAt, by } } } }
 */
import { canRetry } from './retry.mjs';
import { needsRoll, rollSucceeds } from './availability.mjs';

export const emptyAvailability = () => ({ areas: {} });

/** Key of one item variant; `itemKey` is the compendium source id (a copy in an actor keeps it) */
export const entryKey = (itemKey, variant = 'standard') => `${itemKey}|${variant}`;

export const lookup = (state, areaId, key) => state?.areas?.[areaId]?.[key] ?? null;

export function record(state, areaId, key, entry) {
    const area = { ...(state.areas?.[areaId] ?? {}), [key]: entry };
    return { ...state, areas: { ...state.areas, [areaId]: area } };
}

/** The GM resets: one entry, one area, or everything */
export function reset(state, { areaId = null, key = null } = {}) {
    if (!areaId) return emptyAvailability();
    if (!key) {
        const { [areaId]: _gone, ...rest } = state.areas ?? {};
        return { ...state, areas: rest };
    }
    const { [key]: _gone, ...rest } = state.areas?.[areaId] ?? {};
    return { ...state, areas: { ...state.areas, [areaId]: rest } };
}

/**
 * What a check does now.
 * @returns {{ action, ... }} action:
 *   'blocked'    the GM blocked the item here / chance 0             -> never found
 *   'always'     chance 100 (no roll)
 *   'found'      an earlier result stays valid
 *   'wait'       an earlier failure, a retry is not yet allowed ({ retry })
 *   'roll'       a roll is needed ({ chance, retry? })
 *   'exotic'     exotic items are found only by the GM / quests (no roll)
 */
export function planCheck({ evaluation, entry, now, visitId, routesOpen }) {
    if (!evaluation || evaluation.ok === false) return { action: 'missing' };
    if (evaluation.blocked || evaluation.chance === 0) return { action: 'blocked' };
    if (evaluation.always) return { action: 'always' };
    if (evaluation.exotic) return { action: 'exotic' };
    if (entry?.success) return { action: 'found', entry };
    if (entry && entry.success === false) {
        const retry = canRetry({ attempt: entry, now, visitId, routesOpen });
        if (!retry.allowed) return { action: 'wait', retry, entry };
        return { action: 'roll', chance: evaluation.chance, retry };
    }
    if (!needsRoll(evaluation.chance)) return { action: 'missing' };
    return { action: 'roll', chance: evaluation.chance, retry: null };
}

/** Builds the entry of a rolled check */
export function rolledEntry({ roll, chance, tier, visitId, now, by }) {
    return { success: rollSucceeds(roll, chance), roll, chance, tier, visitId, attemptedAt: now, by };
}
