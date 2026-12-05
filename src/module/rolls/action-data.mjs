import { meleeRulesMode } from '../melee-mode.mjs';
import { recordFeint } from '../combat/feint.mjs';
import { playPowerEffect, playShot } from '../vfx/vfx.mjs';
import { prettifyDescription } from '../rules/psy-text.mjs';
import { applyConfirm, applyRoll, createExchange, evaluate, rollRecord, statusOf, validRoll } from '../rules/opposed-exchange.mjs';
import { checkOfRecord, markApplied, shouldAsk, startExchange } from '../actions/opposed-exchange.mjs';
import { phenomenaTriggered, targetingNotes } from '../rules/psychic-targeting.mjs';
import { requestHealingPower } from '../actions/healing-manager.mjs';
import { requestDefence } from '../actions/combat-resolution-manager.mjs';
import { PsychicRollData, RollData, WeaponRollData } from './roll-data.mjs';
import { Hit, PsychicDamageData, scatterDirection, WeaponDamageData } from './damage-data.mjs';
import { getOpposedDegrees, roll1d100, sendActionDataToChat, uuid } from './roll-helpers.mjs';
import { spendTalentFate } from '../rules/talent-rules.mjs';
import { refundAmmo, useAmmo } from '../rules/ammo.mjs';
import { DHBasicActionManager } from '../actions/basic-action-manager.mjs';
import { SYSTEM_ID } from '../hooks-manager.mjs';
import { DarkHeresySettings } from '../dark-heresy-settings.mjs';
import { activatePsychicPower, deactivatePsychicEffect, isActivatable } from '../actions/psychic-effect-manager.mjs';
import { degreesOfFailure, degreesOfSuccess, toRuleDegrees } from '../rules/degrees.mjs';

export class ActionData {
    id = uuid();
    template = '';
    hasDamage = false;
    rollData;
    damageData;
    effects = [];
    effectOutput = [];

    reset() {
        this.effects = [];
        this.effectOutput = [];
        this.damageData.reset();
        this.rollData.reset();
    }

    async checkForPerils() {
        // Psychic Phenomena do not depend on the success of the test (rules/psychic-targeting.mjs)
        if (this.rollData.power && phenomenaTriggered({ available: this.rollData.availableRating(), pr: this.rollData.pr, rollTotal: this.rollData.roll.total })) {
            this.addEffect('Psychic Phenomena', 'The warp convulses with energy!');
        }
    }

    async checkForOpposed() {
        console.log('check for opposed');
        if(this.rollData.isOpposed && this.rollData.targetActor) {
            const rd = this.rollData;
            const record = (r) => ({ roll: r.roll, success: r.success, dos: r.dos, dof: r.dof, ruleDos: r.ruleDos, ruleDof: r.ruleDof });
            const spec = {
                kind: rd.power ? 'Psychic Power' : rd.isFeint ? 'Feint' : rd.isKnockDown ? 'Knock Down' : 'Opposed test',
                title: rd.name ?? rd.power?.name ?? 'Opposed test',
                subtitle: `${rd.sourceActor?.name ?? ''} → ${rd.targetActor.name}`,
                // the power: general DH2 opposed rules; Feint and Knock Down keep the rule they always had (the target wins ties)
                variant: rd.power ? 'dh2' : 'action',
                initiator: { uuid: rd.sourceActor?.uuid, name: rd.sourceActor?.name ?? 'Attacker', label: rd.baseChar || 'Test', target: rd.modifiedTarget, bonus: rd.baseBonus,
                    modifiers: Object.entries(rd.activeModifiers ?? {}).map(([k, v]) => `${k} ${v}`),
                    check: { total: rd.roll?.total, target: rd.modifiedTarget, success: !!rd.success, dos: rd.dos, dof: rd.dof, ruleDos: rd.ruleDos, ruleDof: rd.ruleDof, json: rd.roll?.toJSON?.() } },
                opponent: { uuid: rd.targetActor.uuid, name: rd.targetActor.name, label: rd.opposedChar || 'Test', target: rd.opposedTarget, bonus: rd.opposedBonus },
                consequence: rd.power ? { win: 'The power takes effect.', lose: 'The target resists the power.' } : rd.isFeint ? { win: 'The feint succeeds.', lose: 'The feint fails.' } : null,
            };
            let rollCheck = null;
            let verdict = null;
            // the player of the target rolls the opposed test on the card (roll button, Fate re-roll, confirmation); no active player: rolled at once
            if (await shouldAsk(rd.targetActor)) {
                const { messageId, done } = await startExchange(spec, { wait: true });
                const final = await done;
                if (final) {
                    rollCheck = checkOfRecord(validRoll(final, 'opponent'));
                    verdict = statusOf(final) === 'void' ? { winner: 'none', decidedBy: 'No result (GM).' } : evaluate(final);
                    markApplied(messageId);
                }
            }
            if (!rollCheck) {
                rollCheck = await rd.targetActor.rollCheck(rd.opposedTarget);
                let ex = createExchange({ ...spec, id: 'auto' });
                ex = applyRoll(ex, 'opponent', rollRecord({ ...rollCheck, total: rollCheck.roll.total }, { target: rd.opposedTarget }));
                verdict = evaluate(applyConfirm(ex, 'opponent'));
            }
            rd.opposedRoll = rollCheck.roll;
            rd.opposedDos = rollCheck.dos;
            rd.opposedDof = rollCheck.dof;
            rd.opposedRuleDos = rollCheck.ruleDos;
            rd.opposedRuleDof = rollCheck.ruleDof;
            rd.opposedWinner = verdict.winner;
            const attackerSuccess = rd.success;
            rd.success = verdict.winner === 'initiator';
            if (rd.power) {
                const deg = (ok, dos, dof) => (ok ? `${dos} degree${dos === 1 ? '' : 's'} of success` : `failed${dof ? ` by ${dof} degree${dof === 1 ? '' : 's'}` : ''}`);
                // plain sentence on the card; the numbers are folded into "The numbers"
                const plain = verdict.winner === 'initiator' ? 'Your will prevails: the power takes hold.' : verdict.winner === 'opponent' ? 'The target\'s will holds: the power is resisted.' : 'Both minds falter: no result. The GM may let both roll again.';
                this.addEffect('Contest of wills', plain, `Test ${rd.roll?.total} vs ${rd.modifiedTarget} – ${deg(attackerSuccess, rd.dos, rd.dof)} · ${rd.opposedChar} ${rollCheck.roll?.total} vs ${rd.opposedTarget} – ${deg(rollCheck.success, rollCheck.dos, rollCheck.dof)} → ${verdict.winner === 'initiator' ? 'the power wins' : verdict.winner === 'opponent' ? 'the target resists' : 'no result'} (${verdict.decidedBy}).`);
            }
        }

        if (this.rollData.isFeint) {
            if(!this.rollData.success) {
                this.addEffect('Feint', `The character fails to feint against the target!`);
            } else {
                if (this.rollData.targetActor) {
                    this.addEffect('Feint', `The next melee Standard Attack action against that same target during this turn cannot be Evaded!`);
                    // optional melee rules: the WON Feint is recorded for exactly this target and turn (never assumed, never without a combat)
                    if (meleeRulesMode() === 'opposed') await recordFeint(this.rollData.sourceActor, this.rollData.targetActor);
                } else {
                    this.addEffect('Feint', `Compare to targets Weapon Skill check. If the character wins, his next melee Standard Attack action against that same target during this turn cannot be Evaded.`);
                }
            }
        }

        if (this.rollData.isKnockDown) {
            if(this.rollData.targetActor) {
                const opposedDegrees = getOpposedDegrees(this.rollData.ruleDos, this.rollData.ruleDof, this.rollData.opposedRuleDos, this.rollData.opposedRuleDof);
                if(opposedDegrees >= 2) {
                    const strengthBonus = this.rollData.sourceActor?.characteristics?.strength?.bonus ?? 0;
                    this.addEffect('Knock Down', `The target is knocked Prone and must use a Stand action in his turn to regain his feet! The impact deals [[1d5-3+${strengthBonus}]] (min 0) damage and one level of fatigue to the target!`);
                } else if (opposedDegrees > 0) {
                    this.addEffect('Knock Down', `The target is knocked Prone and must use a Stand action in his turn to regain his feet!`);
                } else if (opposedDegrees > -2) {
                    this.addEffect('Knock Down', `The character fails to knock down the target!`);
                } else {
                    this.addEffect('Knock Down', `The character fails to knock down the target and in the failure knocks themselves prone instead!`);
                }
            } else {
                if(this.rollData.success) {
                    this.addEffect('Knock Down', `Compare to targets Strength check. If the attacker wins, the target is knocked Prone and must use a Stand action in his turn to regain his feet. If the attacker succeeds by two or more degrees of success, he can choose to inflict 1d5–3+SB Impact damage and one level of Fatigue on the target. If the target wins the test, he keeps his footing. If the target wins by two or more degrees of success, the attacker is knocked Prone instead.`);
                } else {
                    this.addEffect('Knock Down', `The character fails to knock down the target!`);
                }
            }
        }
    }

    async _calculateHit() {
        this.rollData.roll = await roll1d100();
        let rollTotal = this.rollData.roll.total;
        const target = this.rollData.modifiedTarget;
        this.rollData.success = rollTotal === 1 || (rollTotal <= target && rollTotal !== 100);
    }

    async calculateSuccessOrFailure() {
        await this._calculateHit();
        let actionItem = this.rollData.weapon ?? this.rollData.power;

        // Action Item
        if (actionItem) {

            // All Out Attack
            if(this.rollData.action === 'All Out Attack') {
                this.addEffect('All Out Attack', 'The character cannot attempt Evasion reactions until the beginning of his next turn.');
            }

            // Stun Action
            if(this.rollData.isStun) {
                const stunRoll = new Roll(`1d10+${this.rollData.sourceActor.getCharacteristicFuzzy('Strength').bonus}`, {});
                await stunRoll.evaluate();
                this.rollData.roll = stunRoll;

                if(this.rollData.targetActor) {
                    const defense = this.rollData.targetActor.system.armour.head.total;
                    if(stunRoll.total >= defense) {
                        this.rollData.success = true;
                        this.addEffect('Stun Attack', `Stun roll of ${stunRoll.total} vs ${defense}. Target is stunned for ${stunRoll.total - defense} rounds and gains 1 level of fatigue.`);
                    } else {
                        this.rollData.success = false;
                        this.addEffect('Stun Attack', `Stun roll of ${stunRoll.total} vs ${defense}. The attack fails to stun the target!`);
                    }
                } else {
                    this.rollData.success = true;
                    this.addEffect('Stun Attack', `Stun roll of ${stunRoll.total}. Compare to the target’s total of his Toughness bonus +1 per Armour point protecting his head. If the attacker’s roll is equal to or higher than this value, the target is Stunned for a number of rounds equal to the difference between the two values and gains one level of Fatigue.`);
                }
                return;
            }

            if(this.rollData.hasAttackSpecial('Spray')) {
                this.rollData.success = true;
                this.rollData.dos = 0;
                this.rollData.ruleDos = 1;
                this.rollData.dof = 0;
                this.rollData.ruleDof = 0;
                this.addEffect('Spray', 'Everyone in 30 degree arc must pass an agility test or be hit.')
            }

            if (actionItem.isMelee) {
                if (!this.rollData.success) {
                    // Re-Roll Attack for Blademaster
                    if (this.rollData.sourceActor.hasTalent('Blademaster')) {
                        this.effects.push('blademaster');
                        this.rollData.previousRolls.push(this.rollData.roll);
                        await this._calculateHit();
                    }
                }
            } else if (actionItem.isRanged) {
                // Suppressing Fire
                if (this.rollData.action === 'Suppressing Fire - Semi') {
                    this.addEffect('Suppressing', 'All targets within a 30 degree arc must pass a Difficult (-10) Pinning test for become Pinned.')
                } else if (this.rollData.action === 'Suppressing Fire - Full') {
                    this.addEffect('Suppressing', 'All targets within a 45 degree arc must pass a Hard (-20) Pinning test for become Pinned.')
                }

                const rollTotal = this.rollData.roll.total;
                if (rollTotal > 91 && this.rollData.hasAttackSpecial('Overheats')) {
                    this.effects.push('overheat');
                }
                if ((!this.rollData.hasAttackSpecial('Reliable') && rollTotal > 96) || rollTotal === 100) {
                    this.effects.push('jam');
                    this.rollData.success = false;
                }
            }
        }


        if (this.rollData.success) {
            this.rollData.dof = 0;
            this.rollData.dos = degreesOfSuccess(this.rollData.roll.total, this.rollData.modifiedTarget);
            this.rollData.ruleDos = toRuleDegrees(this.rollData.dos);
            this.rollData.ruleDof = 0;
            // One-on-One: extra degrees of success on a successful melee attack (a chosen option of the dialog)
            const extraDegrees = this.rollData.talentPlan?.effects.degrees ?? 0;
            if (extraDegrees > 0) {
                this.rollData.dos += extraDegrees;
                this.rollData.ruleDos += extraDegrees;
                this.addEffect('One-on-One', `+${extraDegrees} degree${extraDegrees > 1 ? 's' : ''} of success.`);
            }

            if (actionItem) {
                if (this.rollData.action === 'Semi-Auto Burst' ||
                    this.rollData.action === 'Swift Attack' ||
                    actionItem.isPsychicBarrage ||
                    this.rollData.action === 'Suppressing Fire - Semi' ||
                    this.rollData.action === 'Suppressing Fire - Full') {
                    if (actionItem.isRanged && this.rollData.hasWeaponModification('Fluid Action')) {
                        this.rollData.dos += 1;
                        this.rollData.ruleDos += 1;
                    }

                    // Possible Semi Rate
                    this.damageData.additionalHits += Math.floor((this.rollData.ruleDos - 1) / 2);

                    // Storm
                    if (this.rollData.hasAttackSpecial('Storm')) {
                        this.damageData.additionalHits *= 2;
                    }

                    // But Max at fire rate (Ammo available / ammo per shot || rate of fire - whichever is lower)
                    if (actionItem.isRanged && this.damageData.additionalHits > this.rollData.fireRate - 1) {
                        this.damageData.additionalHits = this.rollData.fireRate - 1;
                    }
                } else if (this.rollData.action === 'Full Auto Burst' || this.rollData.action === 'Lightning Attack' || actionItem.isPsychicStorm) {
                    // Possible Full Rate
                    this.damageData.additionalHits += Math.floor(this.rollData.ruleDos - 1);

                    // Storm
                    if (this.rollData.hasAttackSpecial('Storm')) {
                        this.damageData.additionalHits *= 2;
                    }

                    // But Max at weapon rate
                    if (actionItem.usesAmmo && this.damageData.additionalHits > this.rollData.fireRate - 1) {
                        this.damageData.additionalHits = this.rollData.fireRate - 1;
                    }
                }
            }

            if (this.rollData.ruleDos > 1 && this.rollData.hasAttackSpecial('Twin-Linked')) {
                this.damageData.additionalHits++;
            }

        } else {
            this.rollData.dos = 0;
            this.rollData.ruleDos = 0;
            this.rollData.dof = degreesOfFailure(this.rollData.roll.total, this.rollData.modifiedTarget);
            this.rollData.ruleDof = toRuleDegrees(this.rollData.dof);

            if(this.rollData.isThrown) {
                this.addEffect('Deviation', `The attack deviates [[ 1d5 ]]m off course to the ${scatterDirection()}!`);
            }

            if (this.rollData.roll.total === 100) {
                this.effects.push('auto-failure');
            }
        }
    }

    /**
     * Optional melee rules: a FAILED melee attack on a target still has one preliminary hit. It only counts if the attacker wins the opposed test
     * (a failed attack can hit when the defender does worse). It is not shown as a hit of the attack roll.
     */
    keepsPreliminaryHit() {
        const rd = this.rollData;
        return !rd.success && meleeRulesMode() === 'opposed' && !!rd.weapon?.isMelee && !!rd.targetActor && !rd.ignoreDamage && !rd.isOpposed;
    }

    async calculateHits() {
        if (this.keepsPreliminaryHit()) {
            this.preliminaryHit = true;
            this.damageData.hits.push(await Hit.createHit(this, 0));
            return;
        }
        if (this.rollData.success || this.rollData.isThrown) {
            let hit = await Hit.createHit(this, 0);
            this.damageData.hits.push(hit);

            for (let i = 0; i < this.damageData.additionalHits; i++) {
                hit = await Hit.createHit(this, i + 1);
                this.damageData.hits.push(hit);
            }
        }
    }

    addEffect(name, effect, detail = null) {
        this.effectOutput.push({
            name: name,
            effect: effect,
            detail: detail
        })
    }

    async createEffectData() {
        for (const effect of this.effects) {
            switch(effect){
                case 'auto-failure':
                    this.addEffect('Auto Failure', `The roll resulted in an automatic failure!`);
                    break;
                case 'blademaster':
                    this.addEffect('Blademaster', `Original roll of ${this.rollData.previousRolls[0].total} rerolled.`);
                    break;
                case 'overheat':
                    this.addEffect('Overheats', `The weapon overheats forcing it to be dropped on the ground!`);
                    break;
                case 'jam':
                    this.addEffect('Jam', `The weapon jams!`);
                    break;
            }
        }
    }

    async descriptionText() {}

    async useResources() {
        // Expend Ammo
        await useAmmo(this);

        // Fate Points of the chosen talents: Killing Strike is spent when the attack is made (hit or miss), Instrument of His Will only after a success.
        // One Fate Point per chosen use, once (the request id is the attack and the talent).
        await this.spendTalentFate();

        // Use a Fate for Eye of Vengeance
        if(this.rollData.eyeOfVengeance) {
            const spent = await this.rollData.sourceActor.spendFate({ label: 'Eye of Vengeance' });
            this.rollData.eyeFateCost = spent.ok ? spent.cost : 0;
        }
    }

    async spendTalentFate() {
        this.talentFateSpent = [];
        if (!this.rollData.sourceActor) return;
        const results = await spendTalentFate({
            plan: this.rollData.talentPlan,
            success: this.rollData.success,
            spend: (o) => this.rollData.sourceActor.spendFate(o),
            prefix: this.id,
        });
        for (const { use, result } of results) {
            if (result.ok) {
                this.talentFateSpent.push({ id: use.id, cost: result.cost });
                this.addEffect(use.label, result.cost ? 'Fate Point spent.' : 'Fate Point not spent (Faith in the Creed).');
            } else ui.notifications.warn(`${use.label}: ${result.reason}`);
        }
    }

    async refundResources() {
        // a re-roll gives the Fate Points of the talents back (they are spent again with the new attack)
        const back = (this.talentFateSpent ?? []).reduce((a, f) => a + f.cost, 0);
        if (back > 0 && this.rollData.sourceActor) await this.rollData.sourceActor.update({ 'system.fate.value': this.rollData.sourceActor.system.fate.value + back });
        this.talentFateSpent = [];
        // Refund Ammo
        await refundAmmo(this);

        // Use a Fate for Eye of Vengeance
        if(this.rollData.eyeOfVengeance) {
            await this.rollData.sourceActor.update({
                system: {
                    fate: {
                        value: this.rollData.sourceActor.system.fate.value + (this.rollData.eyeFateCost ?? 1)
                    }
                }
            });
        }
    }

    /** Hook for subclasses: called as soon as success or failure is known, before the chat message is created */
    async applyResultEffects() {}

    async performActionAndSendToChat() {
        // Store Roll Information
        DHBasicActionManager.storeActionData(this);

        // Finalize Modifiers
        await this.rollData.calculateTotalModifiers();

        // Determine Success/Hits
        await this.calculateSuccessOrFailure();

        // Effects that depend on the result (e.g. psychic powers that stay in effect)
        await this.applyResultEffects();

        if (this.rollData.action !== 'Stun') {
            await this.checkForOpposed();
            await this.checkForPerils();

            // Calculate Hits
            await this.calculateHits();

            // Create Specials
            await this.createEffectData();

            game.dh.log('Perform Action', this);

            // Description Text
            await this.descriptionText();

            // Use Resources
            await this.useResources();
        }

        // Render Attack Roll
        this.rollData.render = await this.rollData.roll.render();
        this.template = this.rollData.template;

        // Send to Chat
        await sendActionDataToChat(this);

        // Attack on a targeted token: the target answers in the chat, then the damage is applied
        if (this.rollData.action !== 'Stun') {
            // A hit with an attack card plays its shot when the target has answered (shot, wait, result).
            // Everything else (a miss, no card) shows the shot now. Animations never block the rest.
            const handled = await requestDefence(this);
            if (!handled) {
                // a power without damage: sigil / thread of will by what it works on; everything else: the shot at the target
                if (this.rollData.power && !this.rollData.hasDamage) await playPowerEffect(this.rollData).catch(() => {});
                else if (this.rollData.targetActor) await playShot(this.rollData).catch(() => {});
            }
        }
    }
}

export class WeaponActionData extends ActionData {
    constructor() {
        super();
        this.template = 'systems/dark-heresy-2nd/templates/chat/action-roll-chat.hbs';
        this.hasDamage = true;
        this.rollData = new WeaponRollData();
        this.damageData = new WeaponDamageData();
    }
}

export class PsychicActionData extends ActionData {
    psychicEffect = '';

    constructor() {
        super();
        this.template = 'systems/dark-heresy-2nd/templates/chat/action-roll-chat.hbs';
        this.hasDamage = true;
        this.rollData = new PsychicRollData();
        this.damageData = new PsychicDamageData();
    }

    async performActionAndSendToChat() {
        if(!this.rollData.hasDamage) {
            this.rollData.template = 'systems/dark-heresy-2nd/templates/chat/psychic-action-chat.hbs';
            this.template = 'systems/dark-heresy-2nd/templates/chat/psychic-action-chat.hbs';
        }
        // what was not (or could not be) checked before the roll is on the card
        for (const note of targetingNotes(this.rollData.targetingPlan)) this.addEffect('Targeting', note);
        await super.performActionAndSendToChat();
        // Biomancy Endurance / Invigourate: choose the allies and heal
        try {
            await requestHealingPower(this);
        } catch (error) {
            console.error('Dark Heresy 2e | healing power failed', error);
        }
    }

    /**
     * A successful manifestation of a sustainable power (Sustained is not "No") or of a power with effects switches it on:
     * it counts as sustained (psy rating reduced) and its effect, if it has one, is applied.
     * A failed re-roll of an action that had switched it on ends it again.
     */
    async applyResultEffects() {
        const power = this.rollData.power;
        const actor = this.rollData.sourceActor;
        if (!power || !actor || !isActivatable(power)) return;
        this.sustainedPower = false;
        this.activeEffectText = '';
        if (this.rollData.success) {
            this._psyPowerId = power.id;
            const result = await activatePsychicPower(actor, power, this.rollData.pr);
            this.sustainedPower = !!result?.active;
            this.activeEffectText = result?.text ?? '';
        } else if (this._psyPowerId) {
            await deactivatePsychicEffect(actor, this._psyPowerId);
            this._psyPowerId = null;
        }
    }

    async descriptionText() {
        if(this.rollData.power) {
            this.psychicEffect = await foundry.applications.ux.TextEditor.implementation.enrichHTML(prettifyDescription(this.rollData.power.system.description, this.rollData.pr ?? this.rollData.actor?.psy?.rating ?? 0, this.rollData.power.name), {rollData: this.rollData});
        }
    }
}

export class PsychicSkillData extends ActionData {
    constructor() {
        super();
        this.template = 'systems/dark-heresy-2nd/templates/chat/action-roll-chat.hbs';
        this.hasDamage = false;
        this.rollData = new PsychicRollData();
    }
}

export class SimpleSkillData extends ActionData {
    constructor() {
        super();
        this.template = 'systems/dark-heresy-2nd/templates/chat/simple-roll-chat.hbs';
        this.hasDamage = false;
        this.rollData = new RollData();
    }
}
