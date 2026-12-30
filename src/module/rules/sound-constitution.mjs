/**
 * Sound Constitution (v3 matrix, pure): +1 maximum Wound per purchase, at most 2 x Toughness Bonus purchases.
 * The maximum may already contain hand-entered wounds, so nothing is added silently: the sheet shows the difference between the purchases and what was
 * applied before (a stored count) and offers "Apply", which adds only that difference.
 */
export function soundConstitution({ purchases = 0, applied = 0, toughnessBonus = 0 } = {}) {
    const limit = Math.max(0, 2 * (Number(toughnessBonus) || 0));
    const bought = Math.max(0, Math.floor(Number(purchases) || 0));
    const count = limit > 0 ? Math.min(bought, limit) : bought;
    const was = Math.max(0, Math.floor(Number(applied) || 0));
    const delta = count - was;
    const over = bought > count;
    return {
        purchases: bought, count, applied: was, delta, limit, over,
        note: bought || was
            ? `Sound Constitution ×${bought}: +${count} maximum wounds (limit 2 × Toughness Bonus = ${limit}${over ? `; ${bought - count} purchase(s) above the limit do not count` : ''}). Already applied: ${was}.${delta ? ` Difference: ${delta > 0 ? '+' : ''}${delta}.` : ''}`
            : '',
    };
}
