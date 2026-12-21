import { conditionOf } from '../rules/loot/condition.mjs';

/**
 * Active effects of items: a damaged or destroyed item gives no bonus (house rule, rules/loot/condition.mjs). The effect is suppressed the way
 * Foundry suppresses the effect of an unequipped item; it comes back when the item is repaired. Nothing is deleted or changed.
 */
export class DarkHeresyActiveEffect extends ActiveEffect {
    get isSuppressed() {
        if (super.isSuppressed) return true;
        const item = this.parent?.documentName === 'Item' ? this.parent : null;
        return !!item && conditionOf(item).state !== 'intact';
    }
}
