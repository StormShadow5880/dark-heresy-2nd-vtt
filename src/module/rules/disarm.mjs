/**
 * Disarm (GRW 125) as a flow of items (pure): which weapon the foe drops, and whether the winner may take it into a free hand.
 * Winning the opposed Weapon Skill test makes the foe drop the weapon it wields; with 3 or more degrees of success the winner may take it
 * (only into a free hand). The weapon lands in a container on the map (a token with the weapon inside); natural weapons and weapons that are
 * fixed to the body (implants) cannot be dropped.
 */
import { handForNewWeapon } from './hands.mjs';

export const TAKE_DEGREES = 3;

/** Names that mark a weapon as part of the body (no item data says it, so the name decides; the GM can still drop a weapon by hand) */
const BODY_PART = /\b(natural|claws?|bite|fangs?|tail|implant|bionic|built-?in|integrated|mounted|servo[- ]?arm|fist|tentacle)\b/i;
export const isBodyWeapon = (w) => BODY_PART.test(String(w?.name ?? '')) || !!w?.implanted;

/**
 * The weapon that falls: the Primary Hand first, then the Off Hand, else the first wielded melee weapon.
 * @param weapons [{ id, name, equipped, isMelee }]
 * @param hands { primary, off } the resolved hands (ids)
 */
export function disarmedWeapon(weapons = [], hands = {}) {
    const droppable = weapons.filter((w) => w.equipped && w.isMelee && !isBodyWeapon(w));
    if (!droppable.length) return null;
    const byId = (id) => droppable.find((w) => w.id === id) ?? null;
    return byId(hands.primary) ?? byId(hands.off) ?? droppable[0];
}

/** May the winner of the test take the weapon? Degrees and a free hand (the hand rules of rules/hands.mjs) */
export function takeProblem({ degrees = 0, stored = {}, resolved = {}, weapon, alreadyTaken = false } = {}) {
    if (alreadyTaken) return 'The weapon has been taken already.';
    if ((Number(degrees) || 0) < TAKE_DEGREES) return `Taking the weapon needs ${TAKE_DEGREES} or more degrees of success.`;
    if (!weapon) return 'The weapon is not here any more.';
    return handForNewWeapon(stored, resolved, weapon) ? '' : 'No free hand for the weapon (a two-handed weapon needs both hands free).';
}
