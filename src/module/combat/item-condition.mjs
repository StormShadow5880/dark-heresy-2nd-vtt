/**
 * Condition of items at the points of use (Foundry glue; the model is rules/loot/condition.mjs). A damaged or destroyed item does nothing:
 * the check sits where the game rules run (attack, armour, ammunition, equipment actions, HUD), not in the looks of a sheet.
 */
import { tr } from '../i18n.mjs';
import { stateOf, isUsable } from '../rules/loot/condition.mjs';

export { isUsable, stateOf };

/** Why the item cannot be used (a translated sentence), or null when it can */
export function blockMessage(item) {
    const s = stateOf(item);
    return s === 'intact' ? null : tr(`DH2.ItemCondition.Block.${s}`, { name: item?.name ?? '' });
}

/** Tells the user why and returns true when the item cannot be used */
export function warnIfBlocked(item) {
    const m = blockMessage(item);
    if (m) ui.notifications.warn(m);
    return !!m;
}
