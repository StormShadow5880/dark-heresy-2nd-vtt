/**
 * The attack dialog remembers what rarely changes in a fight: visibility, difficulty and the free modifier of the LAST roll of the same character (pure).
 * It forgets them when the combat changes (a new combat or none), and the dialog has a button to clear them. Aim, the attack type and all
 * ticks are never remembered: they change with every attack.
 */
export const KEYS = Object.freeze(['visibility', 'difficulty', 'modifier']);

/** What is stored after a roll */
export const snapshot = ({ visibility = 'none', difficulty = 0, modifier = 0 } = {}, combatId = null) => ({ combatId: combatId ?? null, visibility: String(visibility ?? 'none'), difficulty: Number(difficulty) || 0, modifier: Number(modifier) || 0 });

/** The remembered values for this combat, or null (nothing stored, another combat, or nothing differs from the default) */
export function recall(entry, combatId = null) {
    if (!entry || (entry.combatId ?? null) !== (combatId ?? null)) return null;
    if (entry.visibility === 'none' && !entry.difficulty && !entry.modifier) return null;
    return { visibility: entry.visibility, difficulty: entry.difficulty, modifier: entry.modifier };
}
