import { hasRequirement, powerState } from '../../rules/heavy.mjs';
import { itemStatus, statusText, weaponStatus } from '../../combat/heavy-state.mjs';
import { effectView } from '../../rules/item-effect-view.mjs';
import { getDefaults as getItemEffectDefaults } from '../../rules/item-effects.mjs';
import { getDefaults as getWeaponModDefaults } from '../../rules/weapon-mod-model.mjs';
import { toggleUIExpanded } from '../../rules/config.mjs';
import { DHSheetMixin } from '../dh-sheet-mixin.mjs';

export class DarkHeresyItemSheet extends DHSheetMixin(foundry.applications.sheets.ItemSheetV2) {
    static DEFAULT_OPTIONS = {
        position: { width: 600, height: 430 },
    };

    static DEFAULT_TAB = 'description';

    static PARTS = {
        sheet: { template: `systems/dark-heresy-2nd/templates/item/item-sheet.hbs`, scrollable: ['.dh-body'] },
    };

    /**
     * An item that is nested in another item (weapon modifications, attack specials, ammunition) is not in a world or actor
     * collection: the base class would try to create it. It is saved through its own update, which writes into the parent.
     */
    async _processSubmitData(event, form, submitData, options = {}) {
        // Heavy (X): a value edited by hand (also an explicit 0) is protected from the update from the compendium (rules/heavy-migration.mjs)
        const flat = foundry.utils.flattenObject(submitData ?? {});
        if (['system.heavy', 'system.heavyUnpowered'].some((k) => k in flat && Number(flat[k]) !== Number(foundry.utils.getProperty(this.item, k) ?? 0))) submitData['flags.dark-heresy-2nd.heavyManual'] = true;
        if (this.item.isNestedItem?.()) return this.item.update(submitData);
        return super._processSubmitData(event, form, submitData, options);
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.item = this.item;
        context.isGM = game.user.isGM;
        // read-only list of the effects of this item (rules/item-effect-view.mjs)
        // Heavy (X): the requirement and, for an item of a character, the current status (rules/heavy.mjs)
        if (['weapon', 'armour'].includes(this.item.type) && hasRequirement(this.item)) {
            const owner = this.item.actor ?? null;
            const st = this.item.type === 'weapon' && owner ? weaponStatus(owner, this.item) : itemStatus(owner, this.item);
            context.heavyText = statusText(st);
            context.heavyPenalty = st.penalty;
            if (this.item.type === 'armour' && Number(this.item.system.heavyUnpowered) > 0) {
                const ps = powerState(this.item);
                context.heavyText += ` · ${game.i18n.localize('DH2.Heavy.Powered')}: ${game.i18n.localize(ps === null ? 'DH2.Heavy.PoweredUnknown' : ps ? 'DH2.Heavy.PoweredOn' : 'DH2.Heavy.PoweredOff')}`;
            }
        }
        context.effectView = effectView(this.item, { wmDefaults: getWeaponModDefaults(), itemDefaults: getItemEffectDefaults() });
        return context;
    }

    _activateListeners(html) {
        super._activateListeners(html);
        // the name of a codex sheet is a text area (long names wrap); Enter must not add a line break
        html.find('textarea.dh-codex__name').on('keydown', (ev) => {
            if (ev.key === 'Enter') ev.preventDefault();
        });
        if (!this.isEditable) return;

        html.find('.sheet-control__hide-control').click(async (ev) => await this._sheetControlHideToggle(ev));
        html.find('.effect-delete').click(async (ev) => await this._effectDelete(ev));
        html.find('.effect-edit').click(async (ev) => await this._effectEdit(ev));
        html.find('.effect-create').click(async (ev) => await this._effectCreate(ev));
        html.find('.effect-enable').click(async (ev) => await this._effectEnable(ev));
        html.find('.effect-disable').click(async (ev) => await this._effectDisable(ev));
    }

    async _sheetControlHideToggle(event) {
        event.preventDefault();
        const displayToggle = $(event.currentTarget);
        $('span', displayToggle).first().toggleClass('active');
        const target = displayToggle.data('toggle');
        $('.' + target).toggle();
        toggleUIExpanded(target);
    }

    async _effectDisable(event) {
        event.preventDefault();
        const div = $(event.currentTarget);
        const effect = this.item.effects.get(div.data('effectId'));
        effect.update({disabled: true});
    }

    async _effectEnable(event) {
        event.preventDefault();
        const div = $(event.currentTarget);
        const effect = this.item.effects.get(div.data('effectId'));
        effect.update({disabled: false});
    }

    async _effectDelete(event) {
        event.preventDefault();
        const div = $(event.currentTarget);
        const effect = this.item.effects.get(div.data('effectId'));
        effect.delete();
    }

    async _effectEdit(event) {
        event.preventDefault();
        const div = $(event.currentTarget);
        const effect = this.item.effects.get(div.data('effectId'));
        effect.sheet.render({ force: true });
    }

    async _effectCreate(event) {
        event.preventDefault();
        return this.item.createEmbeddedDocuments('ActiveEffect', [{
            name: 'New Effect',
            img: 'icons/svg/aura.svg',
            origin: this.item.uuid,
            disabled: true
        }], { renderSheet: true })
    }
}
