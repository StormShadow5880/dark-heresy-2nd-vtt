/**
 * Armour points from traits (pure). Machine (X) and Natural Armour (X) give X armour points at every location, stack with worn armour, but NOT with each other:
 * the higher one counts. Both spellings of the name count (the compendium says "Natural Armor", the Mutation that grants it says "Natural Armour").
 * @param traits [{ name, level }]
 */
export function traitArmour(traits = []) {
    let best = 0;
    for (const t of traits) {
        if (!/^(machine|natural armou?r)\b/i.test(String(t?.name ?? '').trim())) continue;
        best = Math.max(best, Math.max(0, Math.floor(Number(t.level) || 0)));
    }
    return best;
}
