/**
 * Bracing a Heavy weapon (rules/bracing.mjs): the action "Brace Heavy Weapon" (Half Action, books through the action account in combat),
 * the state on the actor (flag bracedWeapon = id of the weapon) and its end: moving the token, putting the weapon away.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { guardAction } from '../combat/action-account.mjs';
import { BRACE_FLAG, isBraced, weaponSupport } from '../combat/heavy-state.mjs';
import { isHeavyClass } from '../rules/bracing.mjs';
import { isStowedItem } from '../combat/container-state.mjs';

/** Brace the weapon (Half Action); a second use puts the support away (free, it is no action) */
export async function braceWeapon(actor, weaponId) {
    const weapon = actor?.items.get(weaponId);
    if (!weapon || weapon.type !== 'weapon' || !isHeavyClass(weapon)) return false;
    if (isBraced(actor, weapon)) {
        await actor.unsetFlag(SYSTEM_ID, BRACE_FLAG);
        return true;
    }
    if (!weapon.system.equipped || isStowedItem(weapon)) { ui.notifications.warn(tr('DH2.Brace.NotReady', { name: weapon.name })); return false; }
    const sup = weaponSupport(actor, weapon);
    if (sup.supported) { ui.notifications.info(tr('DH2.Brace.Already', { name: weapon.name })); return false; }
    if (!(await guardAction(actor, { name: tr('DH2.Brace.Action', { name: weapon.name }), cost: 1 }))) return false;
    await actor.setFlag(SYSTEM_ID, BRACE_FLAG, weapon.id);
    ui.notifications.info(tr('DH2.Brace.Done', { name: weapon.name }));
    return true;
}

/** Moving ends the bracing (a pivot of 45 degrees is allowed and is not tracked) */
export function registerBraceHooks() {
    Hooks.on('updateToken', (token, change, options, userId) => {
        if (userId !== game.user.id || !('x' in change || 'y' in change)) return;
        const actor = token.actor;
        if (actor?.getFlag(SYSTEM_ID, BRACE_FLAG)) actor.unsetFlag(SYSTEM_ID, BRACE_FLAG).catch(() => {});
    });
    Hooks.on('updateItem', (item, change, options, userId) => {
        if (userId !== game.user.id || foundry.utils.getProperty(change, 'system.equipped') !== false) return;
        const actor = item.parent;
        if (actor?.getFlag?.(SYSTEM_ID, BRACE_FLAG) === item.id) actor.unsetFlag(SYSTEM_ID, BRACE_FLAG).catch(() => {});
    });
}
