/**
 * Daemonic (X) and Undying (Core Rulebook p. 135 / 139, v3 matrix), pure.
 * Daemonic (X): the Toughness Bonus against ALL damage is raised by X, in the manner of (and added to) an Unnatural Toughness. The raise is negated by damage from Force
 * weapons, psychic powers, holy (Sanctified) attacks and attackers that are Daemonic themselves. Daemonic creatures are Undying; so is Stuff of Nightmares.
 * Undying: immune to diseases, poisons and toxic effects, needs no air, survives a vacuum.
 * Example: TB 4 + Unnatural 2 + Daemonic 3 → 9 (6 against a negating attack): `tb` handed in already contains the Unnatural part.
 */
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** The (X) of a trait: from "Daemonic (3)", else from the level field; 0 when the actor has no such trait. Several sources: the highest, never added. */
export function traitLevel(traits, name) {
    let best = 0;
    for (const t of traits ?? []) {
        const m = /^(.*?)\s*\(\s*(\d+)\s*\)\s*$/.exec(String(t.name ?? ''));
        if (norm(m ? m[1] : t.name) !== norm(name)) continue;
        best = Math.max(best, Number(m ? m[2] : t.level) || 0, m || Number(t.level) ? 0 : 1);
    }
    return best;
}
export const hasTrait = (traits, name) => (traits ?? []).some((t) => norm(String(t.name ?? '').replace(/\(.*\)\s*$/, '')) === norm(name));

export const isUndying = (traits) => ['Undying', 'Daemonic', 'Stuff of Nightmares'].some((n) => hasTrait(traits, n));

/** @param p { forceWeapon, psychic, sanctified, attackerDaemonic } */
export function daemonicNegated(p = {}) {
    const reasons = [];
    if (p.forceWeapon) reasons.push('a Force weapon');
    if (p.psychic) reasons.push('a psychic power');
    if (p.sanctified) reasons.push('a holy (Sanctified) attack');
    if (p.attackerDaemonic) reasons.push('an attacker with the Daemonic trait');
    return { negated: reasons.length > 0, reason: reasons.join(', ') };
}

/**
 * Stuff of Nightmares: critical effects that do not destroy the creature directly are ignored (no Blood Loss, no Stunning, no Fatigue offer), except against
 * psychic powers, Force weapons and holy (Sanctified) attacks. The critical DAMAGE still counts; the table text stays visible, because whether an entry destroys the
 * creature directly is not decided by the system (the GM rules on it).
 */
export function nightmareIgnores({ traits, forceWeapon = false, psychic = false, sanctified = false } = {}) {
    if (!hasTrait(traits, 'Stuff of Nightmares')) return { ignores: false, note: '' };
    const reasons = [forceWeapon && 'a Force weapon', psychic && 'a psychic power', sanctified && 'a holy (Sanctified) attack'].filter(Boolean);
    if (reasons.length) return { ignores: false, note: `Stuff of Nightmares does not protect against ${reasons.join(', ')}.` };
    return { ignores: true, note: 'Stuff of Nightmares: effects that do not destroy it directly are ignored (no Blood Loss, Stunning or Fatigue from this critical hit); the critical damage still counts. If the entry destroys it outright, the GM rules.' };
}

/** The bonus the hit uses: `tb` (with Unnatural) + X, unless negated */
export function daemonicToughness({ tb, x, negated }) {
    const base = Number(tb) || 0;
    const add = x > 0 && !negated ? Number(x) : 0;
    return { tb: base + add, added: add, note: x > 0 ? (negated ? `Daemonic (${x}) does not count against this attack.` : `Daemonic (${x}): Toughness Bonus +${x}.`) : '' };
}
