import { addedSpecials, bonuses, effectsOfWeapon, removedSpecials } from './weapon-mod-model.mjs';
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
const situation = (rollData, item) => ({ action: rollData.action, ranged: !!item?.isRanged, aim: Number(rollData.modifiers?.aim) || 0, hasSpecial: (name) => !!rollData.hasAttackSpecial?.(name) });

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
    const effects = effectsOfAction(rollData);
    // decided on the specials as they are BEFORE anything is removed (Mono does nothing while a Power Field is on)
    const removed = removedSpecials(effects, { hasSpecial: (name) => rollData.attackSpecials.some((i) => i.name === name) });
    for (const name of removed) rollData.attackSpecials.findSplice((i) => i.name === name);
    // specials of active modifications (Tox Dispenser: Toxic; Warpleech Canister: Crippling against Daemonic)
    const targetTraits = [...(rollData.targetActor?.items ?? [])].filter((i) => i.type === 'trait').map((i) => i.name);
    for (const sp of addedSpecials(effects, { targetTraits })) {
        const have = rollData.attackSpecials.find((i) => i.name === sp.name);
        if (!have) rollData.attackSpecials.push({ name: sp.name, level: sp.level });
        else if (typeof sp.level === 'number' && sp.level > (Number(have.level) || 0)) have.level = sp.level;
    }
}

/**
 * @param rollData {WeaponRollData}
 */
export async function calculateWeaponModifiersAttackBonuses(rollData) {
    // Reset Data -- this prevents needing to ensure removal if modifiers change
    rollData.weaponModifiers = {};
    const item = rollData.weapon ?? rollData.power;
    if (!item) return;
    // Preserve the installed item's name (e.g. Omni-Scope, not its internal Red-Dot label).
    const effects = effectsOfAction(rollData).map((e) => ({ ...e, label: e.mod || e.label }));
    Object.assign(rollData.weaponModifiers, bonuses(effects, 'attack', situation(rollData, item)));
}
