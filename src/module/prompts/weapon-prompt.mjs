import { blockMessage } from '../combat/item-condition.mjs';
import { runTwoWeaponSequence } from '../rules/combat-talents.mjs';
import { checkPending, claimPending, storePending } from '../combat/two-weapon.mjs';
import { claimWhirlwind } from '../combat/whirlwind.mjs';
import { guardAction, guardCombatAction } from '../combat/action-account.mjs';
import { blockOf } from '../combat/weapon-state.mjs';
import { DHPromptApplication } from './dh-prompt-base.mjs';

export class WeaponAttackDialog extends DHPromptApplication {
    static DEFAULT_OPTIONS = {
        id: 'dh-weapon-attack-dialog',
        window: { title: 'Weapon Attack' },
    };

    static PARTS = {
        prompt: { template: 'systems/dark-heresy-2nd/templates/prompt/weapon-roll-prompt.hbs' },
    };

    /**
     * @param weaponActionData {WeaponActionData}
     * @param options
     */
    constructor(weaponActionData = {}, options = {}) {
        super(options);
        this.weaponAttackData = weaponActionData;
        this.data = weaponActionData.rollData;
        this.initialized = false;
    }

    _activateListeners(html) {
        html.find('.weapon-select').change(async (ev) => await this._updateWeapon(ev));
        html.find('#attack-roll').click(async (ev) => await this._rollAttack(ev));
        html.find('#attack-cancel').click(async (ev) => await this._cancelAttack(ev));
    }

    async _updateWeapon(event) {
        this.data.selectWeapon(event.target.name);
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

    async _cancelAttack(event) {
        await this.close();
    }

    async _rollAttack(event) {
        // a second click while the attack is made must not make another one
        if (this._busy) return;
        this._busy = true;
        try {
            await this._performAttack();
        } finally {
            this._busy = false;
        }
    }

    async _performAttack() {
        if (this.data.fireRate === 0) {
            ui.notifications.warn(`The magazine runs dry. Reload!`);
            return;
        }
        const actor = this.data.sourceActor;
        // a damaged or destroyed weapon cannot attack (house rule): checked here, where every attack ends
        const damaged = blockMessage(this.data.weapon);
        if (damaged) return ui.notifications.warn(damaged);
        // a jammed or overheated ranged weapon does not fire (melee profiles of the same weapon, e.g. Weapon Butt, are no shots)
        if (this.data.weapon?.isRanged && !this.data.weapon.isWeaponButt) {
            const block = blockOf(this.data.weapon);
            if (block) return ui.notifications.warn(block);
        }

        // The second attack of a Two-Weapon Attack: no action is charged, the stored attack is used up (and checked again) first
        if (this.data.secondAttack) {
            const stored = this.data.secondAttack;
            const check = checkPending(actor, stored);
            if (!check.ok) return ui.notifications.warn(`The second blow is no longer possible: ${check.reasons.join('; ')}.`);
            if (!(await claimPending(actor, stored.id))) return ui.notifications.warn('The moment has passed: that second blow is gone.');
            await this.data.finalize();
            await this.weaponAttackData.performActionAndSendToChat();
            await this.close();
            return;
        }

        await this.data.finalize();
        // "Attack with both weapons?": the Half Action and the Attack action are charged ONCE; the first attack is made now, the second one is stored
        const plan = this.data.twoWeaponPlan;
        const secondary = this.data.twoWeaponChoice;
        const firstWeaponId = this.data.weapon?.id;
        const result = await runTwoWeaponSequence({
            plan,
            charge: async () => (await claimWhirlwind(actor, { actionName: this.data.action, targetTokenUuid: this.data.targetTokenUuid ?? null, weaponId: this.data.weapon?.id ?? null })) || (plan?.enabled && plan.allowed ? guardAction(actor, { name: `Two-Weapon Attack (${this.data.action} + ${secondary.action})`, cost: 1, attack: true }) : guardCombatAction(actor, this.data.action)),
            attackPrimary: () => this.weaponAttackData.performActionAndSendToChat(),
            deferSecond: async () => {
                await storePending(actor, { firstWeaponId, weaponId: secondary.weaponId, action: secondary.action, plan });
                ui.notifications.info('Two weapons, two blows: the second one waits in the Combat tab.');
            },
        });
        if (!result.ok) return;
        await this.close();
    }
}

/**
 *
 * @param weaponAttackData {WeaponActionData}
 */
export async function prepareWeaponRoll(weaponAttackData) {
    const prompt = new WeaponAttackDialog(weaponAttackData);
    await prompt.render({ force: true });
}
