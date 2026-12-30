/**
 * Sight in the attack dialog (pure). The player says how well the attacker sees the target; the talents and traits that change it are then applied:
 *  - Blind Fighting: the sight penalty does not apply to a melee attack (a ranged attack keeps it).
 *  - Dark-sight: no penalty for dim light or darkness (smoke and fog still count).
 *  - Blind (trait): Ballistic Skill tests fail automatically (sight tests too); melee is WS -30, with Blind Fighting -15. The chosen visibility no longer matters.
 * The numbers of the visibility list are the system's own table (Core Rulebook has no single value), so they are shown in the list itself.
 */
import { hasTalent } from './talent-query.mjs';

export const SIGHT_OPTIONS = [
    { value: 'none', label: 'Clear sight', penalty: 0 },
    { value: 'dim', label: 'Dim light (−10)', penalty: -10, kind: 'dark' },
    { value: 'dark', label: 'Darkness (−20)', penalty: -20, kind: 'dark' },
    { value: 'smoke', label: 'Smoke or fog (−20)', penalty: -20, kind: 'smoke' },
];

export const BLIND_MELEE = -30;
export const BLIND_MELEE_WITH_BLIND_FIGHTING = -15;

/**
 * @param p { choice: string, melee: boolean, ranged: boolean, talents (parsed), traits: Set (normalised names) }
 * @returns {{ value: number, note: string, blocked: boolean }}
 */
export function sightModifier({ choice = 'none', melee = false, ranged = false, talents = [], traits = new Set() } = {}) {
    const blindFighting = hasTalent(talents, 'Blind Fighting');
    if (traits.has('blind')) {
        if (ranged) return { value: 0, blocked: true, note: 'Blind: a Ballistic Skill attack fails automatically.' };
        if (melee) {
            const value = blindFighting ? BLIND_MELEE_WITH_BLIND_FIGHTING : BLIND_MELEE;
            return { value, blocked: false, note: blindFighting ? 'Blind: Weapon Skill −15 (Blind Fighting).' : 'Blind: Weapon Skill −30.' };
        }
        return { value: 0, blocked: false, note: '' };
    }
    const option = SIGHT_OPTIONS.find((o) => o.value === choice) ?? SIGHT_OPTIONS[0];
    if (!option.penalty) return { value: 0, blocked: false, note: '' };
    if (melee && blindFighting) return { value: 0, blocked: false, note: 'Blind Fighting: no sight penalty in melee.' };
    if (option.kind === 'dark' && hasTalent(talents, 'Dark-sight')) return { value: 0, blocked: false, note: 'Dark-sight: no penalty for dim light or darkness.' };
    return { value: option.penalty, blocked: false, note: '' };
}
