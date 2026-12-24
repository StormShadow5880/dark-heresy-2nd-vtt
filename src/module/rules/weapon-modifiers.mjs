import { bonuses, effectsOfWeapon, removedSpecials } from './weapon-mod-model.mjs';
import { WeaponRollData } from '../rolls/roll-data.mjs';

export async function updateWeaponModifiers(rollData) {
    rollData.weaponModifiers = [];

    let actionItem = rollData.weapon ?? rollData.power;
    if(!actionItem) return;

    for (const i of actionItem.items) {
        if (i.isWeaponModification && (i.system.equipped || i.system.enabled)) {
            rollData.weaponModifiers.push({
                name: i.name,
                level: i.level,
            });
        }
    }
}

/** The effects of the installed, switched-on modifications of the action's weapon (data: src/data/weapon-mod-effects.yml) */
const effectsOfAction = (rollData) => {
    const item = rollData.weapon ?? rollData.power;
    return item ? effectsOfWeapon(item) : [];
};
const situation = (rollData, item) => ({ action: rollData.action, ranged: !!item?.isRanged, aim: Number(rollData.modifiers?.aim) || 0 });

export async function calculateWeaponModifiersDamageBonuses(actionData, hit) {
    const effects = effectsOfAction(actionData.rollData);
    const item = actionData.rollData.weapon ?? actionData.rollData.power;
    Object.assign(hit.modifiers, bonuses(effects, 'damage', situation(actionData.rollData, item)));
}

export async function calculateWeaponModifiersPenetrationBonuses(actionData, hit) {
    const effects = effectsOfAction(actionData.rollData);
    const item = actionData.rollData.weapon ?? actionData.rollData.power;
    Object.assign(hit.penetrationModifiers, bonuses(effects, 'penetration', situation(actionData.rollData, item)));
}

export async function calculateWeaponModifiersAttackSpecials(rollData) {
    for (const name of removedSpecials(effectsOfAction(rollData))) rollData.attackSpecials.findSplice((i) => i.name === name);
}

/**
 * @param rollData {WeaponRollData}
 */
export async function calculateWeaponModifiersAttackBonuses(rollData) {
    // Reset Data -- this prevents needing to ensure removal if modifiers change
    rollData.weaponModifiers = {};
    const item = rollData.weapon ?? rollData.power;
    if (!item) return;
    Object.assign(rollData.weaponModifiers, bonuses(effectsOfAction(rollData), 'attack', situation(rollData, item)));
}
