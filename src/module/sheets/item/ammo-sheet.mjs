import { DarkHeresyItemContainerSheet } from './item-container-sheet.mjs';
import { automationOf, effectsOf } from '../../rules/ammo-model.mjs';

const describe = (e) => {
    const when = e.when?.targetTrait ? ` (target with the ${e.when.targetTrait} trait)` : '';
    switch (e.op) {
        case 'add': return { text: `${e.value >= 0 ? '+' : '−'}${Math.abs(e.value)}${e.perPsyRating ? ' per Psy Rating' : ''} ${e.target}${when}`, manual: false };
        case 'set': return { text: `${e.target} = ${e.value}`, manual: false };
        case 'damage-type': return { text: `damage type ${e.value}`, manual: false };
        case 'special-add': return { text: `adds ${e.name}`, manual: false };
        case 'special-remove': return { text: `removes ${e.name}`, manual: false };
        case 'manual': return { text: `${e.text}${e.test ? ` — ${e.test}` : ''}`, manual: true };
        default: return { text: String(e.op), manual: true };
    }
};


export class DarkHeresyAmmoSheet extends DarkHeresyItemContainerSheet {
    static DEFAULT_OPTIONS = {
        position: { width: 680, height: 470 },
    };

    static DEFAULT_TAB = 'stats';

    static PARTS = {
        sheet: { template: `systems/dark-heresy-2nd/templates/item/item-ammo-sheet.hbs`, scrollable: ['.dh-body'] },
    };

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const effects = effectsOf(this.item);
        context.ammoEffects = effects.map((e) => ({ ...describe(e), verified: e.verified ?? '' }));
        context.ammoAutomation = automationOf(effects);
        return context;
    }

    canAdd(itemData) {
        if (!super.canAdd(itemData)) {
            return false;
        }
        // Every item can only be added once for weapons
        if (this.item.items?.some((i) => i.name === itemData.name)) {
            ui.notifications.info('Ammo can only hold one ' + itemData.name);
            return false;
        }
        return true;
    }
}
