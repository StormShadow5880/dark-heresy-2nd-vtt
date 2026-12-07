/**
 * Starting equipment of the character creator (pure): what becomes which item.
 *
 * A stack of identical pieces is ONE item with `system.quantity` = the bought amount (the name stays unchanged). Items that carry their
 * own state (a weapon with its clip and condition, armour, a force field, a backpack, cybernetics, anything with nested items) never
 * share a stack: every piece is its own item with quantity 1, so each can be loaded, damaged and modified on its own.
 * Lines of the same item (several cart lines, two groups of equipment) are added up first.
 */
export const SEPARATE_TYPES = ['weapon', 'armour', 'forceField', 'backpack', 'cybernetic'];

const whole = (q) => {
    const n = Number(q);
    return Number.isInteger(n) && n >= 1 ? n : 1;
};

/** Adds up the lines with the same item (by normalised name); the order of first appearance stays */
export function mergeEquipment(lines, normalize = (n) => String(n).trim().toLowerCase()) {
    const out = new Map();
    for (const line of lines ?? []) {
        const key = normalize(line.name);
        const have = out.get(key);
        if (have) have.quantity += whole(line.quantity);
        else out.set(key, { name: line.name, quantity: whole(line.quantity), source: line.source });
    }
    return [...out.values()];
}

/** Does every piece need its own item? (`data`: the item data of the compendium) */
export function needsOwnItem(data) {
    if (!data) return false;
    if (SEPARATE_TYPES.includes(data.type)) return true;
    const nested = data.flags?.['dark-heresy-2nd']?.nested;
    return Array.isArray(nested) && nested.length > 0;
}

/**
 * The items for one merged line.
 * @param data item data of the compendium, or null (placeholder)
 * @returns {object[]} item data (deep copies), without ids
 */
export function itemsForLine(line, data, placeholder) {
    const base = JSON.parse(JSON.stringify(data ?? placeholder));
    const quantity = whole(line.quantity);
    if (needsOwnItem(data)) {
        return Array.from({ length: quantity }, () => {
            const copy = JSON.parse(JSON.stringify(base));
            copy.system = { ...copy.system, quantity: 1 };
            return copy;
        });
    }
    base.system = { ...base.system, quantity };
    return [base];
}
