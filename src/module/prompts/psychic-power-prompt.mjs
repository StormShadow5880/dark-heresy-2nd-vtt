import { preparePsychicTargets } from '../combat/psychic-targeting.mjs';
import { guardPower } from '../combat/action-account.mjs';
import { autoCombatEnabled } from '../actions/combat-resolution-manager.mjs';
import { canUse as canUseConduit, effectiveRating } from '../rules/warp-conduit.mjs';
import { spendFatePoint } from '../rules/fate.mjs';
import { showDice } from '../rolls/dice-animation.mjs';
import { DHPromptApplication } from './dh-prompt-base.mjs';

export class PsychicPowerDialog extends DHPromptApplication {
    static DEFAULT_OPTIONS = {
        id: 'dh-psychic-power-dialog',
        window: { title: 'Psychic Power' },
    };

    static PARTS = {
        prompt: { template: 'systems/dark-heresy-2nd/templates/prompt/psychic-power-roll-prompt.hbs' },
    };

    /**
     * @param psychicAttackData {PsychicActionData}
     * @param options
     */
    constructor(psychicAttackData = {}, options = {}) {
        super(options);
        this.psychicAttackData = psychicAttackData;
        this.data = psychicAttackData.rollData;
        this.initialized = false;
    }

    _activateListeners(html) {
        html.find('.power-select').change(async (ev) => await this._updatePower(ev));
        html.find('#power-roll').click(async (ev) => await this._rollPower(ev));
        html.find('#power-cancel').click(async (ev) => await this._cancelPower(ev));
    }

    async _updatePower(event) {
        this.data.selectPower(event.target.name);
        await this.data.update();
        await this.render();
    }

    async _prepareContext(options) {
        // Initial Values
        if (!this.initialized) {
            this.data.initialize();
            this.initialized = true;
        }
        return super._prepareContext(options);
    }

    async _cancelPower(event) {
        await this.close();
    }

    async _rollPower(event) {
        // pushing further than the kind of psyker allows is not possible
        if (this.data.push?.over) {
            ui.notifications.warn(this.data.push.message);
            return;
        }
        // Warp Conduit: the d5 is rolled by the system and added to the rating that is really used; the Fate Point is spent only when the power is manifested
        const chosen = this.data.pr;
        const undoConduit = async () => { this.data.pr = chosen; this.data.conduitRoll = null; await this.data.update(); };
        if (this.data.hasConduit && this.data.useConduit) {
            const can = canUseConduit({ hasTalent: true, fate: this.data.sourceActor.system?.fate?.value });
            if (!can.ok) return ui.notifications.warn(can.reason);
            const d5 = await new Roll('1d5').evaluate();
            showDice(d5);
            this.data.conduitRoll = d5.total;
            this.data.pr = effectiveRating(chosen, d5.total);
            await this.data.update();
        } else this.data.conduitRoll = null;
        if (!(await preparePsychicTargets(this.data))) return undoConduit();
        await this.data.finalize();
        if (!(await guardPower(this.data.sourceActor, this.data.power))) return undoConduit();
        if (this.data.conduitRoll) {
            const spent = await spendFatePoint(this.data.sourceActor, { label: 'Warp Conduit' });
            if (!spent.ok) { ui.notifications.warn(spent.reason); return undoConduit(); }
        }
        await this.psychicAttackData.performActionAndSendToChat();
        await this.close();
    }
}

/**
 *
 * @param psychicAttackData {PsychicActionData}
 */
export async function preparePsychicPowerRoll(psychicAttackData) {
    const prompt = new PsychicPowerDialog(psychicAttackData);
    await prompt.render({ force: true });
}
