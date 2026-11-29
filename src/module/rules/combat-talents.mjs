/**
 * Combat talents and weapon restrictions (pure, no Foundry). Source of the rules: Dark Heresy 2E Core Rulebook (as given for this feature,
 * not checked against the book in this environment); the talent texts are the stored ones of the compendium.
 */
import { hasTalent } from './talent-query.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Combat actions that need a talent or are forbidden by a weapon quality.
 *   Swift Attack: talent Swift Attack (PG 131); a weapon quality does not forbid it as such
 *   Lightning Attack: talent Lightning Attack (PG 129); Unbalanced and Unwieldy weapons cannot be used for it
 * No other action of the list has a talent requirement in the project data (audited: the others are basic actions of the rulebook).
 */
export const ACTION_RULES = {
    'Swift Attack': { talent: 'Swift Attack', source: 'PG 131 CB', bannedSpecials: [] },
    'Lightning Attack': { talent: 'Lightning Attack', source: 'PG 129 CB', bannedSpecials: ['Unbalanced', 'Unwieldy'] },
};

/**
 * Can the character take this action with this weapon?
 * @param talents parsed talents (talent-query.mjs)
 * @param specials names of the weapon's specials
 * @param gating the world option "combat actions need their talent" (off = the old behaviour: no talent check; the weapon qualities always count)
 * @returns {{ ok: boolean, reasons: string[] }}
 */
export function actionAvailability(name, { talents = [], specials = [], gating = true } = {}) {
    const rule = ACTION_RULES[name];
    if (!rule) return { ok: true, reasons: [] };
    const reasons = [];
    if (gating && !hasTalent(talents, rule.talent)) reasons.push(`needs the talent ${rule.talent}`);
    const have = new Set(specials.map((s) => norm(s.name ?? s)));
    for (const banned of rule.bannedSpecials) if (have.has(norm(banned))) reasons.push(`not with an ${banned} weapon`);
    return { ok: reasons.length === 0, reasons };
}

/**
 * The actions of the attack dialog: every candidate stays in the list, an action that cannot be chosen is disabled with the reason.
 * @param candidates [{ name }]
 */
export function actionOptions(candidates, ctx) {
    return candidates.map((a) => {
        const r = actionAvailability(a.name, ctx);
        return { name: a.name, disabled: !r.ok, reason: r.reasons.join(', '), label: r.ok ? a.name : `${a.name} (${r.reasons.join(', ')})` };
    });
}

/**
 * Unwieldy weapons cannot be used to Parry (stored text of the quality). A defender who wields melee weapons that are ALL Unwieldy cannot Parry;
 * with another suitable weapon (or none) he can. Used in both melee modes.
 * @param weapons [{ class, equipped, specials }]
 */
export function unwieldyBlocksParry(weapons = []) {
    const melee = weapons.filter((w) => w.equipped && String(w.class ?? '').toLowerCase() === 'melee');
    return melee.length > 0 && melee.every((w) => (w.specials ?? []).map(norm).includes('unwieldy'));
}
