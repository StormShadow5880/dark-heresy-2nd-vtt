import { blockMessage } from '../combat/item-condition.mjs';
import { runTwoWeaponSequence } from '../rules/combat-talents.mjs';
import { luminenStrain } from '../rules/luminen.mjs';
import { checkPending, claimPending, secondTargetProblem, storePending } from '../combat/two-weapon.mjs';
import { addFollowUp, checkFollowUp, claimFollowUp } from '../combat/follow-up.mjs';
import { carryOver, devastatingOffer, doubleTapRecord } from '../rules/follow-up.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { claimWhirlwind } from '../combat/whirlwind.mjs';
import { guardAction, guardCombatAction } from '../combat/action-account.mjs';
import { blockOf } from '../combat/weapon-state.mjs';
import { consumeInspired } from '../combat/inspire.mjs';
import { forgetAttack, rememberAttack } from '../rolls/dialog-memory-store.mjs';
import { aimSegments, attackTiles, dialFill, talentViews } from '../rules/attack-view.mjs';
import { DarkHeresySettings } from '../dark-heresy-settings.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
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
        // compact window: the tiles only choose the action in the one original field, the panel only shows the original fields
        html.find('.dm-mode').click((ev) => {
            ev.preventDefault();
            const select = this.element.querySelector('select[name="action"]');
            if (!select || ev.currentTarget.disabled) return;
            select.value = ev.currentTarget.dataset.actionName;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        // quick bar: buttons and an unnamed select drive the original fields, they hold no value of their own
        const fire = (el) => el.dispatchEvent(new Event('change', { bubbles: true }));
        html.find('.dm-aim').click((ev) => {
            ev.preventDefault();
            const el = this.element.querySelector('select[name="modifiers.aim"]');
            if (el) { el.value = ev.currentTarget.dataset.value; fire(el); }
        });
        html.find('.dm-sight').change((ev) => {
            const el = this.element.querySelector('select[name="visibility"]');
            if (el) { el.value = ev.currentTarget.value; fire(el); }
        });
        html.find('.dm-talent').click((ev) => {
            ev.preventDefault();
            const el = [...this.element.querySelectorAll('input[type="checkbox"]')].find((i) => i.name === `talentSelected.${ev.currentTarget.dataset.tick}`);
            if (el && !el.disabled) { el.checked = !el.checked; fire(el); }
        });
        html.find('.dm-tab').click((ev) => {
            ev.preventDefault();
            this._panelTab = ev.currentTarget.dataset.tab;
            this._setPanel(true);
            this.element.querySelector('.dm-attack').dataset.tab = this._panelTab;
            this.element.querySelectorAll('.dm-tab').forEach((b) => b.setAttribute('aria-pressed', String(b === ev.currentTarget)));
        });
        html.find('.dm-filter').on('input', (ev) => {
            const q = ev.currentTarget.value.toLowerCase();
            this.element.querySelectorAll('.dm-trow').forEach((r) => { r.hidden = !!q && !r.dataset.search.includes(q); });
        });
        html.find('[data-dm-panel]').click((ev) => {
            ev.preventDefault();
            this._setPanel(ev.currentTarget.dataset.dmPanel === 'open' ? true : !this._panelOpen);
        });
        html.find('.weapon-select').change(async (ev) => await this._updateWeapon(ev));
        html.find('#attack-roll').click(async (ev) => await this._rollAttack(ev));
        html.find('#attack-cancel').click(async (ev) => await this._cancelAttack(ev));
        html.find('#forget-memory').click(async (ev) => {
            ev.preventDefault();
            forgetAttack(this.data.sourceActor);
            this.data.visibility = 'none';
            this.data.modifiers.difficulty = 0;
            this.data.modifiers.modifier = 0;
            this.data.remembered = false;
            await this.data.update();
            await this.render();
        });
    }

    _setPanel(open) {
        this._panelOpen = !!open;
        const root = this.element?.querySelector('.dm-attack');
        if (root) root.dataset.open = String(this._panelOpen);
        this.setPosition({ width: this._panelOpen ? 860 : 520 });
        this.element?.querySelector('[data-dm-panel="toggle"]')?.setAttribute('aria-expanded', String(this._panelOpen));
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        if (this.data.ui?.compact) this.setPosition({ width: this._panelOpen ? 860 : 520 });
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
        const context = await super._prepareContext(options);
        const compact = !game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.classicAttackDialog);
        const { tiles, more } = attackTiles(this.data.actionOptions ?? [], this.data.action, !!this.data.weapon?.isRanged);
        this.data.ui = {
            compact,
            open: !!this._panelOpen || !!this.data.weaponSelect,
            icons: `systems/${SYSTEM_ID}/icons/attack`,
            tiles,
            more,
            fill: dialFill(this.data.result?.target),
            count: this.data.result?.lines?.length ?? 0,
            tab: this._panelTab ?? 'options',
            aim: this.data.canAim ? aimSegments(this.data.aims, this.data.modifiers?.aim ?? 0) : [],
            talents: talentViews(this.data.talentOptions ?? []),
            sights: (this.data.sightOptions ?? []).map((o) => ({ ...o, selected: o.value === this.data.visibility })),
        };
        if (this.data.weaponSelect) this._panelOpen = true;
        return context;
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

    /** Double Tap: what the first attack of a two-weapon ranged attack leaves for the second one (rules/follow-up.mjs) */
    /** Luminen Shock / Blast: after the attack a Toughness test, a failure is 1 Fatigue (rules/luminen.mjs) */
    async _luminenStrain(actor) {
        if (!this.data.weapon?.isLuminen) return;
        const toughness = Number(actor.characteristics?.toughness?.total);
        if (!Number.isFinite(toughness)) return;
        const check = await actor.rollCheck(toughness);
        const strain = luminenStrain({ success: check.success });
        if (strain.fatigue) await actor.update({ 'system.fatigue.value': Number(actor.system.fatigue?.value ?? 0) + strain.fatigue });
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>${foundry.utils.escapeHTML(this.data.weapon.name)}</h3><p>Toughness ${check.roll.total} against ${toughness}: ${foundry.utils.escapeHTML(strain.text)}</p></div>` });
    }

    /** Inspire: the attack that was made used the +10 up */
    async _spendInspired(actor) {
        if (this.data.tacticalKeys?.includes('inspired')) await consumeInspired(actor);
    }

    _doubleTapRecord(actor) {
        const rd = this.data;
        return doubleTapRecord({ talents: talentsOf(actor.items), ranged: !!rd.weapon?.isRanged, action: rd.action, success: !!rd.success, targetUuid: rd.targetTokenUuid ?? null });
    }

    /** Devastating Assault: an All Out Attack that hit leaves one free second All Out Attack on the same target (never after a follow-up, never after a miss) */
    async _offerFollowUps(actor) {
        const rd = this.data;
        const offer = devastatingOffer({ talents: talentsOf(actor.items), action: rd.action, melee: !!rd.weapon?.isMelee, success: !!rd.success, isFollowUp: !!rd.secondAttack?.followUp });
        if (!offer.ok) return;
        // a target without a token on the map is remembered by its actor; with neither the blow cannot be offered, and the player is told why
        const targetUuid = rd.targetTokenUuid ?? rd.targetActor?.uuid ?? null;
        if (!targetUuid || !rd.weapon?.id) return ui.notifications.warn('Devastating Assault: the free All Out Attack cannot be offered, no target or weapon is known.');
        const manual = carryOver(rd.modifiers);
        const entry = await addFollowUp(actor, { kind: 'devastating', weaponId: rd.weapon.id, targetUuid, targetName: rd.targetActor?.name ?? '', manual });
        if (entry) ui.notifications.info('Devastating Assault: a free All Out Attack waits in the Combat tab.');
    }

    async _performAttack() {
        if (this.data.fireRate === 0) {
            ui.notifications.warn(`The magazine runs dry. Reload!`);
            return;
        }
        const actor = this.data.sourceActor;
        rememberAttack(actor, this.data);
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
            // a free follow-up (Counter Attack, Devastating Assault: combat/follow-up.mjs) is its own list; the second blow of a two-weapon attack is the pending attack
            const check = stored.followUp ? checkFollowUp(actor, stored) : checkPending(actor, stored);
            if (!check.ok) return ui.notifications.warn(`That blow is no longer possible: ${check.reasons.join('; ')}.`);
            // two targets of a Two-Weapon Attack: within 10 m of each other unless Independent Targeting
            if (!stored.followUp) {
                const far = secondTargetProblem(actor, stored, this.data.targetTokenUuid ?? null);
                if (far) return ui.notifications.warn(far);
            }
            if (!(await (stored.followUp ? claimFollowUp(actor, stored.id) : claimPending(actor, stored.id)))) return ui.notifications.warn('The moment has passed: that blow is gone.');
            await this.data.finalize();
            await this.weaponAttackData.performActionAndSendToChat();
            await this._spendInspired(actor);
            await this._luminenStrain(actor);
            await this._offerFollowUps(actor);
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
            attackPrimary: async () => {
                await this.weaponAttackData.performActionAndSendToChat();
                await this._spendInspired(actor);
            await this._luminenStrain(actor);
                await this._offerFollowUps(actor);
            },
            deferSecond: async () => {
                await storePending(actor, { firstWeaponId, weaponId: secondary.weaponId, action: secondary.action, plan, doubleTap: this._doubleTapRecord(actor), firstTargetUuid: this.data.targetTokenUuid ?? null });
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
