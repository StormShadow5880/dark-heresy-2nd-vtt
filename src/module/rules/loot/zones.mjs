/**
 * Hit zones and the gear they can reach (HOUSE RULE, pure). A normal single hit endangers only gear that clearly belongs to the zone that was
 * hit; an area attack endangers everything that is carried. Unclear gear is never guessed: it is reported as `review` and the GM decides.
 */
import { isLootable } from './lootable.mjs';

export const ZONES = Object.freeze(['head', 'rightArm', 'leftArm', 'body', 'rightLeg', 'leftLeg']);

const ZONE_KEY = Object.freeze({ head: 'head', body: 'body', rightarm: 'rightArm', leftarm: 'leftArm', rightleg: 'rightLeg', leftleg: 'leftLeg' });

/** 'Right Arm' / 'rightArm' / 'RIGHTARM' -> 'rightArm'; creature locations and unknown text -> null */
export function zoneOfLocation(name) {
    return ZONE_KEY[String(name ?? '').replace(/[\s_-]/g, '').toLowerCase()] ?? null;
}

/** Protected by the GM (mission item, relic): never damaged automatically */
export const isProtected = (data) => data?.flags?.['dark-heresy-2nd']?.lootProtected === true || data?.system?.lootProtected === true;

/** Can the automatic damage touch this item at all */
export const isDamageable = (data) => isLootable(data) && !isProtected(data);

/**
 * Where an item is on the body.
 * @param data item data (toObject())
 * @param ctx { hand: { [itemId]: 'primary'|'off'|'both' } } (the hands of the owner; primary = right, off = left, both = two-handed)
 * @returns {{ zones: string[], clear: boolean, carried: boolean }}
 *   clear: the zones are known. carried: stowed gear (area attacks only). Not clear + zones: the candidates (the GM decides).
 */
export function zonesOfItem(data, ctx = {}) {
    const explicit = data?.flags?.['dark-heresy-2nd']?.lootZones;
    if (Array.isArray(explicit) && explicit.length) return { zones: explicit.filter((z) => ZONES.includes(z)), clear: true, carried: false };
    const equipped = !!data?.system?.equipped;
    if (data?.type === 'armour') {
        if (!equipped) return { zones: [], clear: true, carried: true };
        const zones = ZONES.filter((z) => Number(data.system?.armourPoints?.[z]) > 0);
        return { zones, clear: zones.length > 0, carried: false };
    }
    if (data?.type === 'weapon') {
        if (!equipped) return { zones: [], clear: true, carried: true };
        const hand = ctx.hand?.[data._id];
        if (hand === 'primary') return { zones: ['rightArm'], clear: true, carried: false };
        if (hand === 'off') return { zones: ['leftArm'], clear: true, carried: false };
        if (hand === 'both') return { zones: ['rightArm', 'leftArm'], clear: true, carried: false };
        return { zones: ['rightArm', 'leftArm'], clear: false, carried: false };
    }
    // other worn / held gear sits on the body; everything not equipped is stowed
    return equipped ? { zones: ['body'], clear: true, carried: false } : { zones: [], clear: true, carried: true };
}

/**
 * Is the item endangered by this hit?
 * @param where result of zonesOfItem (or of the weapon an ammunition line is loaded in)
 * @param hit { area: boolean, zone: string|null }
 * @returns {'yes'|'no'|'review'}
 */
export function exposure(where, hit) {
    if (!where) return 'review';
    if (hit?.area) return 'yes';
    if (!hit?.zone) return 'review';
    if (where.carried) return 'no';
    if (!where.zones.includes(hit.zone)) return 'no';
    return where.clear ? 'yes' : 'review';
}
