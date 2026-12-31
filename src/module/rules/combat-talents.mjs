/**
 * Combat talents and weapon restrictions (pure, no Foundry). Source of the rules: Dark Heresy 2E Core Rulebook; the talent texts are the stored ones of the compendium.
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
    'Hip Shooting': { talent: 'Hip Shooting', source: 'GRW 128', bannedSpecials: [] },
    Disarm: { talent: 'Disarm', source: 'GRW 125', bannedSpecials: [] },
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

/* ---------------------------------------------------------------------------------------------------------------------------
 * Two-weapon combat (Core Rulebook p. 132 and 228; the talent texts are the stored ones)
 *  - two one-handed weapons can be wielded; WITHOUT Two-Weapon Wielder this gives no additional attack
 *  - WITH Two-Weapon Wielder an allowed Half Action attack is followed by an additional Half Action attack with the other weapon as a FREE action;
 *    both count as the same Half Action (the action account is charged once)
 *  - both attack rolls get -20; with Ambidextrous the two-weapon penalty is -10
 *  - Two-Weapon Master (stored text: "No penalties when fighting with two single handed weapons") ignores the penalty. It does not replace Two-Weapon Wielder:
 *    the extra attack needs Two-Weapon Wielder. Its prerequisites (Agility 45, Ambidextrous, Two-Weapon Wielder ...) are those of the talent, not checked again here.
 *  - two melee weapons need Two-Weapon Wielder (Melee), two ranged one-handed weapons (Ranged), a melee and a ranged weapon both specialisations
 *  - the attack action is chosen separately for each weapon; weapons of the same kind are not required
 * ------------------------------------------------------------------------------------------------------------------------- */

/** Half Action attacks that are a normal attack with the weapon (type Half, subtype Attack in the action data); Feint, Knock Down, Stun and Grapple have their own tests */
export const TWO_WEAPON_ACTIONS = ['Standard Attack', 'Semi-Auto Burst', 'Full Auto Burst', 'Swift Attack', 'Lightning Attack', 'Hip Shooting'];

export const TWO_WEAPON_PENALTY = -20;
export const AMBIDEXTROUS_PENALTY = -10;

/**
 * Can this weapon be wielded in one hand? Melee: without the Two-Handed quality. Ranged: a Pistol (Basic and Heavy weapons are two-handed). The project has no field for the hands.
 * @param weapon { isMelee, isRanged, class, specials: [name] }
 */
export function isOneHanded(weapon) {
    const specials = (weapon.specials ?? []).map((s) => norm(s.name ?? s));
    if (weapon.isMelee) return !specials.includes('twohanded');
    if (weapon.isRanged) return String(weapon.class ?? '').toLowerCase() === 'pistol';
    return false;
}

/**
 * The two-weapon status of a pair of wielded weapons.
 * @param primary, secondary { id, name, isMelee, isRanged, class, specials }
 * @param talents parsed talents
 * @returns {{ allowed: boolean, reasons: string[], penalty: number, penaltyFrom: string }}
 */
export function twoWeaponStatus(primary, secondary, talents) {
    const reasons = [];
    if (!primary || !secondary) return { allowed: false, reasons: ['a second weapon is needed'], penalty: 0, penaltyFrom: '' };
    if (primary.id && primary.id === secondary.id) reasons.push('the two weapons must be different');
    for (const w of [primary, secondary]) if (!isOneHanded(w)) reasons.push(`${w.name} is not a one-handed weapon`);
    // the specialisations that the two kinds of weapon need
    const kinds = new Set([primary, secondary].map((w) => (w.isMelee ? 'melee' : 'ranged')));
    for (const kind of kinds) if (!hasTalent(talents, 'Two-Weapon Wielder', kind)) reasons.push(`needs Two-Weapon Wielder (${kind === 'melee' ? 'Melee' : 'Ranged'})`);
    let penalty = TWO_WEAPON_PENALTY;
    let penaltyFrom = 'Two-Weapon Wielder';
    if (hasTalent(talents, 'Ambidextrous')) {
        penalty = AMBIDEXTROUS_PENALTY;
        penaltyFrom = 'Ambidextrous';
    }
    // Two-Weapon Master is bought per discipline: it has to cover every kind of weapon of the pair (an old entry without a choice covers all)
    const masters = talents.filter((t) => t.base === 'twoweaponmaster');
    if ([...kinds].every((k) => masters.some((t) => t.specs.length === 0 || t.specs.includes(k)))) {
        penalty = 0;
        penaltyFrom = 'Two-Weapon Master';
    }
    return { allowed: reasons.length === 0, reasons, penalty, penaltyFrom };
}

/** Can the action of the first weapon be followed by the free attack? (the first attack has to be an allowed Half Action attack) */
export const twoWeaponAction = (name) => TWO_WEAPON_ACTIONS.includes(name);

/**
 * The plan of the second attack from the choices of the dialog.
 * @param choice { enabled, primaryAction, secondaryAction }
 */
export function twoWeaponPlan({ primary, secondary, talents, choice }) {
    const status = twoWeaponStatus(primary, secondary, talents);
    const reasons = [...status.reasons];
    if (!twoWeaponAction(choice?.primaryAction)) reasons.push(`${choice?.primaryAction ?? 'this action'} is not a Half Action attack that can be followed by the free attack`);
    if (!twoWeaponAction(choice?.secondaryAction)) reasons.push(`${choice?.secondaryAction ?? 'this action'} is not a Half Action attack for the second weapon`);
    return { enabled: !!choice?.enabled, allowed: reasons.length === 0, reasons, penalty: status.penalty, penaltyFrom: status.penaltyFrom, charges: 1 };
}

/**
 * The sequence of a Two-Weapon Attack: the Half Action (and the Attack action of the turn) is charged ONCE, the first attack is made,
 * then the second attack is only PREPARED (`deferSecond`): it is rolled separately later and costs no further action.
 * Without Two-Weapon Wielder or when not chosen there is only the first attack.
 */
export async function runTwoWeaponSequence({ plan, charge, attackPrimary, deferSecond }) {
    if (!(await charge())) return { ok: false, charged: 0, attacks: 0, pending: false };
    await attackPrimary();
    let pending = false;
    if (plan?.enabled && plan.allowed) {
        await deferSecond();
        pending = true;
    }
    return { ok: true, charged: 1, attacks: 1, pending };
}
