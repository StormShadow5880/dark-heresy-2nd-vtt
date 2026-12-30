/**
 * Armor-Monger (v3 matrix, pure): extra Armour Points equal to the Intelligence Bonus at most, distributed by the PLAYER over zones that the worn armour really covers,
 * and only if the armour was cleaned and repaired today ("care today", checked by hand). The system only calculates what the player distributed.
 * @param requested {zone: number}  what the player entered
 * @param covered {zone: number}    armour points of the worn armour per zone (a zone with 0 is not covered)
 */
export const MONGER_ZONES = ['head', 'body', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

export function armorMongerPlan({ requested = {}, covered = {}, intBonus = 0, careToday = false } = {}) {
    const limit = Math.max(0, Math.floor(Number(intBonus) || 0));
    const applied = {};
    const notes = [];
    let left = limit;
    for (const z of MONGER_ZONES) {
        const want = Math.max(0, Math.floor(Number(requested[z]) || 0));
        if (!want) continue;
        if (!(Number(covered[z]) > 0)) { notes.push(`${z}: not covered by the worn armour, ignored.`); continue; }
        const give = Math.min(want, left);
        if (give < want) notes.push(`${z}: only ${give} of ${want} (limit ${limit} = Intelligence Bonus).`);
        if (give) { applied[z] = give; left -= give; }
    }
    if (!careToday) return { applied: {}, total: 0, limit, left: limit, notes: Object.keys(requested).length ? ['No care today: the extra armour points do not count.'] : [] };
    const total = Object.values(applied).reduce((a, b) => a + b, 0);
    return { applied, total, limit, left, notes };
}
