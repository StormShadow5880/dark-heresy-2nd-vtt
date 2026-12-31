/**
 * Weapon Training as a HINT only (pure; Core Rulebook p. 133 / v3 matrix). It never changes a roll: a missing training is -20 on the attack in the rules, the
 * system shows the line and the player or GM decides. Only weapon types that are known for sure get a hint; everything else shows nothing (no guessing).
 * Needed: the group of the weapon type (Weapon Training (Las)); a Heavy weapon additionally Weapon Training (Heavy); an Exotic weapon "Exotic Weapon Training
 * (<weapon>)". One missing training is one hint (-20 once, never -40).
 */
import { hasTalent } from './talent-query.mjs';

const GROUPS = { las: 'Las', 'solid projectile': 'Solid Projectile', bolt: 'Bolt', plasma: 'Plasma', melta: 'Melta', flame: 'Flame', launcher: 'Launcher', power: 'Power', chain: 'Chain', shock: 'Shock', 'low-tech': 'Low-Tech' };
const lc = (s) => String(s ?? '').trim().toLowerCase();

/** @returns {{ missing: string[], text: string } | null} null when nothing is missing or nothing is known */
export function trainingHint({ talents, weapon }) {
    if (!weapon || weapon.unarmed) return null;
    const type = lc(weapon.type);
    const missing = [];
    if (type === 'exotic') {
        if (!hasTalent(talents, 'Exotic Weapon Training', weapon.name)) missing.push(`Exotic Weapon Training (${weapon.name})`);
    } else if (GROUPS[type] && !hasTalent(talents, 'Weapon Training', GROUPS[type])) missing.push(`Weapon Training (${GROUPS[type]})`);
    else if (!GROUPS[type]) return null;
    if (lc(weapon.class) === 'heavy' && !hasTalent(talents, 'Weapon Training', 'Heavy')) missing.push('Weapon Training (Heavy)');
    if (!missing.length) return null;
    // Weapon Intuition (Enemies Beyond p. 63): the penalty for a weapon without the proper training is 10 less
    const intuition = hasTalent(talents, 'Weapon Intuition');
    const penalty = intuition ? '−10 once on the attack (−20 less 10 by Weapon Intuition, not −20 and not −40)' : '−20 once on the attack (not −40)';
    return { missing, intuition, text: `Untrained weapon: ${missing.join(', ')} not found. The rules give ${penalty}. Nothing was applied; the GM or you decide.` };
}
