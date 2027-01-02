import { blockMessage } from '../combat/item-condition.mjs';
import { meleeReachProblem } from '../rules/range.mjs';
import { runTwoWeaponSequence } from '../rules/combat-talents.mjs';
import { luminenStrain } from '../rules/luminen.mjs';
import { checkPending, claimPending, secondTargetProblem, storePending } from '../combat/two-weapon.mjs';
import { addFollowUp, checkFollowUp, claimFollowUp } from '../combat/follow-up.mjs';
import { carryOver, devastatingOffer, doubleTapRecord } from '../rules/follow-up.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { claimWhirlwind } from '../combat/whirlwind.mjs';
import { guardAction, guardCombatAction } from '../combat/action-account.mjs';
import { blockOf, troubleView } from '../combat/weapon-state.mjs';
import { consumeInspired } from '../combat/inspire.mjs';
import { forgetAttack, rememberAttack } from '../rolls/dialog-memory-store.mjs';
import { fitTags, observeTags, placeTwoWeapon, toggleTagDetail } from '../ui/attack-layout.mjs';
import { isSuppressing, gangingUp } from '../rules/roll-summary.mjs';
import { openingPosition, PanelState, dualView, aimIntent, aimSegments, attackTiles, dialFill, onceAtATime, panelPlacement, rangedFacts, sightIntent, situationToggles, talentIntent, talentViews, tileIntent, toggleIntent, weaponTags } from '../rules/attack-view.mjs';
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

    /** The one original field of the form (the quick controls only set it and let it say "change"; they hold no value of their own) */
    _field(name) {
        return [...this.element.querySelectorAll('input, select')].find((el) => el.name === name);
    }

    _drive({ field, value }) {
        const el = this._field(field);
        if (!el || el.disabled) return;
        if (el.type === 'checkbox') el.checked = !!value;
        else el.value = String(value);
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    _activateListeners(html) {
        const el = this.element;
        html.find('.dm-mode').click((ev) => { ev.preventDefault(); if (!ev.currentTarget.disabled) this._drive(tileIntent(ev.currentTarget.dataset.actionName)); });
        html.find('.dm-choice').click((ev) => {
            ev.preventDefault();
            const { field, value } = ev.currentTarget.dataset;
            this._drive({ field, value });
        });
        html.find('.dm-other').change((ev) => {
            if (ev.currentTarget.value) this._drive(tileIntent(ev.currentTarget.value));
        });
        html.find('.dm-aim').click((ev) => { ev.preventDefault(); this._drive(aimIntent(ev.currentTarget.dataset.value)); });
        html.find('.dm-sight').change((ev) => this._drive(sightIntent(ev.currentTarget.value)));
        html.find('.dm-talent').click((ev) => {
            ev.preventDefault();
            if (ev.currentTarget.getAttribute('aria-disabled') === 'true') return;
            const box = this._field(`talentSelected.${ev.currentTarget.dataset.tick}`);
            if (box) this._drive(talentIntent(ev.currentTarget.dataset.tick, !box.checked));
        });
        html.find('.dm-toggle').click((ev) => {
            ev.preventDefault();
            if (ev.currentTarget.getAttribute('aria-disabled') === 'true') return;
            const box = this._field(ev.currentTarget.dataset.field);
            if (box) this._drive(toggleIntent(ev.currentTarget.dataset.field, !box.checked));
        });
        html.find('.dm-tab').click((ev) => {
            ev.preventDefault();
            this._panel.setTab(ev.currentTarget.dataset.tab);
            this._setPanel(true, ev.currentTarget);
        });
        html.find('.dm-tag--more').click((ev) => { ev.preventDefault(); toggleTagDetail(this.element); });
        html.find('.dm-filter').on('input', (ev) => { this._panel.filter = ev.currentTarget.value; this._applyFilter(); });
        html.find('.dh-dialog-body').on('scroll', (ev) => { this._panel.scroll = ev.currentTarget.scrollTop; });
        html.find('[data-dm-panel]').click((ev) => {
            ev.preventDefault();
            this._setPanel(ev.currentTarget.dataset.dmPanel === 'open' ? true : !this._panel.open, ev.currentTarget);
        });
        // Escape closes the open panel first (the window stays), the focus goes back to what opened it
        el.addEventListener('keydown', (ev) => {
            if (ev.key !== 'Escape' || !this._panel.open || !this.data.ui?.compact) return;
            ev.stopPropagation();
            ev.preventDefault();
            this._setPanel(false);
        }, true);
        // the dice tilt when the roll is really confirmed; nothing waits for it
        html.find('#attack-roll').on('pointerdown', (ev) => ev.currentTarget.classList.add('dm-rolling'));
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

    get _panel() {
        if (!this._panelState) {
            let saved = {};
            try { saved = game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.attackPanel) ?? {}; } catch (e) { saved = {}; }
            this._panelState = new PanelState(saved);
        }
        return this._panelState;
    }

    _applyFilter() {
        const q = (this._panel.filter ?? '').toLowerCase();
        this.element?.querySelectorAll('.dm-list--talents .dm-trow').forEach((r) => { r.hidden = !!q && !(r.dataset.search ?? '').includes(q); });
    }

    /** Opens or closes the panel: right of the window, the window moved left, or as an overlay (rules/attack-view.mjs panelPlacement) */
    _setPanel(open, opener = null) {
        const state = this._panel;
        const entering = open && !state.open;
        state.open = !!open;
        if (state.open && opener) this._opener = opener;
        try { game.settings.set(SYSTEM_ID, DarkHeresySettings.SETTINGS.attackPanel, state.toJSON()); } catch (e) { /* a preference only */ }
        this._layout();
        if (entering && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
            this.element.querySelector('.dh-dialog-body')?.animate?.(
                [{ transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 135, easing: 'ease-out' });
        }
        if (!state.open) (this._opener?.isConnected ? this._opener : this.element?.querySelector('[data-dm-panel="toggle"]'))?.focus?.();
    }

    _layout() {
        const root = this.element?.querySelector('.dm-attack');
        if (!root) return;
        const state = this._panel;
        let place = { mode: 'right', width: 776, left: this.position.left };
        if (state.open) {
            const sidebar = document.getElementById('sidebar')?.getBoundingClientRect?.().width ?? 0;
            let scale = 1;
            try { scale = Number(game.settings.get('core', 'uiConfig')?.uiScale) || 1; } catch (e) { scale = 1; }
            place = panelPlacement({ mainWidth: 466, panelWidth: 310, left: this.position.left ?? 0, viewport: window.innerWidth, sidebar, scale });
        }
        root.dataset.open = String(state.open);
        root.dataset.tab = state.tab;
        root.dataset.overlay = String(state.open && place.mode === 'overlay');
        root.querySelectorAll('.dm-tab[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === state.tab)));
        root.querySelector('[data-dm-panel="toggle"]')?.setAttribute('aria-expanded', String(state.open));
        const width = state.open && place.mode !== 'overlay' ? place.width : 466;
        if (this.position.width !== width || (state.open && this.position.left !== place.left)) {
            this.setPosition(state.open ? { width, left: place.left } : { width });
        }
        this._base = place;
        fitTags(this.element);
    }

    _centerOnce() {
        if (this._positioned || !this.element?.isConnected) return;
        const rect = this.element.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const sidebar = document.getElementById('sidebar')?.getBoundingClientRect?.().width ?? 0;
        this.setPosition(openingPosition(rect, window.innerWidth, window.innerHeight, sidebar));
        this._positioned = true;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        if (!this.data.ui?.compact) return this._centerOnce();
        placeTwoWeapon(this.element);
        this._layout();
        this._centerOnce();
        // the tags that fit; again whenever the card changes its width (window, panel, UI scale)
        this._tagObserver?.disconnect();
        fitTags(this.element);
        this._tagObserver = observeTags(this.element);
        // a redraw keeps the filter and the scroll position of the panel
        const input = this.element.querySelector('.dm-filter');
        if (input) input.value = this._panel.filter;
        this._applyFilter();
        const body = this.element.querySelector('.dh-dialog-body');
        if (body) body.scrollTop = this._panel.scroll;
        // Animate only the dial; never replay a panel transition when the form updates.
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        const arc = this.element.querySelector('.dm-arc');
        if (arc && !reduce) requestAnimationFrame(() => arc.setAttribute('stroke-dasharray', `${arc.dataset.fill} 100`));
        else arc?.setAttribute('stroke-dasharray', `${arc.dataset.fill} 100`);
        this._prevFill = this.data.ui.fill;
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
        const preview = await this.data.attackPreview();
        const compact = !game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.classicAttackDialog);
        const { tiles, more } = attackTiles(this.data.actionOptions ?? [], this.data.action, !!this.data.weapon?.isRanged);
        const weapon = this.data.weapon;
        const trouble = weapon?.isRanged ? troubleView(weapon) : null;
        const status = trouble?.text || (weapon ? blockMessage(weapon) : '') || '';
        this.data.ui = {
            compact,
            open: this._panel.open || !!this.data.weaponSelect,
            tab: this._panel.tab,
            icons: `systems/${SYSTEM_ID}/icons/attack`,
            tiles,
            more,
            other: (this.data.actionOptions ?? []).filter((o) => !tiles.some((t) => t.name === o.name)),
            las: this.data.isLasWeapon ? this.data.lasModes.map((mode) => ({ mode, active: mode === this.data.lasMode })) : [],
            advantage: gangingUp(this.data.outnumbering),
            fill: dialFill(preview.result.target),
            fillFrom: this._prevFill ?? 0,
            count: preview.result.lines.length,
            aim: this.data.canAim ? aimSegments(this.data.aims, this.data.modifiers?.aim ?? 0) : [],
            talents: talentViews(this.data.talentOptions ?? []),
            sights: (this.data.sightOptions ?? []).map((o) => ({ ...o, selected: o.value === this.data.visibility })),
            suppressing: isSuppressing(this.data.action),
            toggles: situationToggles(this.data).filter(({ field }) =>
                !isSuppressing(this.data.action) || !['targetStunnedManual', 'intoMelee'].includes(field)),
            tags: weaponTags(weapon?.items ?? []),
            dual: dualView({ options: this.data.twoWeaponOptions ?? [], choice: this.data.twoWeaponChoice, plan: this.data.twoWeaponPlan, lookup: (id) => this.data.sourceActor?.items?.get?.(id) }),
            facts: rangedFacts({ weapon, ammoText: this.data.ammoText, distance: this.data.distance, rangeName: this.data.rangeName, rangeBonus: preview.modifiers.range ?? 0, status }),
        };
        if (this.data.weaponSelect) this._panel.open = true;
        // Keep the original form inputs even for suppressing fire. Only project the result.
        return Object.defineProperty(Object.assign(Object.create(Object.getPrototypeOf(context)), context),
            'result', { value: preview.result, enumerable: true });
    }

    async _cancelAttack(event) {
        await this.close();
    }

    async close(options) {
        this._tagObserver?.disconnect();
        return super.close(options);
    }

    /** a second click (or Enter and click) while the attack is made does not make another one */
    _rollAttack = onceAtATime(() => this._performAttack());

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
        // a melee blow needs the enemy within reach (a Charge starts from a distance)
        const tooFar = meleeReachProblem(this.data);
        if (tooFar) return ui.notifications.warn(tooFar);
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
