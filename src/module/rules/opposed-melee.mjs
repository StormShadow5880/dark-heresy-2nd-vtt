/**
 * Optional melee rule "Dark Maledictum – Opposed Melee" (pure, no Foundry). A house rule inspired by the opposed melee test of Imperium
 * Maledictum, laid over the existing Dark Heresy 2E system. It is NOT a takeover of the IM combat system: DH2 values, dice, weapons and damage stay.
 *
 * Flow: the attacker rolls Weapon Skill as before. A MELEE attack is answered on the attack card with Parry, Dodge or Take the Hit, also when the attack FAILED:
 * the opposed test is always made (the defender may roll), a failed attack just never hits.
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

const NATURAL = ['naturalweapons', 'deadlynaturalweapons'];

/** Parry modifier of ONE weapon from its own qualities (stored texts): Balanced +10, Defensive +15, Unbalanced −10 */
export function weaponParryModifier(specials = []) {
    const set = new Set(specials.map(norm));
    let modifier = 0;
    const parts = [];
    if (set.has('balanced')) {
        modifier += 10;
        parts.push('Balanced +10');
    }
    if (set.has('defensive')) {
        modifier += 15;
        parts.push('Defensive +15');
    }
    if (set.has('unbalanced')) {
        modifier -= 10;
        parts.push('Unbalanced −10');
    }
    return { modifier, parts };
}

/**
 * What a defender can parry with (optional mode). Stored rules: Unwieldy weapons cannot be used to Parry; natural weapons (Natural Weapons,
 * Deadly Natural Weapons) cannot be used to Parry: a character with them can still Dodge and still Parry with an additional suitable weapon he wields.
 *   - one suitable wielded melee weapon: used automatically
 *   - several suitable weapons: the defender chooses (one option per weapon, its own modifiers)
 *   - no weapon wielded: an unarmed Parry, unless the character has natural weapons
 * @param fighter { weapons: [{ id, name, class, equipped, specials }], traits: Set } (rules/unarmed.mjs fighterOf)
 * @returns {{ options: {weaponId: string|null, name: string, modifier: number, notes: string[]}[], reason: string }}
 */
export function parryOptions(fighter) {
    const weapons = (fighter?.weapons ?? []).filter((w) => w.equipped && String(w.class ?? '').toLowerCase() === 'melee');
    const natural = NATURAL.some((n) => fighter?.traits?.has?.(n));
    const suitable = weapons.filter((w) => !(w.specials ?? []).map(norm).includes('unwieldy'));
    if (suitable.length > 0) {
        return {
            options: suitable.map((w) => {
                const m = weaponParryModifier(w.specials);
                return { weaponId: w.id ?? null, name: w.name, modifier: m.modifier, notes: m.parts.length ? [`Parry with ${w.name}: ${m.parts.join(', ')}`] : [] };
            }),
            reason: '',
        };
    }
    if (weapons.length > 0) return { options: [], reason: `${weapons[0].name}: an Unwieldy weapon cannot be used to Parry.` };
    if (natural) return { options: [], reason: 'Natural weapons cannot be used to Parry (Natural Weapons). Dodge, or Parry with an additional suitable weapon, is possible.' };
    return { options: [{ weaponId: null, name: 'Unarmed', modifier: 0, notes: [] }], reason: '' };
}

/**
 * The locks of a row of the card: which defences are not allowed for THIS attack. Stored with the attack, checked again when an answer arrives.
 * @param manual { parry, dodge } set by the GM on the card (Frenzy, surprise, incapacitated, anything the system does not track)
 * @param feint the attack follows a successful Feint: it cannot be Evaded (Parry and Dodge)
 */
export function defenceLocks({ manual = {}, feint = false } = {}) {
    const reasons = {};
    if (feint) {
        reasons.parry = 'Feint: this attack cannot be Evaded.';
        reasons.dodge = 'Feint: this attack cannot be Evaded.';
    }
    if (manual.parry) reasons.parry = reasons.parry ? `${reasons.parry} GM: Parry locked.` : 'GM: Parry is locked for this attack.';
    if (manual.dodge) reasons.dodge = reasons.dodge ? `${reasons.dodge} GM: Dodge locked.` : 'GM: Dodge is locked for this attack.';
    return { parry: !!reasons.parry, dodge: !!reasons.dodge, feint: !!feint, manual: { parry: !!manual.parry, dodge: !!manual.dodge }, reasons };
}

/** The GM toggles a lock on the card: 'parry', 'dodge', 'all' (both) or 'feint' (the attack follows a Feint that the system could not record) */
export function toggleLock(locks, kind) {
    const manual = { ...(locks?.manual ?? { parry: false, dodge: false }) };
    let feint = !!locks?.feint;
    if (kind === 'parry') manual.parry = !manual.parry;
    else if (kind === 'dodge') manual.dodge = !manual.dodge;
    else if (kind === 'all') {
        const both = manual.parry && manual.dodge;
        manual.parry = !both;
        manual.dodge = !both;
    } else if (kind === 'feint') feint = !feint;
    return defenceLocks({ manual, feint });
}

/** Is this answer locked? (the check of the GM side) */
export const isLocked = (locks, choice) => !!locks && (choice === 'parry' || choice === 'dodge') && !!locks[choice];

/**
 * The result of the comparison of the two tests against the hits of one target.
 * @param attack { ruleDos }  the rule degrees of the successful attack
 * @param defence { success, ruleDos }  the defence test
 * @param hits {object[]}
 * @returns {{ winner: 'attacker'|'defender', tie: boolean, prevented: number, remaining: object[], missed: boolean }}
 */
export function opposedOutcome({ attack, defence, hits }) {
    // a FAILED attack is still compared (the opposed test is always made), but it can never hit: nothing is prevented, nothing remains
    if (attack?.failed) {
        const defenderWon = !!defence?.success;
        return { winner: defenderWon ? 'defender' : 'none', tie: false, prevented: 0, remaining: [], missed: true, attackFailed: true };
    }
    const a = Math.max(0, Math.floor(Number(attack?.ruleDos) || 0));
    const d = defence?.success ? Math.max(0, Math.floor(Number(defence.ruleDos) || 0)) : 0;
    const defenderWins = !!defence?.success && d >= a;
    const prevented = defenderWins ? Math.min(hits.length, d) : 0;
    const remaining = hits.slice(0, hits.length - prevented);
    return { winner: defenderWins ? 'defender' : 'attacker', tie: !!defence?.success && d === a, prevented, remaining, missed: remaining.length === 0 };
}

/** The line of the card: both tests, the degrees, the comparison and the hits that remain */
export function compareText({ attack, defence, outcome, total, label }) {
    if (attack.failed) {
        const d = defence.success ? `${label} ${defence.roll} vs ${defence.target} (${defence.degrees} degree${defence.degrees === 1 ? '' : 's'})` : `${label} ${defence.roll} vs ${defence.target} failed`;
        return `Attack ${attack.roll} vs ${attack.target} failed · ${d} → ${defence.success ? 'the defence succeeds' : 'both tests failed'}; the attack missed and cannot hit`;
    }
    const atk = `Attack ${attack.roll} vs ${attack.target} (${attack.degrees} degree${attack.degrees === 1 ? '' : 's'})`;
    const def = defence.success ? `${label} ${defence.roll} vs ${defence.target} (${defence.degrees} degree${defence.degrees === 1 ? '' : 's'})` : `${label} ${defence.roll} vs ${defence.target} failed`;
    const verdict = outcome.winner === 'defender' ? `defence wins${outcome.tie ? ' (tie: the defender wins)' : ''}` : defence.success ? 'attack wins' : 'defence failed: the attack hits';
    const hitsText = total > 1 ? ` · ${outcome.prevented} of ${total} hits parried or dodged, ${outcome.remaining.length} remain` : outcome.missed ? ' · the attack is avoided' : ' · the attack hits';
    return `${atk} · ${def} → ${verdict}${hitsText}`;
}

/**
 * After a FAILED attack the opposed test must be made: "Take the Hit" is not offered (there is nothing to take, and the defence roll is the test).
 * Only when no defence can be done at all (locked, not possible) the row can be closed with it.
 */
export function defenceRequired(row) {
    if (row?.mode !== 'opposed' || !row.attackRoll?.failed) return false;
    return (row.choices ?? []).some((c) => (c.id === 'parry' || c.id === 'dodge') && !row.locks?.[c.id]);
}
