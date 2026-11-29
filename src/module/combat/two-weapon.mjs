/** The free second attack of Two-Weapon Wielder (rules/combat-talents.mjs): its own roll, its own card, no second charge of the action account. */
import { WeaponActionData } from '../rolls/action-data.mjs';

export async function performSecondWeaponAttack(primary, { weaponId, action, penalty }) {
    const actor = primary.sourceActor;
    const weapon = actor?.items.get(weaponId);
    if (!weapon || weapon.type !== 'weapon' || !weapon.system.equipped) return ui.notifications.warn('The second weapon is not available any more: no second attack.');
    const attack = new WeaponActionData();
    const rd = attack.rollData;
    rd.weapons = [weapon];
    rd.sourceActor = actor;
    rd.targetActor = primary.targetActor;
    rd.distance = primary.distance;
    rd.initialize();
    rd.action = action;
    await rd.update();
    // the two-weapon penalty of the second roll (set after the update, which rebuilds the weapon's modifiers); no other modifier is carried over or invented
    rd.modifiers['two-weapon'] = penalty;
    if (rd.fireRate === 0) return ui.notifications.warn(`${weapon.name}: not enough ammunition for the second attack.`);
    await rd.finalize();
    await attack.performActionAndSendToChat();
}
