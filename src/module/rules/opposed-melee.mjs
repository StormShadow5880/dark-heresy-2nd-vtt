/**
 * Optional melee rule "Dark Maledictum – Opposed Melee" (pure, no Foundry). A house rule inspired by the opposed melee test of Imperium
 * Maledictum, laid over the existing Dark Heresy 2E system. It is NOT a takeover of the IM combat system: DH2 values, dice, weapons and damage stay.
 *
 * Flow: the attacker rolls Weapon Skill, the defender rolls Parry or Dodge (free, no Reaction) - ALWAYS, also when the attack test failed
 * (as in IM an attack can hit although the attacker failed his own test, when the defender did worse). The two tests are compared by their
 * SIGNED LEVEL: the tens digit of the target number minus the tens digit of the roll (the Imperium Maledictum success level; positive for a success,
 * negative for a failure). This is the same number as the DH2 degrees (degrees of success = level, degrees of failure = −level).
 *   - the attacker wins when his level is HIGHER; on a TIE the defender wins (the tie rule of the opposed tests of the project)
 *   - the attacker wins: the attack hits; the defender wins: it is avoided. Two failed tests also have a winner.
 *   - natural results: a roll of 01 counts at least as level 0, a roll of 100 at most as level −1 (the automatic success / failure of DH2)
 *   - damage is the DH2 damage; the difference of the levels is NOT added to it
 *   - a failed attack that wins gets ONE hit (the preliminary hit; Swift / Lightning Attack and other extra hits need degrees of success)
 *   - several hits: HOUSE RULE (Dark Maledictum): if the defence wins it prevents one hit per degree of success it scored, at least one, at most all
 *   - Take the Hit (no defence): a successful attack stands, a failed attack misses (there is nothing to compare)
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
export function defenceLocks({ manual = {}, feint = false, unavoidable = false } = {}) {
    const reasons = {};
    if (unavoidable) {
        reasons.parry = 'Killing Strike: this attack cannot be avoided.';
        reasons.dodge = 'Killing Strike: this attack cannot be avoided.';
    }
    if (feint) {
        reasons.parry = 'Feint: this attack cannot be Evaded.';
        reasons.dodge = 'Feint: this attack cannot be Evaded.';
    }
    if (manual.parry) reasons.parry = reasons.parry ? `${reasons.parry} GM: Parry locked.` : 'GM: Parry is locked for this attack.';
    if (manual.dodge) reasons.dodge = reasons.dodge ? `${reasons.dodge} GM: Dodge locked.` : 'GM: Dodge is locked for this attack.';
    return { parry: !!reasons.parry, dodge: !!reasons.dodge, feint: !!feint, unavoidable: !!unavoidable, manual: { parry: !!manual.parry, dodge: !!manual.dodge }, reasons };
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
    return defenceLocks({ manual, feint, unavoidable: !!locks?.unavoidable });
}

/** Is this answer locked? (the check of the GM side) */
export const isLocked = (locks, choice) => !!locks && (choice === 'parry' || choice === 'dodge') && !!locks[choice];

const tensOf = (n) => Math.floor(Number(n) / 10);

/** The signed level of a test: tens(target) − tens(roll); a roll of 01 is at least 0, a roll of 100 at most −1 */
export function testLevel(roll, target) {
    const level = tensOf(target) - tensOf(roll);
    if (Number(roll) === 1) return Math.max(level, 0);
    if (Number(roll) === 100) return Math.min(level, -1);
    return level;
}

/**
 * The result of the comparison of the two tests against the hits of one target.
 * @param attack { roll, target }   the attack test (success or failure)
 * @param defence { roll, target, success, ruleDos }   the defence test
 * @param hits {object[]}   the (preliminary) hits of the attack
 * @returns {{ winner: 'attacker'|'defender', tie: boolean, attackLevel: number, defenceLevel: number, prevented: number, remaining: object[], missed: boolean }}
 */
export function opposedOutcome({ attack, defence, hits }) {
    const attackLevel = testLevel(attack.roll, attack.target);
    const defenceLevel = testLevel(defence.roll, defence.target);
    const attackerWins = attackLevel > defenceLevel;
    const degrees = defence.success ? Math.max(0, Math.floor(Number(defence.ruleDos) || 0)) : 0;
    // the defence wins: it prevents one hit per degree of success it scored, but at least one (it won, the attack is repelled)
    const prevented = attackerWins ? 0 : Math.min(hits.length, Math.max(1, degrees));
    const remaining = hits.slice(0, hits.length - prevented);
    return { winner: attackerWins ? 'attacker' : 'defender', tie: attackLevel === defenceLevel, attackLevel, defenceLevel, prevented, remaining, missed: remaining.length === 0 };
}

const lvl = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
const deg = (n) => `${lvl(n)} degree${Math.abs(n) === 1 ? '' : 's'}`;

/** The line of the card: both tests with their degrees, the comparison and the hits that remain */
export function compareText({ attack, defence, outcome, total, label }) {
    const atk = `Attack ${attack.roll} vs ${attack.target} (${deg(outcome.attackLevel)}${attack.failed ? ', failed' : ''})`;
    const def = `${label} ${defence.roll} vs ${defence.target} (${deg(outcome.defenceLevel)}${!defence.success ? ', failed' : ''})`;
    const diff = Math.abs(outcome.attackLevel - outcome.defenceLevel);
    const verdict = outcome.winner === 'attacker' ? `the attack wins by ${diff}` : outcome.tie ? 'tie: the defender wins' : `the defence wins by ${diff}`;
    const hitsText = outcome.winner === 'attacker' ? (total > 1 ? ` · all ${total} hits stay` : ' · the attack hits') : total > 1 ? ` · ${outcome.prevented} of ${total} hits parried or dodged, ${outcome.remaining.length} remain` : ' · the attack is avoided';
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
