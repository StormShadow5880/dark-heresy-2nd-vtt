import { strongMindedReroll } from '../rules/reroll-offers.mjs';
import { disarmOutcome } from '../rules/action-offers.mjs';
import { effectiveSpecials } from '../rules/quality-effects.mjs';
import { meleeCap } from '../rules/multi-hit.mjs';
import { bonuses, effectsOfWeapon } from '../rules/weapon-mod-model.mjs';
import { additionalBurstHits } from '../rules/burst-hits.mjs';
import { meleeRulesMode } from '../melee-mode.mjs';
import { recordFeint } from '../combat/feint.mjs';
import { playPowerEffect, playShot } from '../vfx/vfx.mjs';
import { prettifyDescription } from '../rules/psy-text.mjs';
import { applyConfirm, applyRoll, createExchange, evaluate, rollRecord, statusOf, validRoll } from '../rules/opposed-exchange.mjs';
import { checkOfRecord, markApplied, shouldAsk, startExchange } from '../actions/opposed-exchange.mjs';
import { UNCONFIRMED_NOTE, isUnconfirmed } from '../rules/source-status.mjs';
import { taintedPhenomena } from '../rules/tainted-psyker.mjs';
import { PHENOMENA_BONUS, phenomenaModifier } from '../rules/warp-conduit.mjs';
import { phenomenaTriggered, targetingNotes } from '../rules/psychic-targeting.mjs';
import { requestHealingPower } from '../actions/healing-manager.mjs';
import { attackTrigger, overheatText, sprayDice, sprayTrigger } from '../rules/weapon-trouble.mjs';
import { markWeapon, releaseFor } from '../combat/weapon-state.mjs';
import { isOneHanded } from '../rules/combat-talents.mjs';
import { describeWeapon } from '../rules/hands.mjs';
import { tr } from '../i18n.mjs';
import { stunDefence, stunOutcome } from '../rules/stun.mjs';
import { autoCombatEnabled, requestDefence } from '../actions/combat-resolution-manager.mjs';
import { PsychicRollData, RollData, WeaponRollData } from './roll-data.mjs';
import { Hit, PsychicDamageData, scatterDirection, WeaponDamageData } from './damage-data.mjs';
import { getOpposedDegrees, roll1d100, sendActionDataToChat, uuid } from './roll-helpers.mjs';
import { spendTalentFate } from '../rules/talent-rules.mjs';
import { refundAmmo, useAmmo } from '../rules/ammo.mjs';
import { DHBasicActionManager } from '../actions/basic-action-manager.mjs';
import { SYSTEM_ID } from '../hooks-manager.mjs';
import { DarkHeresySettings } from '../dark-heresy-settings.mjs';
import { activatePsychicPower, deactivatePsychicEffect, isActivatable } from '../actions/psychic-effect-manager.mjs';
import { unnaturalDegrees } from '../rules/tactical/degrees.mjs';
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
        this.troubleSource = null;
        this.damageData.reset();
        this.rollData.reset();
    }

    async checkForPerils() {
        if (this.rollData.power && isUnconfirmed(this.rollData.power)) this.addEffect('Unconfirmed source', UNCONFIRMED_NOTE);
        const rd0 = this.rollData;
        if (rd0.power && rd0.conduitRoll) this.addEffect('Warp Conduit', `Psy Rating +1d5 (${rd0.conduitRoll}): the rating used is ${rd0.pr}. The d5 adds no difficulty to the test. The Psychic Phenomena roll gets +${PHENOMENA_BONUS}.`);
        // Tainted Psyker: the Corruption is booked after the roll (Harden Soul asks, the log shows the cause)
        if (rd0.power && rd0.taintedPoints > 0) {
            this.addEffect('Tainted Psyker', `${rd0.taintedPoints} Corruption point${rd0.taintedPoints === 1 ? '' : 's'}: +${rd0.taintedPoints * 10} on the test, +${rd0.taintedPoints * 5} on the Psychic Phenomena roll.`);
            await (await import('../combat/taint.mjs')).sheetChange(rd0.sourceActor, 'corruption', rd0.taintedPoints, 'Tainted Psyker');
        }
        // Psychic Phenomena do not depend on the success of the test (rules/psychic-targeting.mjs)
        if (this.rollData.power && phenomenaTriggered({ available: this.rollData.availableRating(), pr: this.rollData.pr, rollTotal: this.rollData.roll.total })) {
            this.addEffect('Psychic Phenomena', 'The Warp convulses!', null, 'phenomena', phenomenaModifier(!!this.rollData.conduitRoll) + taintedPhenomena(this.rollData.taintedPoints), this.rollData.sourceActor?.uuid ?? null, this.rollData.power?.system?.discipline ?? null);
        }
    }

    async checkForOpposed() {
        console.log('check for opposed');
        if(this.rollData.isOpposed && this.rollData.targetActor) {
            const rd = this.rollData;
            const record = (r) => ({ roll: r.roll, success: r.success, dos: r.dos, dof: r.dof, ruleDos: r.ruleDos, ruleDof: r.ruleDof });
            const spec = {
                kind: rd.power ? 'Psychic Power' : rd.isFeint ? 'Feint' : rd.isKnockDown ? 'Knock Down' : rd.isDisarm ? 'Disarm' : 'Opposed test',
                title: rd.name ?? rd.power?.name ?? 'Opposed test',
                subtitle: `${rd.sourceActor?.name ?? ''} → ${rd.targetActor.name}`,
                // the power: general DH2 opposed rules; Feint and Knock Down keep the rule they always had (the target wins ties)
                variant: rd.power ? 'dh2' : 'action',
                initiator: { uuid: rd.sourceActor?.uuid, name: rd.sourceActor?.name ?? 'Attacker', label: rd.baseChar || 'Test', target: rd.modifiedTarget, bonus: rd.baseBonus,
                    modifiers: Object.entries(rd.activeModifiers ?? {}).map(([k, v]) => `${k} ${v}`),
                    check: { total: rd.roll?.total, target: rd.modifiedTarget, success: !!rd.success, dos: rd.dos, dof: rd.dof, ruleDos: rd.ruleDos, ruleDof: rd.ruleDof, json: rd.roll?.toJSON?.() } },
                opponent: { unnaturalKey: rd.opposedKey ?? null, uuid: rd.targetActor.uuid, name: rd.targetActor.name, label: rd.opposedChar || 'Test', target: rd.opposedTarget, bonus: rd.opposedBonus,
                    // Strong Minded: the defender of a psychic power may roll a failed resistance test again once
                    talentReroll: rd.power ? strongMindedReroll(rd.targetActor.items) : null },
                consequence: rd.power ? { win: 'The power takes effect.', lose: 'The target resists the power.' } : rd.isFeint ? { win: 'The feint succeeds.', lose: 'The feint fails.' } : rd.isDisarm ? { win: 'The foe drops the weapon.', lose: 'The foe keeps the weapon.' } : null,
            };
            // Penitent Psyker: Fatigue of a Penitent Psyker for +10 per level on the resisting side of a psychic power
            const support = rd.power ? await (await import('../combat/penitent.mjs')).offerPenitent(rd.targetActor) : null;
            if (support) {
                rd.opposedTarget = Number(rd.opposedTarget) + support.bonus;
                spec.opponent.target = rd.opposedTarget;
                spec.opponent.modifiers = [...(spec.opponent.modifiers ?? []), `Penitent Psyker +${support.bonus}`];
            }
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
                rollCheck = await rd.targetActor.rollCheck(rd.opposedTarget, { unnaturalKey: rd.opposedKey ?? null });
                let ex = createExchange({ ...spec, id: 'auto' });
                ex = applyRoll(ex, 'opponent', rollRecord({ ...rollCheck, total: rollCheck.roll.total }, { target: rd.opposedTarget }));
                verdict = evaluate(applyConfirm(ex, 'opponent'));
            }
            if (support) await (await import('../combat/penitent.mjs')).penitentAfter(support, rollCheck.roll?.total);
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
                this.addEffect('Feint', `The feint fails: the foe is not fooled.`);
            } else {
                if (this.rollData.targetActor) {
                    this.addEffect('Feint', `The foe is fooled: your next melee blow against them this turn cannot be evaded.`);
                    // optional melee rules: the WON Feint is recorded for exactly this target and turn (never assumed, never without a combat)
                    if (meleeRulesMode() === 'opposed') await recordFeint(this.rollData.sourceActor, this.rollData.targetActor);
                } else {
                    this.addEffect('Feint', `Fooled, if the foe\'s Weapon Skill loses to yours: then your next melee blow this turn cannot be evaded.`);
                }
            }
        }

        if (this.rollData.isDisarm) {
            if (this.rollData.targetActor) {
                const d = disarmOutcome({ won: !!this.rollData.success, ownDegrees: this.rollData.ruleDos });
                // the weapon really falls: the GM client moves it into a container on the map (combat/disarm-drop.mjs); the card then offers the take-over
                if (d.drops) {
                    import('../combat/disarm-drop.mjs').then((m) => m.requestDisarmDrop({ attacker: this.rollData.sourceActor, target: this.rollData.targetActor, targetTokenUuid: this.rollData.targetTokenUuid ?? null, degrees: this.rollData.ruleDos }));
                    this.addEffect('Disarm', 'The foe drops the weapon: it is moved to the ground (a marker next to the foe). A second card tells where it lies.');
                } else this.addEffect('Disarm', d.text);
            } else {
                this.addEffect('Disarm', 'Weapon Skill against Weapon Skill: if you win, the foe drops the weapon (3 or more degrees: you may take it).');
            }
        }

        if (this.rollData.isKnockDown) {
            if(this.rollData.targetActor) {
                const opposedDegrees = getOpposedDegrees(this.rollData.ruleDos, this.rollData.ruleDof, this.rollData.opposedRuleDos, this.rollData.opposedRuleDof);
                if(opposedDegrees >= 2) {
                    const strengthBonus = this.rollData.sourceActor?.characteristics?.strength?.bonus ?? 0;
                    this.addEffect('Knock Down', `The foe crashes to the ground, winded and hurt. Getting up costs a Stand action.`, `Impact [[1d5-3+${strengthBonus}]] damage (at least 0) and one level of fatigue.`);
                } else if (opposedDegrees > 0) {
                    this.addEffect('Knock Down', `The foe is thrown to the ground. Getting up costs a Stand action.`);
                } else if (opposedDegrees > -2) {
                    this.addEffect('Knock Down', `The foe holds their ground.`);
                } else {
                    this.addEffect('Knock Down', `The charge backfires: you are the one on the ground.`);
                }
            } else {
                if(this.rollData.success) {
                    this.addEffect('Knock Down', `Strength against Strength: if you win, the foe goes down.`, `Win by two or more degrees: optionally 1d5–3+SB Impact damage and one level of Fatigue. If the foe wins they keep their feet; by two or more degrees you fall instead.`);
                } else {
                    this.addEffect('Knock Down', `The foe holds their ground.`);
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
                this.addEffect('All Out Attack', 'No evading until your next turn: all in, no turning back.');
            }

            // Stun Action: first the attack roll with its penalty. A blow that lands may be turned away by a Parry or Dodge (the attack card);
            // only a blow that is not turned away is followed by the stun roll (resolution manager). Without a card the stun roll follows at once.
            if(this.rollData.isStun) {
                if (!this.rollData.success) {
                    this.addEffect('Stun Attack', 'The blow goes wide: no stun.');
                    return;
                }
                if (this.rollData.targetActor && autoCombatEnabled()) {
                    this.addEffect('Stun Attack', 'The blow lands on the helmet, unless the foe turns it away with a Parry or Dodge. Then the stun roll follows.');
                    return;
                }
                const stunRoll = new Roll(`1d10+${this.rollData.sourceActor.getCharacteristicFuzzy('Strength').bonus}`, {});
                await stunRoll.evaluate();
                if (this.rollData.targetActor) {
                    const result = stunOutcome({ total: stunRoll.total, ...stunDefence(this.rollData.targetActor.system.armour?.head) });
                    this.addEffect('Stun Attack', result.text, result.calc);
                } else {
                    this.addEffect('Stun Attack', `Stun roll ${stunRoll.total}: a hard knock to the head.`, `Compare with the foe's head armour. Equal or higher: stunned for the difference in rounds.`);
                }
                return;
            }

            if(this.rollData.hasAttackSpecial('Spray')) {
                this.rollData.success = true;
                this.rollData.dos = 0;
                this.rollData.ruleDos = 1;
                this.rollData.dof = 0;
                this.rollData.ruleDof = 0;
                this.addEffect('Spray', 'A storm of fire sweeps the cone: anyone in it must dodge or be hit.', 'Everyone in the 30 degree arc must pass an Agility test or be hit.')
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
                    this.addEffect('Suppressing', 'Heads down! Everyone in the cone must keep their nerve or be pinned.', 'Difficult (-10) Pinning test, 30 degree arc.')
                } else if (this.rollData.action === 'Suppressing Fire - Full') {
                    this.addEffect('Suppressing', 'A wall of lead: everyone in the cone must keep their nerve or be pinned.', 'Hard (-20) Pinning test, 45 degree arc.')
                }

                // jams and overheating: thresholds by fire mode and weapon qualities (rules/weapon-trouble.mjs); Spray is decided with its damage dice
                const rollTotal = this.rollData.roll.total;
                // craftsmanship: Poor gets Unreliable, Good Reliable, Best also never jams or overheats (rules/quality-effects.mjs)
                const quality = effectiveSpecials((this.rollData.attackSpecials ?? []).map((a) => a.name), actionItem);
                const trigger = quality.noTrouble ? { kind: null, conflict: false, threshold: null } : attackTrigger({ roll: rollTotal, action: this.rollData.action, specials: quality.names, hasAttackRoll: !this.rollData.hasAttackSpecial('Spray') });
                if (trigger.conflict) this.addEffect(tr('DH2.WeaponTrouble.Effect.ConflictTitle'), tr('DH2.WeaponTrouble.Effect.ConflictText'));
                await this.troubleHappens(trigger.kind, actionItem);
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

            // Unnatural characteristic (X): a SUCCESSFUL test with that characteristic gets ceil(X/2) extra degrees (rules/tactical/degrees.mjs); never on a failure
            const unnaturalKey = this.rollData.unnaturalKey ?? ({ WS: 'weaponSkill', BS: 'ballisticSkill', S: 'strength' })[this.rollData.baseChar] ?? null;
            const unnaturalX = unnaturalKey ? Number(this.rollData.sourceActor?.characteristics?.[unnaturalKey]?.unnatural ?? this.rollData.actor?.characteristics?.[unnaturalKey]?.unnatural) || 0 : 0;
            this.rollData.unnaturalBonus = unnaturalDegrees(unnaturalX);
            if (this.rollData.unnaturalBonus > 0) {
                this.rollData.dos += this.rollData.unnaturalBonus;
                this.rollData.ruleDos += this.rollData.unnaturalBonus;
                this.addEffect('Unnatural characteristic', `Unnatural (${unnaturalX}): +${this.rollData.unnaturalBonus} degree${this.rollData.unnaturalBonus > 1 ? 's' : ''} of success on a successful test.`);
            }

            if (actionItem) {
                if (this.rollData.action === 'Semi-Auto Burst' ||
                    this.rollData.action === 'Swift Attack' ||
                    actionItem.isPsychicBarrage ||
                    this.rollData.action === 'Suppressing Fire - Semi' ||
                    this.rollData.action === 'Suppressing Fire - Full') {
                    // modifications (Fluid Action): extra degrees of success of the burst; data: src/data/weapon-mod-effects.yml
                    const extraDos = Object.values(bonuses(effectsOfWeapon(actionItem), 'dos', { action: this.rollData.action, ranged: !!actionItem.isRanged })).reduce((n, v) => n + v, 0);
                    // the extra degree counts for the NUMBER OF HITS only: the degrees of the test itself stay as rolled (rules/burst-hits.mjs)
                    if (extraDos) this.addEffect('Fluid Action', `+${extraDos} degree of success, counted for the number of hits only.`);

                    // Possible Semi Rate
                    this.damageData.additionalHits += additionalBurstHits(this.rollData.ruleDos, extraDos);

                    // Storm
                    if (this.rollData.hasAttackSpecial('Storm')) {
                        this.damageData.additionalHits *= 2;
                    }

                    // But Max at fire rate (Ammo available / ammo per shot || rate of fire - whichever is lower)
                    if (actionItem.isRanged && this.damageData.additionalHits > this.rollData.fireRate - 1) {
                        this.damageData.additionalHits = this.rollData.fireRate - 1;
                    }
                    this.capMeleeHits(actionItem);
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
                    this.capMeleeHits(actionItem);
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
                this.addEffect('Deviation', `The shot strays [[ 1d5 ]]m off course, ${scatterDirection()}.${this.rollData.sourceActor?.hasTalent?.('Grenadier') ? ` Grenadier: reduce it by up to ${Math.floor((Number(this.rollData.sourceActor.characteristics?.ballisticSkill?.bonus) || 0) / 2)} m (half the Ballistic Skill Bonus).` : ''}`);
            }

            if (this.rollData.roll.total === 100) {
                this.effects.push('auto-failure');
            }
        }
    }

    /** Melee Swift / Lightning Attack: the hits cannot exceed the Weapon Skill Bonus of the attacker (rules/multi-hit.mjs) */
    capMeleeHits(actionItem) {
        if (actionItem?.isRanged) return;
        const wsBonus = this.rollData.sourceActor?.characteristics?.weaponSkill?.bonus;
        const cap = meleeCap(this.rollData.action, this.damageData.additionalHits, wsBonus);
        if (!cap.capped) return;
        this.damageData.additionalHits = cap.additional;
        this.addEffect(tr('DH2.MultiHit.CapTitle'), tr('DH2.MultiHit.CapText', { max: cap.max }));
    }

    /**
     * Optional melee rules: a FAILED melee attack on a target still has one preliminary hit. It only counts if the attacker wins the opposed test
     * (a failed attack can hit when the defender does worse). It is not shown as a hit of the attack roll.
     */
    keepsPreliminaryHit() {
        const rd = this.rollData;
        return !rd.success && meleeRulesMode() === 'opposed' && !!rd.weapon?.isMelee && !!rd.targetActor && !rd.ignoreDamage && !rd.isOpposed;
    }

    /** The weapon jams or overheats (own weapon state, once per event); a jam is an automatic miss, an overheat is not */
    async troubleHappens(kind, weapon) {
        if (!kind || !weapon) return;
        if (kind === 'overheat') {
            this.effects.push('overheat');
            const twoHanded = !isOneHanded(describeWeapon(weapon));
            this.overheatInfo = { damage: weapon.system?.damage, twoHanded };
        } else {
            this.effects.push('jam');
            this.rollData.success = false;
        }
        // only the attack that really set the state may take it back later (the id changes with a re-roll, so it is kept here)
        if (await markWeapon(weapon, kind, this.id)) this.troubleSource = this.id;
    }

    /** Spray has no attack roll: a natural 9 on a damage die of any hit jams the weapon (Reliable + Spray never) */
    async checkSprayTrouble() {
        const weapon = this.rollData.weapon;
        if (!weapon?.isRanged || !this.rollData.hasAttackSpecial('Spray')) return;
        const dice = sprayDice(this.damageData?.hits);
        const quality = effectiveSpecials((this.rollData.attackSpecials ?? []).map((a) => a.name), weapon);
        if (quality.noTrouble) return; // Best: no jam, no overheating
        const trigger = sprayTrigger({ dice, specials: quality.names });
        if (trigger.conflict) this.addEffect(tr('DH2.WeaponTrouble.Effect.ConflictTitle'), tr('DH2.WeaponTrouble.Effect.ConflictText'));
        await this.troubleHappens(trigger.kind, weapon);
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

    addEffect(name, effect, detail = null, action = null, modifier = 0, actorUuid = null, discipline = null) {
        this.effectOutput.push({
            discipline: discipline,
            name: name,
            effect: effect,
            detail: detail,
            action: action,
            modifier: modifier,
            actorUuid: actorUuid
        })
    }

    async createEffectData() {
        for (const effect of this.effects) {
            switch(effect){
                case 'auto-failure':
                    this.addEffect('Auto Failure', `Fate turns its face away: automatic failure.`);
                    break;
                case 'blademaster':
                    this.addEffect('Blademaster', `A second chance: the first roll (${this.rollData.previousRolls[0].total}) is thrown away.`);
                    break;
                case 'overheat':
                    this.addEffect(tr('DH2.WeaponTrouble.Effect.Overheats'), overheatText(this.overheatInfo ?? {}));
                    break;
                case 'jam':
                    this.addEffect(tr('DH2.WeaponTrouble.Effect.Jam'), tr('DH2.WeaponTrouble.Effect.JamText'), tr('DH2.WeaponTrouble.Effect.JamHow'));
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

    /** The Fate Point of Killing Strike is spent: the round is noted on the combatant, the next melee attacks of this round need no further box */
    async markKillingStrike(round = null) {
        const combat = game.combat;
        const combatant = combat?.combatants.find((c) => c.actorId === this.rollData.sourceActor?.id && c.id === combat.combatant?.id);
        if (!combatant) return;
        if (round === null) await combatant.setFlag(SYSTEM_ID, 'killingStrike', combat.round);
        else await combatant.unsetFlag(SYSTEM_ID, 'killingStrike');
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
                if (use.id === 'killing-strike') await this.markKillingStrike();
                this.addEffect(use.label, result.cost ? 'Fate Point spent.' : 'Fate Point not spent (Faith in the Creed).');
            } else ui.notifications.warn(`${use.label}: ${result.reason}`);
        }
    }

    async refundResources() {
        // a jam or an overheat that this very attack caused is taken back with it (a re-roll starts a new attack)
        if (this.troubleSource && this.rollData.weapon) await releaseFor(this.rollData.weapon, this.troubleSource);
        this.troubleSource = null;
        // a re-roll gives the Fate Points of the talents back (they are spent again with the new attack)
        const back = (this.talentFateSpent ?? []).reduce((a, f) => a + f.cost, 0);
        if (back > 0 && this.rollData.sourceActor) await this.rollData.sourceActor.update({ 'system.fate.value': this.rollData.sourceActor.system.fate.value + back });
        if ((this.talentFateSpent ?? []).some((f) => f.id === 'killing-strike')) await this.markKillingStrike(-1);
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
            await this.checkSprayTrouble();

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

        // Haywire (X): a hit places the field (the same resolver as Binaric Screech)
        (await import('../tactical/haywire-weapon.mjs')).haywireOfAttack(this.rollData).catch((e) => console.warn('Dark Heresy 2e | haywire', e));

        // Attack on a targeted token: the target answers in the chat, then the damage is applied
        if (this.rollData.action !== 'Stun' || this.rollData.success) {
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
