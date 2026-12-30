/**
 * Pure rules of two melee talents (Core Rulebook p. 133 / v3 matrix). Not yet connected to a dialog; see docs/tactical-actions.md.
 * Takedown: declared before a Standard Attack (WS) or Charge. The hit is resolved normally; the hypothetical damage AFTER armour and Toughness Bonus decides:
 *   0 left -> no test, the attack does what it does (nothing); 1 or more left -> NO wounds, a Toughness test (+/-0) instead; failure = Stunned one round and Prone.
 * Whirlwind of Death: Half Action; per bound enemy at most one Standard Attack with the same melee weapon, at most WSB attacks in all, cost booked once.
 */
export function takedownOutcome({ remainingDamage, toughnessTestPassed = null }) {
    const left = Math.max(0, Math.floor(Number(remainingDamage) || 0));
    if (left < 1) return { applies: false, wounds: false, needsTest: false, stunned: false, prone: false };
    if (toughnessTestPassed === null) return { applies: true, wounds: false, needsTest: true, stunned: false, prone: false };
    return { applies: true, wounds: false, needsTest: false, stunned: !toughnessTestPassed, prone: !toughnessTestPassed };
}

export function whirlwindPlan({ bound = [], weaponSkillBonus = 0, chosen = null }) {
    const max = Math.max(0, Math.floor(Number(weaponSkillBonus) || 0));
    const ids = [...new Set(bound)];
    if (ids.length <= max) return { ok: true, targets: ids, max, needsChoice: false };
    if (!chosen) return { ok: false, targets: [], max, needsChoice: true };
    const picked = [...new Set(chosen)].filter((id) => ids.includes(id));
    return picked.length && picked.length <= max ? { ok: true, targets: picked, max, needsChoice: false } : { ok: false, targets: [], max, needsChoice: true };
}
