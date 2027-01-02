import { effectsOfWeapon, hasFlag, scaled } from './weapon-mod-model.mjs';
import { PsychicRollData, RollData, WeaponRollData } from '../rolls/roll-data.mjs';
import { toFormula } from './formula.mjs';

/**
 * @param rollData {WeaponRollData}
 */
async function calculateWeaponMaxRange(rollData) {
    const weapon = rollData.weapon;
    if (!weapon) {
        rollData.maxRange = 0;
        return;
    }

    if (weapon.isMelee) {
        rollData.maxRange = 1;
        return;
    }

    let range;
    if (Number.isInteger(weapon.system.range)) {
        range = weapon.system.range;
    } else if (weapon.system.range === '' || weapon.system.range === 'N/A') {
        range = 0;
    } else {
        try {
            const rangeCalculation = new Roll(toFormula(weapon.system.range), rollData);
            rangeCalculation.evaluateSync();
            range = rangeCalculation.total ?? 0;
        } catch (error) {
            ui.notifications.warn('The range could not be worked out. Taken as 0.');
            range = 0;
        }
    }

    // Check Maximal
    if (rollData.hasAttackSpecial('Maximal')) {
        range += 10;
    }

    // Modifications (Forearm Weapon Mounting, Pistol Grip, Compact ...): src/data/weapon-mod-effects.yml
    range = scaled(effectsOfWeapon(weapon), 'range', range);

    rollData.maxRange = range;
}

/**
 * @param rollData {PsychicRollData}
 */
async function calculatePsychicAbilityMaxRange(rollData) {
    if (!rollData.power) {
        rollData.maxRange = 0;
        return;
    }

    let range;
    if (Number.isInteger(rollData.power.system.range)) {
        range = rollData.power.system.range;
    } else if (rollData.power.system.range === '') {
        range = 0;
    } else {
        try {
            const rangeCalculation = new Roll(toFormula(rollData.power.system.range), rollData);
            await rangeCalculation.evaluate();
            range = rangeCalculation.total ?? 0;
        } catch (error) {
            ui.notifications.warn('The range could not be worked out. Taken as 0.');
            range = 0;
        }
    }

    rollData.maxRange = range;
}

export const MELEE_REACH = 3;

/** A Charge starts from a distance (the move comes first); every other melee attack needs the enemy in reach */
const REACH_EXEMPT_ACTIONS = ['Charge'];

/**
 * Is this melee attack out of reach? '' when it is fine, otherwise the reason. No target (distance 0) and ranged weapons are never blocked here.
 * @param d { weapon: { isMelee }, distance, action }
 */
export function meleeReachProblem(d = {}) {
    if (!d.weapon?.isMelee) return '';
    const dist = Number(d.distance) || 0;
    if (dist <= MELEE_REACH || REACH_EXEMPT_ACTIONS.includes(d.action)) return '';
    return `The target is ${Math.round(dist * 10) / 10} m away: a melee attack needs it within reach (${MELEE_REACH} m). Close in first.`;
}

/**
 * @param rollData {RollData}
 */
export function calculateRangeNameAndBonus(rollData) {
    if(rollData.weapon && rollData.weapon.isMelee) {
        rollData.rangeName = 'Melee';
        rollData.rangeBonus = 0;
        // a melee blow needs the enemy within reach: more than 3 m is only a warning (the player judges the map)
        const d = Number(rollData.distance) || 0;
        rollData.reachNote = d > MELEE_REACH ? `The target is ${Math.round(d * 10) / 10} m away: a melee attack needs it within reach (about ${MELEE_REACH} m).` : '';
        return;
    }

    const targetDistance = rollData.distance ?? 0;
    const maxRange = rollData.maxRange ?? 0;

    if (targetDistance === 0) {
        rollData.rangeName = 'Self';
        rollData.rangeBonus = 0;
    } else if (targetDistance <= 2) {
        // Point Blank: 2 metres or less (any distance between 0 and 2, not only exactly 2)
        rollData.rangeName = 'Point Blank';
        rollData.rangeBonus = 30;
    } else if (targetDistance <= maxRange / 2) {
        rollData.rangeName = 'Short Range';
        rollData.rangeBonus = 10;
    } else if (targetDistance <= maxRange * 2) {
        rollData.rangeName = 'Normal Range';
        rollData.rangeBonus = 0;
    } else if (targetDistance <= maxRange * 3) {
        rollData.rangeName = 'Long Range';
        rollData.rangeBonus = -10;
    } else {
        rollData.rangeName = 'Extreme Range';
        rollData.rangeBonus = -30;
    }
}

/**
 * @param rollData {WeaponRollData}
 */
export async function calculateWeaponRange(rollData) {
    await calculateWeaponMaxRange(rollData);
    calculateRangeNameAndBonus(rollData);

    // Ignore Negative Range Bonus for certain modifications
    if (rollData.rangeBonus < 0) {
        const aiming = rollData.modifiers['aim'] > 0;
        if (aiming && rollData.weapon && hasFlag(effectsOfWeapon(rollData.weapon), 'ignoreRangePenalty', { aim: rollData.modifiers['aim'] })) {
            rollData.rangeBonus = 0;
        }
        // Marksman: no penalties for firing at long or extreme range
        if (rollData.talentPlan?.effects.noRangePenalty) rollData.rangeBonus = 0;
    }
}

/**
 * @param rollData {PsychicRollData}
 */
export async function calculatePsychicPowerRange(rollData) {
    await calculatePsychicAbilityMaxRange(rollData);
    calculateRangeNameAndBonus(rollData);
    // Ignore Bonus for Psychic Powers
    rollData.rangeBonus = 0;
}
