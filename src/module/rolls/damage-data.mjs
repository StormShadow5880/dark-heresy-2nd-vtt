import { brutalChargeBonus, hasWarpWeapons } from '../rules/trait-damage.mjs';
import { forceBonus, isForceWeapon } from '../rules/force-weapon.mjs';
import { daemonicNegated, hasTrait, isUndying } from '../rules/tactical/daemonic.mjs';
import { tacticalModifier } from '../tactical/tactical-modifiers.mjs';
import { damageBonus as qualityDamage } from '../rules/quality-effects.mjs';
import { showDice } from './dice-animation.mjs';
import { additionalHitLocations, getHitLocationForRoll } from '../rules/hit-locations.mjs';
import { damageFormulaFor, penetrationFormulaFor, calculateAmmoDamageBonuses, calculateAmmoPenetrationBonuses, calculateAmmoSpecials } from '../rules/ammo.mjs';
import { getCriticalDamage } from '../rules/critical-damage.mjs';
import { toFormula } from '../rules/formula.mjs';
import {
    calculateWeaponModifiersDamageBonuses,
    calculateWeaponModifiersPenetrationBonuses,
} from '../rules/weapon-modifiers.mjs';

export class DamageData {
    template = '';
    sourceActor;
    targetActor;

    additionalHits = 0;
    hits = [];

    reset() {
        this.hits = [];
        this.additionalHits = 0;
    }
}

export class Hit {
    location = 'Body';

    totalFatigue = 0;
    /** Fatigue that depends on the damage after the reductions (Unarmed Attack: 1 when it is at least the Toughness Bonus of the target) */
    conditionalFatigue = 0;
    /** Damage that ignores armour and Toughness Bonus (Instrument of His Will) */
    directDamage = 0;

    damage = 0;
    damageRoll;
    damageType = 'Impact';
    modifiers = {};
    totalDamage = 0;

    dos = 0;

    penetration = 0;
    hasPenetrationRoll = false;
    penetrationRoll;
    penetrationModifiers = {};
    totalPenetration = 0;

    specials = [];
    /** the weapon that made this hit (Shocking and other follow-ups keep it as their source) */
    weaponName = '';
    effects = [];
    righteousFury = [];
    scatter = {};

    /**
     * @param attackData
     * @param hitNumber
     * @returns {Promise<Hit>}
     */
    static async createHit(attackData, hitNumber) {
        const hit = new Hit();
        await hit._calculateDamage(attackData);
        hit._applyTalentDamage(attackData, hitNumber);
        hit._totalDamage();
        await hit._calculatePenetration(attackData);
        hit._applyTalentPenetration(attackData);
        hit._applyTacticalPenetration(attackData);
        hit._markDaemonic(attackData);
        hit._totalPenetration();
        await hit._calculateSpecials(attackData);

        if (attackData.rollData.isCalledShot) {
            hit.location = attackData.rollData.calledShotLocation;
        } else {
            const initialHit = getHitLocationForRoll(attackData.rollData.roll.total);
            hit.location = additionalHitLocations()[initialHit][hitNumber <= 5 ? hitNumber : 5];
        }

        // Determine Righteous Fury Effects
        for(const righteousFury of hit.righteousFury) {
            righteousFury.effect = getCriticalDamage(hit.damageType, hit.location, righteousFury.roll.total);
        }

        return hit;
    }

    /** Talents of the chosen boxes (Weapon-Tech, Instrument of His Will); only a weapon attack has a plan */
    _applyTalentDamage(attackData, hitNumber) {
        const plan = attackData.rollData.talentPlan;
        if (!plan) return;
        for (const [label, value] of Object.entries(plan.effects.damage)) this.modifiers[label.toLowerCase()] = value;
        // direct damage ignores armour and Toughness Bonus; only the first hit of the attack
        if (hitNumber === 0) {
            const direct = Object.values(plan.effects.direct).reduce((a, b) => a + b, 0);
            if (direct > 0) {
                this.directDamage = direct;
                this.addEffect('Direct damage', `${direct} damage ignores armour and Toughness Bonus (Instrument of His Will).`);
            }
        }
    }

    _applyTalentPenetration(attackData) {
        const plan = attackData.rollData.talentPlan;
        if (!plan) return;
        for (const [label, value] of Object.entries(plan.effects.penetration)) this.penetrationModifiers[label.toLowerCase()] = value;
    }

    /** Analyse Armour: a flat penetration bonus per hit of a recipient against the marked enemy; it enters the penetration of the hit, never the damage, one contribution per hit */
    /** Daemonic (X) of the target does not count against Force weapons, psychic powers, holy attacks and Daemonic attackers (rules/tactical/daemonic.mjs) */
    _markDaemonic(attackData) {
        const rd = attackData.rollData;
        const item = rd.weapon ?? rd.power;
        this.warpWeapon = hasWarpWeapons([...(rd.sourceActor?.items ?? [])].filter((i) => i.type === 'trait').map((i) => ({ name: i.name })));
        const traits = [...(rd.sourceActor?.items ?? [])].filter((i) => i.type === 'trait').map((i) => ({ name: i.name, level: i.system?.level }));
        const n = daemonicNegated({
            forceWeapon: String(rd.weapon?.system?.type ?? '').toLowerCase() === 'force',
            psychic: !!rd.power,
            sanctified: !!rd.hasAttackSpecial?.('Sanctified') || Object.values(rd.weapon?.system?.special ?? {}).some((q) => /^sanctified/i.test(q?.name ?? q?.label ?? '')),
            attackerDaemonic: hasTrait(traits, 'Daemonic'),
        });
        this.negatesNightmare = !!(rd.weapon && String(rd.weapon.system?.type ?? '').toLowerCase() === 'force') || !!rd.power || !!rd.hasAttackSpecial?.('Sanctified') || Object.values(rd.weapon?.system?.special ?? {}).some((q) => /^sanctified/i.test(q?.name ?? q?.label ?? ''));
        this.negatesDaemonic = n.negated;
        this.negatesDaemonicReason = n.reason;
        if (!item) this.negatesDaemonic = false;
    }

    _applyTacticalPenetration(attackData) {
        const rd = attackData.rollData;
        if (!rd?.weapon || !rd.sourceActor) return;
        const m = tacticalModifier('penetration', { actor: rd.sourceActor, tokenUuid: rd.sourceTokenUuid ?? null }, { actor: rd.targetActor, tokenUuid: rd.targetTokenUuid ?? null });
        if (!m.applied || m.value <= 0) return;
        this.penetrationModifiers['tactical: analyse armour'] = m.value;
        this.addEffect('Analyse Armour', `+${m.value} penetration against this enemy (Analysis, level ${m.applied.tier}).`);
    }

    _totalDamage() {
        this.totalDamage = this.damage + Object.values(this.modifiers).reduce((a, b) => a + b, 0);
    }

    _totalPenetration() {
        this.totalPenetration = this.penetration + Object.values(this.penetrationModifiers).reduce((a, b) => a + b, 0);
    }

    /**
     * @param attackData {AttackData}
     * @returns {Promise<void>}
     */
    async _calculateDamage(attackData) {
        let actionItem = attackData.rollData.weapon ?? attackData.rollData.power;
        if (!actionItem) return;
        const sourceActor = attackData.rollData.sourceActor;

        let righteousFuryThreshold = 10;
        if (attackData.rollData.hasAttackSpecial('Vengeful')) {
            righteousFuryThreshold = attackData.rollData.getAttackSpecial('Vengeful').level ?? 10;
            game.dh.log('_calculateDamage has vengeful: ', righteousFuryThreshold);
        }

        const rollFormula = toFormula(actionItem.isRanged ? damageFormulaFor(attackData.rollData, actionItem.system.damage) : `${actionItem.system.damage}${qualityDamage(actionItem) ? `+${qualityDamage(actionItem)}` : ''}`); // Best melee: +1 damage (derived)
        this.damageRoll = new Roll(rollFormula, attackData.rollData);

        if (attackData.rollData.hasAttackSpecial('Tearing')) {
            game.dh.log('Modifying dice due to tearing');
            this.damageRoll.terms.filter(term => term instanceof foundry.dice.terms.Die).forEach(die => {
                if (die.modifiers.includes('kh')) return;
                die.modifiers.push('kh' + die.number);
                die.number += 1;
            });
        }

        await this.damageRoll.evaluate();
        showDice(this.damageRoll);
        game.dh.log('Damage Roll', this.damageRoll);

        this.damage = this.damageRoll.total;

        for (const term of this.damageRoll.terms) {
            if (!term.results) continue;
            for (const result of term.results) {
                game.dh.log('_calculateDamage result:', result);
                if (result.discarded || !result.active) continue;
                if (result.result >= righteousFuryThreshold) {
                    // Righteous fury hit
                    const righteousFuryRoll = new Roll('1d5', {});
                    await righteousFuryRoll.evaluate();
                    showDice(righteousFuryRoll);
                    this.righteousFury.push({roll: righteousFuryRoll, effect: ''});

                    // DeathDealer
                    if (actionItem.isMelee) {
                        if (sourceActor.hasTalentFuzzyWords('Deathdealer', 'Melee')) {
                            this.modifiers['deathdealer'] = sourceActor.getCharacteristicFuzzy('Perception').bonus;
                        }
                    } else if (actionItem.isRanged) {
                        if (sourceActor.hasTalentFuzzyWords('Deathdealer', 'Ranged')) {
                            this.modifiers['deathdealer'] = sourceActor.getCharacteristicFuzzy('Perception').bonus;
                        }
                    }
                }

                if (attackData.rollData.hasAttackSpecial('Primitive')) {
                    const primitive = attackData.rollData.getAttackSpecial('Primitive');
                    if (result.result > primitive.level) {
                        this.modifiers['primitive'] = primitive.level - result.result;
                    }
                }

                if (attackData.rollData.hasAttackSpecial('Proven')) {
                    const proven = attackData.rollData.getAttackSpecial('Proven');
                    if (result.result < proven.level) {
                        this.modifiers['proven'] = proven.level - result.result;
                    }
                }
            }
        }

        // Force quality: the wielder's BASE psy rating adds damage (rules/force-weapon.mjs); penetration and the Energy type follow below
        if (actionItem.isWeapon) {
            const force = forceBonus({ isForce: isForceWeapon({ hasQuality: attackData.rollData.hasAttackSpecial('Force'), type: actionItem.system?.type }), psyRating: sourceActor?.psy?.rating });
            if (force) this.modifiers['force'] = force.damage;
        }
        // Luminen Shock / Blast: Willpower Bonus (twice for the Blast) instead of the Strength Bonus (rules/luminen.mjs)
        if (actionItem.isLuminen) this.modifiers['luminen'] = Number(actionItem.getFlag('dark-heresy-2nd', 'luminen')?.bonus) || 0;
        if (actionItem.isMelee && !actionItem.isLuminen) {
            this.modifiers['strength bonus'] = sourceActor.getCharacteristicFuzzy('Strength').bonus;

            // Brutal Charge (X): +X damage per hit of a Charge
            {
                const traits = [...(sourceActor.items ?? [])].filter((i) => i.type === 'trait').map((i) => ({ name: i.name, level: i.system?.level }));
                const brutal = brutalChargeBonus({ action: attackData.rollData.action, melee: true, traits });
                if (brutal) this.modifiers['brutal charge'] = brutal;
            }

            // Crushing Blow
            if (sourceActor.hasTalent('Crushing Blow')) {
                const wsBonus = sourceActor.getCharacteristicFuzzy('WeaponSkill').bonus;
                this.modifiers['crushing blow'] = Math.ceil(wsBonus / 2);
            }

            // Deathdealer
            if (sourceActor.hasTalentFuzzyWords(['Deathdealer', 'Melee'])) {
                const perBonus = sourceActor.getCharacteristicFuzzy('Perception').bonus;
                this.modifiers['deathdealer melee'] = Math.ceil(perBonus / 2);
            }

        } else if (actionItem.isRanged) {
            // Scatter
            if (attackData.rollData.hasAttackSpecial('Scatter')) {
                if (attackData.rollData.rangeName === 'Point Blank') {
                    this.modifiers['scatter'] = 3;
                } else if (attackData.rollData.rangeName !== 'Short Range') {
                    this.modifiers['scatter'] = -3;
                }
            }

            // Add Accurate
            if (attackData.rollData.action === 'Standard Attack' || attackData.rollData.action === 'Called Shot') {
                if (attackData.rollData.hasAttackSpecial('Accurate')) {
                    if (attackData.rollData.ruleDos >= 3) {
                        const accurateRoll = new Roll('1d10', {});
                        await accurateRoll.evaluate();
                        showDice(accurateRoll);
                        this.modifiers['accurate'] = accurateRoll.total;
                    }
                    if (attackData.rollData.ruleDos >= 5) {
                        const accurateRoll = new Roll('1d10', {});
                        await accurateRoll.evaluate();
                        showDice(accurateRoll);
                        this.modifiers['accurate x 2'] = accurateRoll.total;
                    }
                }
            }

            // Eye of Vengeance
            if (attackData.rollData.eyeOfVengeance) {
                this.modifiers['eye of vengeance'] = attackData.rollData.ruleDos;
            }

            // Las Modes
            if (attackData.rollData.hasAttackSpecial('Overcharge')) {
                this.modifiers['overcharge'] = 1;
            } else if (attackData.rollData.hasAttackSpecial('Overload')) {
                this.modifiers['overload'] = 2;
            }

            // Maximal
            if (attackData.rollData.hasAttackSpecial('Maximal')) {
                const maximalRoll = new Roll('1d10', {});
                await maximalRoll.evaluate();
                showDice(maximalRoll);
                this.modifiers['maximal'] = maximalRoll.total;
            }

            // Mighty Shot
            if (sourceActor.hasTalent('Mighty Shot')) {
                const bsBonus = sourceActor.getCharacteristicFuzzy('ballisticSkill').bonus;
                this.modifiers['mighty shot'] = Math.ceil(bsBonus / 2);
            }

            // Deathdealer
            if (sourceActor.hasTalentFuzzyWords(['Deathdealer', 'Ranged'])) {
                const perBonus = sourceActor.getCharacteristicFuzzy('Perception').bonus;
                this.modifiers['deathdealer ranged'] = Math.ceil(perBonus / 2);
            }

            // Ammo
            await calculateAmmoDamageBonuses(attackData, this);
        }

        await calculateWeaponModifiersDamageBonuses(attackData, this);
    }

    async _calculatePenetration(attackData) {
        let actionItem = attackData.rollData.weapon ?? attackData.rollData.power;
        if (!actionItem) return;
        const sourceActor = attackData.rollData.sourceActor;

        const rollFormula = actionItem.isRanged ? penetrationFormulaFor(attackData.rollData, actionItem.system.penetration) : actionItem.system.penetration;
        if (Number.isInteger(rollFormula)) {
            this.penetration = rollFormula;
        } else if (rollFormula === '') {
            this.penetration = 0;
        }  else {
            this.hasPenetrationRoll = true;
            try {
                this.penetrationRoll = new Roll(toFormula(rollFormula), attackData.rollData);
                await this.penetrationRoll.evaluate();
                showDice(this.penetrationRoll);
                this.penetration = this.penetrationRoll.total;
            } catch (error) {
                ui.notifications.warn('The penetration could not be worked out. Taken as 0.');
                this.penetration = 0;
            }
        }

        if (actionItem.isWeapon) {
            const force = forceBonus({ isForce: isForceWeapon({ hasQuality: attackData.rollData.hasAttackSpecial('Force'), type: actionItem.system?.type }), psyRating: sourceActor?.psy?.rating });
            if (force) this.penetrationModifiers['force'] = force.penetration;
        }
        if (actionItem.isMelee) {
            if (this.penetration && attackData.rollData.hasAttackSpecial('Lance')) {
                this.penetrationModifiers['lance'] = this.penetration * attackData.rollData.ruleDos;
            }

            if (attackData.rollData.ruleDos > 2 && attackData.rollData.hasAttackSpecial('Razer Sharp')) {
                this.penetrationModifiers['razer sharp'] = this.penetration;
            }

            if (attackData.rollData.action === 'All Out Attack' && sourceActor.hasTalent('Hammer Blow')) {
                const strBonus = sourceActor.getCharacteristicFuzzy('strength').bonus;
                this.penetrationModifiers['hammer blow'] = Math.ceil(strBonus / 2);
            }
        } else if (actionItem.isRanged) {
            if (attackData.rollData.hasAttackSpecial('Maximal')) {
                this.penetrationModifiers['maximal'] = 2;
            }

            // Las Modes
            if (attackData.rollData.hasAttackSpecial('Overload')) {
                this.penetrationModifiers['overload'] = 2;
            }

            // Ammo
            await calculateAmmoPenetrationBonuses(attackData, this);
        }

        if (attackData.rollData.eyeOfVengeance) {
            this.penetrationModifiers['eye of vengeance'] = attackData.rollData.ruleDos;
        }

        if (attackData.rollData.rangeName === 'Short Range' || attackData.rollData.rangeName === 'Point Blank') {
            if (attackData.rollData.hasAttackSpecial('Melta')) {
                this.penetrationModifiers['melta'] = this.penetration;
            }
        }

        await calculateWeaponModifiersPenetrationBonuses(attackData, this);
    }

    async _calculateSpecials(attackData) {
        let actionItem = attackData.rollData.weapon ?? attackData.rollData.power;
        if (!actionItem) return;
        const sourceActor = attackData.rollData.sourceActor;

        this.damageType = actionItem.system.damageType;
        if (actionItem.isWeapon && forceBonus({ isForce: isForceWeapon({ hasQuality: attackData.rollData.hasAttackSpecial('Force'), type: actionItem.system?.type }), psyRating: sourceActor?.psy?.rating })) this.damageType = 'Energy';

        // Unarmed Attack: 1 Fatigue for damage of at least the Toughness Bonus (decided when the damage is applied, AssignDamageData)
        if (actionItem.isUnarmedAttack) {
            this.conditionalFatigue = 1;
            this.addEffect('Unarmed Attack', 'If the damage after the reductions is at least the Toughness Bonus of the target, the target gains 1 Fatigue.');
        }

        if (attackData.rollData.action === 'All Out Attack' && sourceActor.hasTalent('Hammer Blow')) {
            if(!attackData.rollData.attackSpecials.find(s => s.name === 'Concussive')) {
                attackData.rollData.attackSpecials.push({
                    name: 'Concussive',
                    level: 2
                });
            }
        }

        if (actionItem.isRanged) {
            await calculateAmmoSpecials(attackData, this);
        }

        for (const special of attackData.rollData.attackSpecials) {
            switch(special.name.toLowerCase()) {
                case 'blast':
                    this.addEffect(special.name, `Everyone within ${special.level}m of the location is hit!`);
                    break;
                case 'concussive':
                    this.addEffect(special.name, `Target must pass Toughness test with ${special.level * -10} or be Stunned for 1 round per DoF. If the attack did more damage than the targets Strength Bonus, it is knocked Prone!`);
                    break;
                case 'corrosive':
                    this.addEffect(special.name, `The targets armor melts with [[1d10]] of armour being destroyed! Additional damage is dealt as wounds and not reduced by toughness.`);
                    break;
                case 'crippling':
                    this.addEffect(special.name, `If the target suffers a wound it is considered crippled. If they take more than a half action on a turn, they suffer ${special.level} damage not reduced by Armour or Toughness!`);
                    break;
                case 'felling':
                    this.addEffect(special.name, `The targets unnatural toughness is reduced by ${special.level} while calculating wounds!`);
                    break;
                case 'flame':
                    this.addEffect(special.name, `The target must make an Agility test or be set on fire!`);
                    break;
                case 'graviton':
                    this.addEffect(special.name, `This attack deals additional damage equal to the targets Armour points on the struck location!`);
                    break;
                case 'hallucinogenic':
                    this.addEffect(special.name, `A creature stuck by this much make a toughness test with ${special.level * -10} or suffer a delusion!`);
                    break;
                case 'haywire':
                    this.addEffect(special.name, `A hit creates a Haywire field of ${special.level} m radius (strength by 1d10, weakening each round; the strongest field counts). It is placed by the system when the scene is in metres, otherwise by the GM.`);
                    break;
                case 'indirect':
                    const bs = sourceActor.getCharacteristicFuzzy('ballisticSkill').bonus;
                    this.addEffect(special.name, `The attack deviates [[ 1d10 - ${bs}]]m (minimum of 0m) off course to the ${scatterDirection()}!`);
                    break;
                case 'shocking':
                    if (!this.specials.includes('shocking')) this.specials.push('shocking');
                    this.weaponName = actionItem.name;
                    this.addEffect(special.name, `Target must pass a Challenging (+0) Toughness test. If he fails, he suffers 1 level of Fatigue and is Stunned for a number of rounds equal to half of his degrees of failure (rounding up).`);
                    break;
                case 'snare':
                    this.addEffect(special.name, `Target must pass Agility test with ${special.level * -10} or become immobilised. An immobilised target can attempt no actions other than trying to escape. As a Full Action, they can make a Strength or Agility test with ${special.level * -10} to burst free or wriggle out.`);
                    break;
                case 'toxic':
                    if (isUndying([...(attackData.rollData.targetActor?.items ?? [])].filter((i) => i.type === 'trait').map((i) => ({ name: i.name, level: i.system?.level })))) {
                        this.addEffect(special.name, 'The target is Undying: immune to poisons and toxic effects. No test, no damage.');
                        break;
                    }
                    this.addEffect(special.name, `Target must pass Toughness test with ${special.level * -10} or suffer [[1d10]] ${actionItem.system.damageType} damage.`);
                    break;
                case 'warp':
                    this.addEffect(special.name, `Ignores mundane armor and cover! Holy armor negates this.`);
                    break;

            }
        }
    }

    addEffect(name, effect) {
        this.effects.push({
            name: name,
            effect: effect
        })
    }
}

export class WeaponDamageData extends DamageData {
    constructor() {
        super();
        this.template = 'systems/dark-heresy-2nd/templates/chat/weapon-roll-chat.hbs';
    }
}

export class PsychicDamageData extends DamageData {
    constructor() {
        super();
        this.template = 'systems/dark-heresy-2nd/templates/chat/weapon-roll-chat.hbs';
    }
}

export function scatterDirection() {
    let direction = '';
    const directionInt = Math.floor(Math.random() * 10) + 1;
    if (directionInt === 1) direction = 'north west';
    if (directionInt === 2) direction = 'north';
    if (directionInt === 3) direction = 'north east';
    if (directionInt === 4) direction = 'west';
    if (directionInt === 5) direction = 'east';
    if (directionInt === 6 || directionInt === 7) direction = 'south west';
    if (directionInt === 8) direction = 'south';
    if (directionInt === 9 || directionInt === 10) direction = 'south east';
    return direction;
}
