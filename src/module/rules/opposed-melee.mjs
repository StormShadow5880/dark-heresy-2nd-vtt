/**
 * Optional melee rule "Dark Maledictum – Opposed Melee" (pure, no Foundry). A house rule inspired by the opposed melee test of Imperium
 * Maledictum, laid over the existing Dark Heresy 2E system. It is NOT a takeover of the IM combat system: DH2 values, dice, weapons and damage stay.
 *
 * Flow: the attacker rolls Weapon Skill as before. A successful MELEE attack is answered on the attack card with Parry, Dodge or Take the Hit.
 * Parry / Dodge are rolled with the real skill (training, modifiers, weapon qualities). The two tests are compared like the opposed tests of DH2
 * (rules of the project: the defender wins on a tie of the degrees, as in `checkForOpposed`):
 *   - the defence fails: the attack hits (all hits stay, nothing is prevented)
 *   - both succeed: the defence wins when its degrees are at least the degrees of the attack; otherwise the attack hits
 *   - a failed attack never hits (the card only exists for a successful attack); the defence failing does not make a failed attack succeed
 *   - Take the Hit: no defence, the hits stay
 *   - a hit goes to the normal DH2 damage; the difference of the degrees is NOT added to the damage
 *   - several hits (Swift / Lightning Attack ...): HOUSE RULE (Dark Maledictum): if the defence wins it prevents one hit per degree of success it scored,
 *     at most all hits; the other hits are applied normally; a failed defence prevents nothing
 *   - Parry and Dodge against a melee attack use no Reaction in this mode (other reactions are unchanged)
 * Ranged and psychic attacks always follow the DH2 rules.
 */

export const MELEE_MODES = { dh2: 'Dark Heresy 2E', opposed: 'Dark Maledictum – Opposed Melee' };
export const DEFAULT_MELEE_MODE = 'dh2';

/** Any stored value that is not a known mode is the default (an old world, a card without a mode) */
export const meleeModeOf = (value) => (Object.keys(MELEE_MODES).includes(value) ? value : DEFAULT_MELEE_MODE);

/** The mode of ONE target row of a card: only melee attacks (by the real weapon class, never by a display name) use the optional mode */
export const rowMode = ({ mode, melee }) => (melee && meleeModeOf(mode) === 'opposed' ? 'opposed' : 'dh2');

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Can the weapon of the attacker be parried? Flexible weapons cannot be Parried (stored text of the special). */
export function attackParryable(attackerSpecials = []) {
    const names = new Set(attackerSpecials.map((s) => norm(s.name ?? s)));
    if (names.has('flexible')) return { ok: false, reason: 'A Flexible weapon cannot be Parried.' };
    return { ok: true, reason: '' };
}

/**
 * The modifier of the Parry test of a defender from the weapon that is used (stored texts of the weapon qualities):
 * Balanced +10 (once), Defensive +15, Unbalanced −10, Unwieldy: cannot be used to Parry.
 * Only with exactly ONE wielded melee weapon the modifier is applied; several weapons are a decision of the GM (not guessed); none = unarmed.
 * @param weapons [{ name, class, equipped, specials: [name] }]
 * @returns {{ allowed: boolean, modifier: number, notes: string[], reason: string }}
 */
export function parryWeaponModifier(weapons = []) {
    const melee = weapons.filter((w) => w.equipped && String(w.class ?? '').toLowerCase() === 'melee');
    if (melee.length === 0) return { allowed: true, modifier: 0, notes: [], reason: '' };
    if (melee.length > 1) return { allowed: true, modifier: 0, notes: ['Several melee weapons are wielded: the GM decides which one parries and its modifier (Balanced +10, Defensive +15, Unbalanced −10, Unwieldy cannot parry).'], reason: '' };
    const set = new Set((melee[0].specials ?? []).map(norm));
    if (set.has('unwieldy')) return { allowed: false, modifier: 0, notes: [], reason: `${melee[0].name}: an Unwieldy weapon cannot be used to Parry.` };
    let modifier = 0;
    const notes = [];
    if (set.has('balanced')) {
        modifier += 10;
        notes.push('Balanced +10');
    }
    if (set.has('defensive')) {
        modifier += 15;
        notes.push('Defensive +15');
    }
    if (set.has('unbalanced')) {
        modifier -= 10;
        notes.push('Unbalanced −10');
    }
    return { allowed: true, modifier, notes: notes.length ? [`Parry with ${melee[0].name}: ${notes.join(', ')}`] : [], reason: '' };
}

/**
 * The result of the comparison of the two tests against the hits of one target.
 * @param attack { ruleDos }  the rule degrees of the successful attack
 * @param defence { success, ruleDos }  the defence test
 * @param hits {object[]}
 * @returns {{ winner: 'attacker'|'defender', tie: boolean, prevented: number, remaining: object[], missed: boolean }}
 */
export function opposedOutcome({ attack, defence, hits }) {
    const a = Math.max(0, Math.floor(Number(attack?.ruleDos) || 0));
    const d = defence?.success ? Math.max(0, Math.floor(Number(defence.ruleDos) || 0)) : 0;
    const defenderWins = !!defence?.success && d >= a;
    const prevented = defenderWins ? Math.min(hits.length, d) : 0;
    const remaining = hits.slice(0, hits.length - prevented);
    return { winner: defenderWins ? 'defender' : 'attacker', tie: !!defence?.success && d === a, prevented, remaining, missed: remaining.length === 0 };
}

/** The line of the card: both tests, the degrees, the comparison and the hits that remain */
export function compareText({ attack, defence, outcome, total, label }) {
    const atk = `Attack ${attack.roll} vs ${attack.target} (${attack.degrees} degree${attack.degrees === 1 ? '' : 's'})`;
    const def = defence.success ? `${label} ${defence.roll} vs ${defence.target} (${defence.degrees} degree${defence.degrees === 1 ? '' : 's'})` : `${label} ${defence.roll} vs ${defence.target} failed`;
    const verdict = outcome.winner === 'defender' ? `defence wins${outcome.tie ? ' (tie: the defender wins)' : ''}` : defence.success ? 'attack wins' : 'defence failed: the attack hits';
    const hitsText = total > 1 ? ` · ${outcome.prevented} of ${total} hits parried or dodged, ${outcome.remaining.length} remain` : outcome.missed ? ' · the attack is avoided' : ' · the attack hits';
    return `${atk} · ${def} → ${verdict}${hitsText}`;
}
