/**
 * Talent actions of the action list (pure).
 *  - Disarm (Full Action, melee): opposed Weapon Skill test; a win makes the foe drop the weapon; with 3 or more degrees of success of the attacker he may take it.
 *  - Technical Knock: clearing a jam within touch costs a Half Action instead of a Full Action. The existing rule stays: one attempt per round.
 *  - Thunder Charge: before a Charge, each enemy in the way makes an opposed Strength test; the loser is Prone. The Charge on the original target stays.
 *  - Sprint: the Full Move is raised by the Agility Bonus. (A second double run in the next round costing a Fatigue is not counted by the system.)
 */
import { hasTalent } from './talent-query.mjs';
import { compareTests } from './tactical/compare.mjs';

/** Disarm result of the opposed test: `won` = the attacker won, `ownDegrees` = his rule degrees of success */
export function disarmOutcome({ won = false, ownDegrees = 0 } = {}) {
    if (!won) return { drops: false, takeOver: false, text: 'The foe keeps the weapon.' };
    const takeOver = (Number(ownDegrees) || 0) >= 3;
    return { drops: true, takeOver, text: takeOver ? 'The foe drops the weapon. With 3 or more degrees you may take it into your own hands (no copy is made: the GM moves the item).' : 'The foe drops the weapon to the ground.' };
}

export const jamClearCost = (talents) => (hasTalent(talents, 'Technical Knock') ? 1 : 2);

/** Preternatural Speed: the Charge distance is doubled */
export const preternaturalCharge = (m, { talents = [] } = {}) => (m && hasTalent(talents, 'Preternatural Speed') ? { ...m, charge: m.charge * 2 } : m);

/** The distances with Sprint: Full Move + Agility Bonus */
export function sprintMovement(m, { talents = [], agilityBonus = 0 } = {}) {
    if (!m || !hasTalent(talents, 'Sprint')) return m;
    return { ...m, full: m.full + Math.max(0, Number(agilityBonus) || 0) };
}

/**
 * One enemy in the way: the opposed Strength test. @param a the charger, b the blocker: { success, ruleDos, bonus, roll }
 * @returns {{ loser: 'charger'|'blocker'|null, needsGm: boolean }}
 */
export function thunderChargeResult(a, b) {
    const r = compareTests(a, b);
    if (r.needsGm || !r.winner) return { loser: null, needsGm: true };
    return { loser: r.winner === 'a' ? 'blocker' : 'charger', needsGm: false };
}

/**
 * Two-Weapon Attack against two targets: the second target has to be within 10 m of the first, unless Independent Targeting.
 * @param p { sameTarget, distance (m, NaN when unknown), talents }
 * @returns {{ ok: boolean, note: string }}  an unknown distance is never a block
 */
export const SECOND_TARGET_RANGE = 10;
export function secondTargetCheck({ sameTarget = false, distance = NaN, talents = [] } = {}) {
    if (sameTarget || !Number.isFinite(Number(distance)) || Number(distance) <= SECOND_TARGET_RANGE) return { ok: true, note: '' };
    if (hasTalent(talents, 'Independent Targeting')) return { ok: true, note: `Independent Targeting: the second target is ${Math.round(distance)} m from the first.` };
    return { ok: false, note: `The second target is ${Math.round(distance)} m from the first: more than ${SECOND_TARGET_RANGE} m needs Independent Targeting.` };
}

/**
 * Reload time in Half Actions from the weapon's text ("Full Action" 2, "2 Full" 4, "Half Action" 1), halved by Rapid Reload (rounded down:
 * a Full Action becomes a Half Action, a Half Action becomes free). null when the weapon names no time.
 */
export function reloadCost({ text, rapid = false } = {}) {
    const t = String(text ?? '').trim().toLowerCase();
    if (!t || t === 'n/a' || t === 'special') return null;
    const multi = t.match(/^(\d+)\s*full/);
    const base = multi ? Number(multi[1]) * 2 : t.startsWith('full') ? 2 : t.startsWith('half') ? 1 : t.startsWith('free') ? 0 : null;
    if (base === null) return null;
    return rapid ? Math.floor(base / 2) : base;
}

/**
 * Field Vivisection (bought separately for Melee and for Ranged, "Field Vivisection (Melee)"): a Called Shot with a matching weapon may be rolled with
 * Medicae (WS) / Medicae (BS) when the character has the Forbidden Lore (Xenos) that fits the target. Only a hint, nothing is calculated.
 * @param named talents as { base, spec } (rules/test-offers.mjs namedTalents)
 */
export function vivisectionHint({ named = [], calledShot = false, melee = false, ranged = false } = {}) {
    if (!calledShot) return '';
    const mine = named.filter((t) => t.base === 'fieldvivisection');
    const fits = mine.some((t) => (melee && /^melee$/i.test(t.spec)) || (ranged && /^ranged$/i.test(t.spec)));
    return fits ? 'Field Vivisection: with the Forbidden Lore (Xenos) that fits this target, roll this Called Shot with Medicae (' + (melee ? 'WS' : 'BS') + ') instead. Roll it by hand.' : '';
}

/**
 * Hotshot Pilot (pure): on an Operate test the pilot may take 1 level of Fatigue voluntarily. A success gains degrees equal to half the Agility Bonus
 * (rounded down); a failure loses degrees of failure equal to the Agility Bonus, to a minimum of 1. Offered after the roll, taken only when the player says so.
 * @returns {{ offered: boolean, gain: number, newDof: number|null, text: string }}
 */
export function hotshotOffer({ talents = [], skillKey = '', success = false, ruleDof = 0, agilityBonus = 0 } = {}) {
    const none = { offered: false, gain: 0, newDof: null, text: '' };
    if (!hasTalent(talents, 'Hotshot Pilot') || !/^operate/i.test(String(skillKey))) return none;
    const ab = Math.max(0, Math.trunc(Number(agilityBonus)) || 0);
    if (success) {
        const gain = Math.floor(ab / 2);
        return gain > 0 ? { offered: true, gain, newDof: null, text: `Hotshot Pilot: 1 level of Fatigue for +${gain} degree${gain === 1 ? '' : 's'} of success?` } : none;
    }
    const dof = Math.max(1, Math.trunc(Number(ruleDof)) || 1);
    const newDof = Math.max(1, dof - ab);
    return newDof < dof ? { offered: true, gain: 0, newDof, text: `Hotshot Pilot: 1 level of Fatigue to lower the degrees of failure from ${dof} to ${newDof}?` } : none;
}
