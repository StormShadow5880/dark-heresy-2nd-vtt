/**
 * Unarmed Attack (pure, no Foundry). Dark Heresy 2E Core Rulebook p. 228 (as given for this feature; not checked against the book in this environment).
 *
 *  - an innate attack option of every character: Weapon Skill, Impact, Penetration 0, damage 1d5 − 3 + Strength Bonus
 *    (the Strength Bonus is added by the melee damage rules, never written into the damage formula here)
 *  - damage after the normal reductions at least the Toughness Bonus of the target: the target gets 1 Fatigue
 *  - -20 to the Weapon Skill test against a target that wields a Melee or Pistol weapon; the same -20 for an unarmed character who parries the attack of an armed one
 *  - no double armour and no Primitive for the plain attack (not part of the section)
 * Natural Weapons / Deadly Natural Weapons (traits) and Unarmed Specialist (talent, Core Rulebook p. 132) change the profile; the texts are the stored ones of the compendium.
 */

export const UNARMED_ID = 'UnarmedAttack001';
export const UNARMED_NAME = 'Unarmed Attack';
export const UNARMED_FLAG = 'unarmedAttack';
export const UNARMED_MALUS = -20;

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const has = (set, name) => set.has(norm(name));

/**
 * The profile of the unarmed attack from what the character owns.
 * @param traits Set of normalised trait names, talents Set of normalised talent names
 */
export function unarmedProfile({ traits = new Set(), talents = new Set() } = {}) {
    const natural = has(traits, 'Natural Weapons');
    const deadlyTrait = has(traits, 'Deadly Natural Weapons');
    const specialist = has(talents, 'Unarmed Specialist');
    const out = { damage: '1d5-3', damageType: 'Impact', penetration: 0, primitive: null, kind: 'plain', reroll: false, notes: [], sources: [] };
    // Unarmed Specialist: attacks count as Deadly Natural Weapons (also for a character that has Natural Weapons: the FAQ), the damage may be re-rolled
    const deadly = deadlyTrait || specialist;
    if (natural || deadly) {
        out.damage = '1d10';
        out.kind = deadly ? 'deadly' : 'natural';
        out.primitive = deadly ? null : 7;
        out.sources.push(deadly ? (specialist ? 'Unarmed Specialist (Deadly Natural Weapons)' : 'Deadly Natural Weapons') : 'Natural Weapons');
        if (natural) out.notes.push('Natural Weapons: the attack cannot be used to Parry.');
    }
    if (specialist) {
        out.reroll = true;
        out.notes.push('Unarmed Specialist: the damage may be re-rolled (an option, the card offers it).');
    }
    return out;
}

/** The damage as the table shows it: the formula and the current Strength Bonus (the damage rules add the bonus) */
export const damageText = (profile, strengthBonus) => `${String(profile.damage).replace('-', '−')}+${Number(strengthBonus) || 0}`;

const isMeleeOrPistol = (w) => ['melee', 'pistol'].includes(String(w?.class ?? '').toLowerCase());

/**
 * Does the target wield a Melee or Pistol weapon? 'armed' | 'unarmed' | 'unknown'. Not guessed:
 * an actor without weapon data (an NPC, a creature) or with Natural Weapons is 'unknown', the attacker decides in the dialog.
 * @param actor { isAcolyte, weapons: [{ class, equipped }], traits: Set }
 */
export function targetArmedState(actor, { naturalCountsAsArmed = false } = {}) {
    if (!actor) return 'unknown';
    const weapons = (actor.weapons ?? []).filter((w) => w.equipped);
    if (weapons.some(isMeleeOrPistol)) return 'armed';
    // Natural Weapons: "counts as being armed even when not wielding weapons" (stored text). Used by the optional melee rules; the DH2 handling keeps 'unknown'.
    if (actor.traits && (has(actor.traits, 'Natural Weapons') || has(actor.traits, 'Deadly Natural Weapons'))) return naturalCountsAsArmed ? 'armed' : 'unknown';
    return actor.isAcolyte ? 'unarmed' : 'unknown';
}

/** The Weapon Skill modifier of an unarmed attack: -20 against an armed target; `choice` ('auto' | 'yes' | 'no') is the attacker's decision */
export function unarmedAttackMalus(state, choice = 'auto') {
    if (choice === 'yes') return UNARMED_MALUS;
    if (choice === 'no') return 0;
    return state === 'armed' ? UNARMED_MALUS : 0;
}

/** Text for the dialog: what was detected and what that means */
export function armedStateText(state) {
    return { armed: 'armed with a Melee or Pistol weapon (−20)', unarmed: 'not armed (no modifier)', unknown: 'not known: choose' }[state] ?? 'not known: choose';
}

/**
 * An unarmed defender who parries the attack of an armed attacker: -20. The defender is unarmed when no weapon is wielded at all.
 * @param defender { isAcolyte, weapons, traits } ; attackerArmed: the attacker wields a Melee weapon (not an unarmed attack)
 * @returns {{ malus: number, note: string }}
 */
export function parryMalus(defender, attackerArmed) {
    if (!attackerArmed) return { malus: 0, note: '' };
    const wields = (defender?.weapons ?? []).some((w) => w.equipped);
    if (wields) return { malus: 0, note: '' };
    if (defender?.isAcolyte && !(defender.traits && has(defender.traits, 'Natural Weapons'))) return { malus: UNARMED_MALUS, note: 'Parry −20: an unarmed character parries an armed attacker.' };
    return { malus: 0, note: 'GM: if the defender is unarmed, Parry is −20 against an armed attacker (not known here).' };
}

/** 1 Fatigue when the damage after the reductions is at least the Toughness Bonus of the target (and there is damage) */
export function unarmedFatigue(reducedDamage, toughnessBonus) {
    const d = Number(reducedDamage) || 0;
    return d > 0 && d >= (Number(toughnessBonus) || 0) ? 1 : 0;
}

/** A re-rolled hit: the new damage roll replaces the old one (the modifiers stay), the first result is kept for the card */
export function rerolledHit(hit, newRoll) {
    const modifiers = (hit.damageModifiers ?? []).reduce((a, m) => a + (Number(m.value) || 0), 0);
    return { ...hit, damageRolled: newRoll, totalDamage: Math.max(0, Number(newRoll) + modifiers), rerolledFrom: hit.damageRolled ?? null };
}

/** What the rules need to know of a fighter, from plain data of an actor (items with `type`, `name`, `system.class`, `system.equipped`) */
export function fighterOf(actor) {
    if (!actor) return null;
    const items = [...(actor.items ?? [])];
    return {
        isAcolyte: actor.type === 'acolyte',
        weapons: items
            .filter((i) => i.type === 'weapon')
            .map((i) => ({
                id: i.id,
                name: i.name,
                class: i.system?.class,
                equipped: !!i.system?.equipped,
                // the specials of the weapon (nested items that are switched on)
                specials: [...(i.items ?? [])].filter((n) => n.type === 'attackSpecial' && (n.system?.enabled || n.system?.equipped)).map((n) => n.name),
            })),
        traits: new Set(items.filter((i) => i.type === 'trait').map((i) => norm(i.name))),
        talents: new Set(items.filter((i) => i.type === 'talent').map((i) => norm(i.name))),
    };
}
