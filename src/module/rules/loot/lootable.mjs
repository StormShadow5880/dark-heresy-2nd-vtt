/** Which items can be looted (pure; split off the board so the zone rules can use it without a cycle) */

/** Item types that can be looted (everything physical; traits, talents, powers, injuries, implants and the like never) */
export const LOOTABLE_TYPES = Object.freeze(['ammunition', 'armour', 'armourModification', 'backpack', 'consumable', 'drug', 'forceField', 'gear', 'tool', 'weapon', 'weaponModification']);

/** Lootable: a physical type, and not a system entry that is no goods (market flag `tradable: false`, e.g. Improvised, Unarmed) */
export function isLootable(data) {
    if (!data || !LOOTABLE_TYPES.includes(data.type)) return false;
    return data.flags?.['dark-heresy-2nd']?.market?.tradable !== false;
}
