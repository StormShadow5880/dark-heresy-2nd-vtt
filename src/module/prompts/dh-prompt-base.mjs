import { applyDataTypes } from '../sheets/dh-sheet-mixin.mjs';
import { recursiveUpdate } from '../rolls/roll-helpers.mjs';
import { markTooltips } from '../ui/tooltips.mjs';
import { enhanceInfo } from '../ui/info-toggle.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

async function onSubmit(event, form, formData) {
    applyDataTypes(form, formData);
    game.dh.log('_updateObject', { event, formData: formData.object });
    recursiveUpdate(this.data, formData.object);
    await this.data.update();
    await this.render();
}

/**
 * Base class for the roll prompts. The prompt edits `this.data` (a roll data object)
 * live while the user changes form values.
 */
export class DHPromptApplication extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        tag: 'form',
        classes: ['dialog', 'dh-prompt', 'dh-ui', 'dh-dialog'],
        position: { width: 500 },
        form: { handler: onSubmit, submitOnChange: true, closeOnSubmit: false },
    };

    /** The object that is edited by the form and is used as the template context */
    data = {};

    async _prepareContext(options) {
        await this.data.update();
        return this.data;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        // the info symbols open as a text below the row (a click), the other tooltips stay
        this._infoOpen ??= new Set();
        enhanceInfo(this.element, this._infoOpen);
        markTooltips(this.element);
        this._activateListeners($(this.element));
    }

    /**
     * @param html {jQuery}
     */
    _activateListeners(html) {}
}
