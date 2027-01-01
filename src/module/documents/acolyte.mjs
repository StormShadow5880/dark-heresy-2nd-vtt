import { neverDieOn } from '../combat/talent-healing.mjs';
import { namedTalents, talentCharAlternatives } from '../rules/test-offers.mjs';
import { armorMongerPlan } from '../rules/armor-monger.mjs';
import { unnaturalDegrees } from '../rules/tactical/degrees.mjs';
import { armourPointsBonus } from '../rules/quality-effects.mjs';
import { carried, containerLoad } from '../combat/container-state.mjs';
import { carryBonus, getDefaults as getItemEffectDefaults } from '../rules/item-effects.mjs';
import { warnIfBlocked } from '../combat/item-condition.mjs';
import { isUsable } from '../rules/loot/condition.mjs';
import { showDice } from '../rolls/dice-animation.mjs';
import { isDlc, sourceLabel } from '../rules/sources.mjs';
import { applyFatigue, effectiveFatigue, fatigueMax, fatigueOrigin } from '../rules/fatigue.mjs';
import { aggregateMods as drugMods } from '../rules/drug-rules.mjs';
import { prettifyDescription } from '../rules/psy-text.mjs';
import { homeworlds } from '../rules/homeworlds.mjs';
import { backgrounds } from '../rules/backgrounds.mjs';
import { divinations } from '../rules/divinations.mjs';
import { roles } from '../rules/roles.mjs';
import { eliteAdvances } from '../rules/elite-advances.mjs';
import { fieldMatch } from '../rules/config.mjs';
import { num, sumSpentXp } from '../rules/advancement.mjs';
import { isPsychicPowerActive } from '../actions/psychic-effect-manager.mjs';
import { LUMINEN_FLAG, LUMINEN_ID, luminenProfiles } from '../rules/luminen.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { touchedByTheFates, witchFinderAdvance } from '../rules/rule-gaps.mjs';
import { initiativeFor } from '../rules/initiative.mjs';
import { UNARMED_FLAG, UNARMED_ID, UNARMED_NAME, unarmedProfile } from '../rules/unarmed.mjs';
import { ELITE_FLAG, isUntouchable, untouchableFellowship } from '../rules/elite-purchase.mjs';
import { characteristicChoices } from '../rules/skill-characteristic.mjs';
import { spendFatePoint } from '../rules/fate.mjs';
import { prepareSimpleRoll } from '../prompts/simple-prompt.mjs';
import { DHTargetedActionManager } from '../actions/targeted-action-manager.mjs';
import { prepareDamageRoll } from '../prompts/damage-prompt.mjs';
import { SimpleSkillData } from '../rolls/action-data.mjs';
import { DarkHeresyBaseActor } from './base-actor.mjs';
import { ForceFieldData } from '../rolls/force-field-data.mjs';
import { prepareForceFieldRoll } from '../prompts/force-field-prompt.mjs';
import { DHBasicActionManager } from '../actions/basic-action-manager.mjs';
import { roll1d100 } from '../rolls/roll-helpers.mjs';
import { BUTT_FLAG, BUTT_LABEL, BUTT_PROFILE, buttItemId, buttSourceId } from '../rules/weapon-butt.mjs';
import { SYSTEM_ID } from '../hooks-manager.mjs';
import { DarkHeresySettings } from '../dark-heresy-settings.mjs';
import { maxWounds, maxWoundsBreakdown } from '../rules/imperium-maledictum.mjs';
import { woundsFormulaIsIM } from '../rules/wounds-setting.mjs';
import { degreesOfFailure, degreesOfSuccess, toRuleDegrees } from '../rules/degrees.mjs';

export class DarkHeresyAcolyte extends DarkHeresyBaseActor {

    get backpack() {
        return this.system.backpack;
    }

    get skills() {
        return this.system.skills;
    }

    get fatigue() {
        return this.system.fatigue;
    }

    get fate() {
        return this.system.fate;
    }

    get psy() {
        return this.system.psy;
    }

    get bio() {
        return this.system.bio;
    }

    get experience() {
        return this.system.experience;
    }

    get insanity() {
        return this.system.insanity;
    }

    get corruption() {
        return this.system.corruption;
    }

    get aptitudes() {
        return this.system.aptitudes;
    }

    get armour() {
        return this.system.armour;
    }

    get encumbrance() {
        return this.system.encumbrance;
    }

    get backgroundEffects() {
        return this.system.backgroundEffects;
    }

    /**
     * Everything that is calculated from the data runs in prepareDerivedData, i.e. AFTER Foundry applied the
     * Active Effects. Otherwise an effect (e.g. Unnatural Toughness of a psychic power) would change the
     * characteristic but not the armour, skill targets or encumbrance that are derived from it.
     */
    prepareDerivedData() {
        this.system.backgroundEffects = {
            abilities: [],
        };
        this._computeBackgroundFields();
        this._computeCharacteristics();
        this._computeWounds();
        this._computeSkills();
        this._computeExperience();
        this._computeArmour();
        this._computeMovement();
        this._computeEncumbrance();
    }

    async rollWeaponDamage(weapon) {
        if (!weapon.system.equipped) {
            ui.notifications.warn('Draw a weapon first.');
            return;
        }
        await prepareDamageRoll({
            name: weapon.name,
            damage: weapon.system.damage,
            damageType: weapon.system.damageType,
            penetration: weapon.system.penetration,
            targetActor: () => {
                const targetedObjects = game.user.targets;
                if (targetedObjects && targetedObjects.size > 0) {
                    const target = targetedObjects.values().next().value;
                    return target.actor;
                }
            }
        });
    }

    async rollPsychicPowerDamage(power) {
        await prepareDamageRoll({
            psychicPower: true,
            pr: this.psy.currentRating,
            name: power.name,
            damage: power.system.damage,
            damageType: power.system.damageType,
            penetration: power.system.penetration,
        });
    }

    async rollSkill(skillName, specialityName, options = {}) {
        let skill = this.skills[skillName];
        let label = skill.label;
        if (specialityName) {
            skill = skill.specialities[specialityName];
            label = `${label}: ${skill.label}`;
        }
        const simpleSkillData = new SimpleSkillData();
        // the characteristic of this one test can be changed in the dialog (rules/skill-characteristic.mjs); nothing is stored
        simpleSkillData.charChoices = characteristicChoices(
            this.skills[skillName],
            Object.entries(this.characteristics).map(([key, c]) => ({ key, short: c.short, label: c.label, total: c.total })),
            talentCharAlternatives({ talents: namedTalents(this.items), skillKey: skillName }),
        );
        simpleSkillData.trainingValue = this._skillAdvanceToValue(skill.advance);
        simpleSkillData.plainLabel = label;
        simpleSkillData.skillKey = skillName;
        simpleSkillData.specKey = specialityName; // the relationship section of the dialog needs to know which skill this is
        simpleSkillData.relationPreset = options.relationPreset;
        simpleSkillData.isRetry = !!options.retry; // a retry of a talent is not offered again
        simpleSkillData.repair = options.repair ?? null; // Tech-Use test to repair an item (combat/repair-service.mjs)
        const rollData = simpleSkillData.rollData;
        rollData.actor = this;
        rollData.nameOverride = label;
        rollData.type = 'Skill';
        rollData.baseTarget = skill.current;
        rollData.modifiers.modifier = options.presetModifier ?? 0; // e.g. -30 of an escape test (shown in the dialog, the player may still change it)
        simpleSkillData.onResult = options.onResult ?? null; // called with { success } after the roll (actions of the equipment: manacles, collar)
        if (options.repair) rollData.modifiers.repair = options.repair.modifier; // craftsmanship of the item, shown in the dialog and on the card
        await prepareSimpleRoll(simpleSkillData);
    }

    /**
     * The innate Unarmed Attack as a virtual weapon (never stored, never in the inventory: no weight, no ammunition, nothing to equip or delete).
     * It is built from the traits and talents the character has now, so it cannot appear twice and follows every update.
     */
    get unarmedWeapon() {
        const names = (type) => new Set(this.items.filter((i) => i.type === type).map((i) => i.name.toLowerCase().replace(/[^a-z0-9]/g, '')));
        const profile = unarmedProfile({ traits: names('trait'), talents: names('talent') });
        const nested = profile.primitive ? [{ _id: 'UnarmedPrimitive', name: 'Primitive', type: 'attackSpecial', system: { hasLevel: true, level: profile.primitive, enabled: true } }] : [];
        const item = new CONFIG.Item.documentClass(
            {
                _id: UNARMED_ID,
                name: UNARMED_NAME,
                type: 'weapon',
                img: 'icons/svg/combat.svg',
                system: {
                    class: 'Melee',
                    type: 'Unarmed',
                    damage: profile.damage,
                    damageType: profile.damageType,
                    penetration: profile.penetration,
                    attackBonus: 0,
                    weight: 0,
                    equipped: true,
                    reload: '',
                    clip: { max: 0, value: 0 },
                    rateOfFire: { single: 1, burst: 0, full: 0 },
                    source: 'Core Rulebook p. 228',
                },
                flags: { [SYSTEM_ID]: { [UNARMED_FLAG]: true, nested } },
            },
            { parent: this },
        );
        item.unarmedProfile = profile;
        return item;
    }

    /** Constant Vigilance (rules/initiative.mjs): two dice and a better characteristic for the initiative of this actor; the stored base stays */
    _constantVigilance() {
        const r = initiativeFor({ items: this.items, characteristics: this.characteristics, characteristic: this.initiative.characteristic, base: this.initiative.base });
        if (!r.note) return;
        this.initiative.base = r.base;
        this.initiative.bonus = r.bonus;
        this.initiative.vigilance = r.note;
    }

    /** Luminen Shock and Blast as virtual weapons (rules/luminen.mjs): built from the talents and the Willpower Bonus every time, never stored */
    get luminenWeapons() {
        return luminenProfiles({ talents: talentsOf(this.items), willpowerBonus: this.characteristics?.willpower?.bonus }).map((p) => new CONFIG.Item.documentClass(
            {
                _id: LUMINEN_ID[p.kind],
                name: p.name,
                type: 'weapon',
                img: 'icons/svg/lightning.svg',
                system: {
                    class: p.class, type: 'Luminen', damage: p.damage, damageType: p.damageType, penetration: p.penetration, attackBonus: 0, range: p.range,
                    weight: 0, equipped: true, reload: '', clip: { max: 0, value: 0 }, rateOfFire: p.rateOfFire, source: 'Talent',
                },
                flags: { [SYSTEM_ID]: { [LUMINEN_FLAG]: { kind: p.kind, bonus: p.bonus }, nested: p.specials.map((sp, i) => ({ _id: `Lumi${p.kind}${i}`.padEnd(16, '0').slice(0, 16), name: sp.name, type: 'attackSpecial', system: { hasLevel: !!sp.hasLevel, level: 0, enabled: true } })) } },
            },
            { parent: this },
        ));
    }

    /**
     * The Weapon Butt of a wielded Basic weapon as a virtual melee weapon (rules/weapon-butt.mjs): derived from the weapon every time,
     * never stored, no ammunition, the weapon itself stays unchanged. null when the weapon cannot be used for it.
     */
    weaponButt(weapon) {
        if (!weapon?.canWeaponButt) return null;
        const nested = BUTT_PROFILE.specials.map((sp, i) => ({ _id: `Butt${['Primitive', 'Unbalanced'][i]}`.padEnd(16, '0').slice(0, 16), name: sp.name, type: 'attackSpecial', system: { hasLevel: sp.hasLevel, level: sp.level ?? 0, enabled: true } }));
        const item = new CONFIG.Item.documentClass(
            {
                _id: buttItemId(weapon.id),
                name: `${weapon.name} (${BUTT_LABEL})`,
                type: 'weapon',
                img: weapon.img,
                system: {
                    class: BUTT_PROFILE.class,
                    type: BUTT_PROFILE.type,
                    damage: BUTT_PROFILE.damage,
                    damageType: BUTT_PROFILE.damageType,
                    penetration: BUTT_PROFILE.penetration,
                    attackBonus: BUTT_PROFILE.attackBonus,
                    weight: 0,
                    equipped: true,
                    reload: '',
                    clip: { max: 0, value: 0 },
                    rateOfFire: { single: 1, burst: 0, full: 0 },
                    source: 'Core Rulebook p. 159-160',
                },
                flags: { [SYSTEM_ID]: { [BUTT_FLAG]: { sourceId: weapon.id }, nested } },
            },
            { parent: this },
        );
        return item;
    }

    /** An id of the sheet: the innate Unarmed Attack, "butt:<weaponId>" for a Weapon Butt, otherwise a stored item */
    resolveItem(itemId) {
        if (itemId === UNARMED_ID) return this.unarmedWeapon;
        const sourceId = buttSourceId(itemId);
        if (sourceId) return this.weaponButt(this.items.get(sourceId));
        return this.items.get(itemId);
    }

    async rollItem(itemId) {
        game.dh.log('RollItem', itemId);
        const item = this.resolveItem(itemId);
        if (!item) return ui.notifications.warn('That blow is not possible: the weapon cannot be used for it, or it is gone.');
        // house rule: a damaged or destroyed item cannot be used (attack, force field, abilities, chat cards)
        if (warnIfBlocked(item)) return;
        if (item.isWeaponButt && !this.items.get(item.getFlag(SYSTEM_ID, BUTT_FLAG).sourceId)?.system.equipped) return ui.notifications.warn('Draw a weapon first.');
        switch (item.type) {
            case 'weapon':
                if (!item.system.equipped) {
                    ui.notifications.warn('Draw a weapon first.');
                    return;
                }
                if(game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.simpleAttackRolls)) {
                    if(item.isRanged) {
                        await this.rollCharacteristic('ballisticSkill', item.name);
                    } else {
                        await this.rollCharacteristic('weaponSkill',  item.name);
                    }
                } else {
                    await DHTargetedActionManager.performWeaponAttack(this, null, item);
                }
                return;
            case 'psychicPower':
                if (isPsychicPowerActive(this, item)) {
                    ui.notifications.warn(`${item.name} is already burning. End it first.`);
                    return;
                }
                if(game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.simplePsychicRolls)) {
                    await this.rollCharacteristic('willpower',  item.name)
                } else {
                    await DHTargetedActionManager.performPsychicAttack(this, null, item);
                }
                return;
            case 'forceField':
                if (!item.system.equipped || !item.system.activated) {
                    ui.notifications.warn('Equip a force field and switch it on first.');
                    return;
                }
                await prepareForceFieldRoll(new ForceFieldData(this, item));
                return;
            default:
                await DHBasicActionManager.sendItemVocalizeChat({
                    actor: this.name,
                    name: item.name,
                    type: item.type?.toUpperCase(),
                    description: await foundry.applications.ux.TextEditor.implementation.enrichHTML(prettifyDescription(item.system.benefit ?? item.system.description, this.psy.rating), {
                        rollData: {
                            actor: this,
                            item: item,
                            pr: this.psy.rating
                        }
                    }),
                });
        }
    }

    async damageItem(itemId) {
        const item = this.resolveItem(itemId);
        if (!item) return;
        switch (item.type) {
            case 'weapon':
                await this.rollWeaponDamage(item);
                return;
            case 'psychicPower':
                await this.rollPsychicPowerDamage(item);
                return;
            default:
                return ui.notifications.warn(`Nothing to do with this kind of item: ${item.type}`);
        }
    }

    _computeBackgroundFields() {
        if (this.bio?.homeWorld) {
            this.backgroundEffects.homeworld = homeworlds().find((h) => h.name === this.bio.homeWorld);
            if (this.backgroundEffects.homeworld) {
                this.backgroundEffects.abilities.push({
                    source: 'Homeworld',
                    book: sourceLabel(this.backgroundEffects.homeworld.source),
                    dlc: isDlc(this.backgroundEffects.homeworld.source),
                    ...this.backgroundEffects.homeworld.home_world_bonus,
                });
            }
        }
        if (this.bio?.background) {
            this.backgroundEffects.background = backgrounds().find((h) => h.name === this.bio.background);
            if (this.backgroundEffects.background) {
                this.backgroundEffects.abilities.push({
                    source: 'Background',
                    book: sourceLabel(this.backgroundEffects.background.source),
                    dlc: isDlc(this.backgroundEffects.background.source),
                    ...this.backgroundEffects.background.background_bonus,
                });
            }
        }
        if (this.bio?.role) {
            this.backgroundEffects.role = roles().find((h) => h.name === this.bio.role);
            if (this.backgroundEffects.role) {
                this.backgroundEffects.abilities.push({
                    source: 'Role',
                    book: sourceLabel(this.backgroundEffects.role.source),
                    dlc: isDlc(this.backgroundEffects.role.source),
                    ...this.backgroundEffects.role.role_bonus,
                });
            }
        }
        if (this.bio?.divination) {
            this.backgroundEffects.divination = divinations().find((h) => h.name === this.bio.divination);
            if (this.backgroundEffects.divination) {
                this.backgroundEffects.abilities.push({
                    source: 'Divination',
                    name: this.backgroundEffects.divination.name,
                    benefit: this.backgroundEffects.divination.effect,
                });
            }
        }
        if (this.bio?.elite) {
            this.backgroundEffects.eliteAdvance = eliteAdvances().find((h) => h.name === this.bio.elite);
        }
    }

    _computeCharacteristics() {
        const neverDie = neverDieOn(this);
        // running drugs (rules/drug-rules.mjs): Slaught raises the BONUS, the crashes lower the TOTAL for tests, Stimm and Adrenaline ignore the penalties of fatigue.
        // Only derived values change; the base values are never touched.
        const drug = drugMods([...(this.effects ?? [])].map((e) => e.flags?.[SYSTEM_ID]?.drug).filter(Boolean));
        this.drugMods = drug;
        for (const [name, characteristic] of Object.entries(this.characteristics)) {
            characteristic.total = characteristic.base + characteristic.advance * 5 + characteristic.modifier;
            characteristic.bonus = Math.floor(characteristic.total / 10) + characteristic.unnatural;
            // Bonus for the wounds: tens digit PLUS the unnatural bonus (the real characteristic bonus). Only the fatigue penalty is not part of it
            characteristic.woundBonus = Math.floor(characteristic.total / 10) + (Number(characteristic.unnatural) || 0);

            // Homeworld Bonus or Negative
            if (this.backgroundEffects.homeworld) {
                if (this.backgroundEffects.homeworld.bonus_characteristics.some((c) => fieldMatch(c, name))) {
                    characteristic.has_bonus = true;
                } else if (fieldMatch(this.backgroundEffects.homeworld.negative_characteristic, name)) {
                    characteristic.has_negative = true;
                }
            }

            // Untouchable (Elite Advance): the Fellowship counts as half, rounded up. The stored value stays; only the effective value is calculated.
            if (name === 'fellowship' && isUntouchable(this.getFlag?.(SYSTEM_ID, ELITE_FLAG), this.bio?.elite)) {
                characteristic.totalBeforeUntouchable = characteristic.total;
                characteristic.untouchableHalved = true;
                characteristic.total = untouchableFellowship(characteristic.total);
                characteristic.bonus = Math.floor(characteristic.total / 10) + characteristic.unnatural;
            }

            // Never Die: the penalties of fatigue are ignored until the combat ends (the stored value stays, combat/talent-healing.mjs)
            applyFatigue(characteristic, effectiveFatigue(this.fatigue.value, neverDie || drug.ignoreFatigue ? Infinity : fatigueOrigin(this.bio).ignoredLevels));
            if (drug.bonus[name]) {
                characteristic.drugBonus = drug.bonus[name];
                characteristic.bonus += drug.bonus[name];
            }
            if (drug.testPenalty[name]) {
                characteristic.drugPenalty = drug.testPenalty[name];
                characteristic.total = Math.max(0, characteristic.total - drug.testPenalty[name]);
            }
        }

        this.system.insanityBonus = Math.floor(this.insanity / 10);
        this.system.corruptionBonus = Math.floor(this.corruption / 10);
        this.psy.currentRating = this.psy.rating - this.psy.sustained + (this.drugMods?.psyRating || 0);
        this.initiative.bonus = this.characteristics[this.initiative.characteristic].bonus;
        this._constantVigilance();
        // Touched by the Fates (X): the maximum of Fate Points of a creature (the points themselves are given once when the trait is added, combat/talent-healing.mjs)
        const fates = touchedByTheFates([...this.items].filter((i) => i.type === 'trait').map((i) => ({ name: i.name, level: i.system?.level })));
        if (fates && this.system.fate) this.system.fate.max = Math.max(Number(this.system.fate.max) || 0, fates);
        // the limit comes from the bonuses before fatigue (see rules/fatigue.mjs), otherwise it would shrink while the fatigue rises
        this.fatigue.max = fatigueMax(this.characteristics, { toughnessExtra: fatigueOrigin(this.bio).thresholdToughnessExtra });
    }

    /**
     * IM-001 (Imperium Maledictum): Max Wounds = Strength Bonus + 2 x Toughness Bonus + Willpower Bonus (+ modifier).
     * Only for player characters, NPC wounds stay as they are entered. World setting "wounds-formula" can switch
     * back to the manually entered maximum. See docs/imperium-maledictum-imports.md.
     */
    _computeWounds() {
        if (this.type !== 'acolyte' || !woundsFormulaIsIM()) return;
        const c = this.characteristics;
        const bonuses = { strength: c.strength.woundBonus, toughness: c.toughness.woundBonus, willpower: c.willpower.woundBonus };
        const modifier = Number(this.system.wounds.modifier) || 0;
        this.system.wounds.max = maxWounds(bonuses, modifier);
        this.system.wounds.derived = true;
        this.system.wounds.breakdown = maxWoundsBreakdown(bonuses, modifier);
    }

    _computeSkills() {
        const talents = talentsOf(this.items);
        for (let [skillKey, skill] of Object.entries(this.skills)) {
            let short = !skill.characteristic || skill.characteristic === '' ? skill.characteristics[0] : skill.characteristic;
            let characteristic = this._findCharacteristic(short);
            // Witch Finder counts as Psyniscience Rank 1 (rules/rule-gaps.mjs)
            skill.current = characteristic.total + this._skillAdvanceToValue(witchFinderAdvance(skillKey, skill.advance, talents));

            if (skill.isSpecialist) {
                for (let speciality of Object.values(skill.specialities)) {
                    speciality.current = characteristic.total + this._skillAdvanceToValue(speciality.advance);
                }
            }
        }
    }

    /** Characteristic bonus of the characteristic a skill is based on */
    skillBonus(skill) {
        const short = !skill?.characteristic || skill.characteristic === '' ? skill?.characteristics?.[0] : skill.characteristic;
        const characteristic = short ? this._findCharacteristic(short) : null;
        return characteristic?.bonus ?? Math.floor((skill?.current ?? 0) / 10);
    }

    getSkillFuzzy(skillName) {
        for (const [name, skill] of Object.entries(this.skills)) {
            if (skillName.toUpperCase() === name.toUpperCase()) {
                return skill;
            }
        }
    }

    _skillAdvanceToValue(adv) {
        let advance = 1 * adv;
        let training = -20;
        if (advance === 1) {
            training = 0;
        } else if (advance === 2) {
            training = 10;
        } else if (advance === 3) {
            training = 20;
        } else if (advance >= 4) {
            training = 30;
        }
        return training;
    }

    _computeExperience() {
        if(!this.experience) return;
        // every value goes through num() (see sumSpentXp): missing or text values must never produce NaN
        Object.assign(this.experience, sumSpentXp(this.system, this.items));
        // Elite Advances bought after the creation are part of the sum of the entries
        this.experience.spentElite = (this.getFlag?.(SYSTEM_ID, ELITE_FLAG) ?? []).reduce((a, e) => a + num(e.cost), 0);
        this.experience.calculatedTotal += this.experience.spentElite;
        this.experience.total = num(this.experience.total);
        this.experience.used = num(this.experience.used);
        this.experience.available = this.experience.total - this.experience.used;
    }

    _computeArmour() {
        let locations = [
            'body',
            'head',
            'leftArm',
            'rightArm',
            'leftLeg',
            'rightLeg'
        ]
        let toughness = this.characteristics.toughness;
        let traitBonus = 0;

        // Compute Top Trait Bonus
        const traits = this.items.filter((item) => item.type === 'trait');
        for (const trait of traits) {
            switch(trait.name) {
                case 'Machine':
                    if(trait.system.level > traitBonus) {
                        traitBonus = trait.system.level;
                    }
                    break;
                case 'Natural Armor':
                    if(trait.system.level > traitBonus) {
                        traitBonus = trait.system.level;
                    }
                    break;
            }
        }

        // Create Basic Armour Point Object
        this.system.armour = locations.reduce(
            (accumulator, location) =>
                Object.assign(accumulator, {
                    [location]: {
                        total: toughness.bonus + traitBonus,
                        toughnessBonus: toughness.bonus,
                        traitBonus: traitBonus,
                        value: 0,
                    },
                }),
            {},
        );

        // Add Cybernetics -- these are cumulative?
        this.items
            .filter((item) => item.type === 'cybernetic' )
            .filter((item) => item.system.equipped)
            .filter((item) => item.system.hasArmourPoints)
            .forEach((cybernetic) => {
                locations.forEach((location) => {
                    let armourVal = cybernetic.system.armourPoints[location] || 0;
                    this.armour[location].total += Number(armourVal);
                });
            });

        // object for storing the max armour
        let maxArmour = locations.reduce((acc, location) => Object.assign(acc, { [location]: 0 }), {});

        // for each item, find the maximum armour val per location
        this.items
            .filter((item) => item.type === 'armour' )
            .filter((item) => item.system.equipped)
            // a damaged or destroyed armour gives no protection (house rule, rules/loot/condition.mjs)
            .filter((item) => isUsable(item))
            .reduce((acc, armour) => {
                locations.forEach((location) => {
                    let armourVal = armour.system.armourPoints[location] || 0;
                    // Coerce -- sometimes this is a string??
                    armourVal = Number(armourVal);
                    armourVal += armourPointsBonus(armour, armourVal); // Best: +1 AP on every protected zone (derived, never stored)
                    if (armourVal > acc[location]) {
                        acc[location] = armourVal;
                    }
                });
                return acc;
            }, maxArmour);

        // Armor-Monger: the extra points the player distributed (rules/armor-monger.mjs), only on covered zones, only with care today
        this.system.armorMonger = { has: false };
        if (this.items.some((i) => i.type === 'talent' && /^armou?r-monger$/i.test(i.name))) {
            const stored = this.getFlag?.(SYSTEM_ID, 'armorMonger') ?? {};
            const plan = armorMongerPlan({ requested: stored.zones ?? {}, covered: maxArmour, intBonus: this.characteristics.intelligence?.bonus ?? 0, careToday: !!stored.today });
            this.system.armorMonger = { has: true, ...plan, zones: stored.zones ?? {}, today: !!stored.today };
            for (const [z, v] of Object.entries(plan.applied)) { maxArmour[z] += v; this.armour[z].monger = v; }
        }

        this.armour.head.value = maxArmour['head'];
        this.armour.leftArm.value = maxArmour['leftArm'];
        this.armour.rightArm.value = maxArmour['rightArm'];
        this.armour.body.value = maxArmour['body'];
        this.armour.leftLeg.value = maxArmour['leftLeg'];
        this.armour.rightLeg.value = maxArmour['rightLeg'];

        this.armour.head.total += this.armour.head.value;
        this.armour.leftArm.total += this.armour.leftArm.value;
        this.armour.rightArm.total += this.armour.rightArm.value;
        this.armour.body.total += this.armour.body.value;
        this.armour.leftLeg.total += this.armour.leftLeg.value;
        this.armour.rightLeg.total += this.armour.rightLeg.value;
    }

    _computeEncumbrance() {
        // ONE calculation (rules/containers.mjs): the weight of everything carried (the own weight of a backpack / combat vest once), the capacity that
        // the active container adds goes into the maximum
        const l = containerLoad(this);
        const currentWeight = l.total;

        const attributeBonus = this.characteristics.strength.bonus + this.characteristics.toughness.bonus;
        this.system.encumbrance = {
            max: 0,
            value: currentWeight,
            encumbered: false,
            // the old backpack fields stay for templates that still read them
            backpack_max: l.capacity,
            backpack_value: 0,
            backpack_encumbered: false,
            container: l.container ? { id: l.container.id, name: l.container.name, kind: l.spec.kind, capacity: l.capacity } : null,
        };
        switch (attributeBonus) {
            case 0:
                this.encumbrance.max = 0.9;
                break;
            case 1:
                this.encumbrance.max = 2.25;
                break;
            case 2:
                this.encumbrance.max = 4.5;
                break;
            case 3:
                this.encumbrance.max = 9;
                break;
            case 4:
                this.encumbrance.max = 18;
                break;
            case 5:
                this.encumbrance.max = 27;
                break;
            case 6:
                this.encumbrance.max = 36;
                break;
            case 7:
                this.encumbrance.max = 45;
                break;
            case 8:
                this.encumbrance.max = 56;
                break;
            case 9:
                this.encumbrance.max = 67;
                break;
            case 10:
                this.encumbrance.max = 78;
                break;
            case 11:
                this.encumbrance.max = 90;
                break;
            case 12:
                this.encumbrance.max = 112;
                break;
            case 13:
                this.encumbrance.max = 225;
                break;
            case 14:
                this.encumbrance.max = 337;
                break;
            case 15:
                this.encumbrance.max = 450;
                break;
            case 16:
                this.encumbrance.max = 675;
                break;
            case 17:
                this.encumbrance.max = 900;
                break;
            case 18:
                this.encumbrance.max = 1350;
                break;
            case 19:
                this.encumbrance.max = 1800;
                break;
            case 20:
                this.encumbrance.max = 2250;
                break;
            default:
                this.encumbrance.max = 2250;
                break;
        }

        // items that raise the carrying capacity (op carry-bonus, e.g. the Combat Vest: +15 kg), data from the compendium (rules/item-effects.mjs)
        this.encumbrance.base = this.encumbrance.max;
        const bonus = carryBonus(carried(this.items.filter((i) => !i.isNestedItem?.())), getItemEffectDefaults());
        this.encumbrance.max += bonus.total + l.capacity;
        this.encumbrance.bonus = bonus.total + l.capacity;
        this.encumbrance.carryBonus = bonus.total;
        this.encumbrance.carryBonusFrom = bonus.from.map((f) => `${f.item} +${f.value}`).join(', ');

        if (this.encumbrance.value > this.encumbrance.max) {
            this.encumbrance.encumbered = true;
        }
    }

    hasTalent(talent) {
        return !!this.items.filter((i) => i.type === 'talent').find((t) => t.name === talent);
    }

    hasTalentFuzzyWords(words) {
        return !!this.items.filter((i) => i.type === 'talent').find((t) => {
            for(const word of words) {
                if (!t.name.includes(word)) return false;
            }
            return true;
        });
    }

    /** Spends one Fate Point (rules/fate.mjs: Shrine World rolls 1d10 first; a repeated requestId spends once) */
    async spendFate(options = {}) {
        return spendFatePoint(this, options);
    }

    async rollCharacteristicCheck(characteristic) {
        const char = this.getCharacteristicFuzzy(characteristic);
        if(!char) {
            game.dh.error('Unable to perform characteristic test. Could now find provided characteristic.', char);
            return null;
        }
        return await this.rollCheck(char.total, { unnaturalKey: Object.entries(this.characteristics).find(([, c]) => c === char)?.[0] ?? null });
    }

    async opposedCharacteristicTest(targetActor, characteristic) {
        const sourceRoll = await this.rollCharacteristicCheck(characteristic);
        const targetRoll = targetActor ? await targetActor.rollCharacteristicCheck(characteristic) : null;
        return await this.opposedTest(sourceRoll, targetRoll);
    }

    /** @param options.show false: no dice animation of its own (the roll goes to a chat message that carries it, e.g. a hidden group test) */
    /** @param options.unnaturalKey key of the characteristic of this test: a SUCCESS gets ceil(X/2) extra degrees of its Unnatural (X) (rules/tactical/degrees.mjs) */
    async rollCheck(targetNumber, { show = true, unnaturalKey = null } = {}) {
        const roll = await roll1d100();
        if (show) showDice(roll);
        const success = roll.total === 1 || (roll.total <= targetNumber && roll.total !== 100);
        let dos = 0;
        let dof = 0;
        let ruleDos = 0;
        let unnaturalBonus = 0;
        let ruleDof = 0;

        if(success) {
            dos = degreesOfSuccess(roll.total, targetNumber);
            ruleDos = toRuleDegrees(dos);
            unnaturalBonus = unnaturalDegrees(Number(this.characteristics?.[unnaturalKey]?.unnatural) || 0);
            dos += unnaturalBonus;
            ruleDos += unnaturalBonus;
        } else {
            dof = degreesOfFailure(roll.total, targetNumber);
            ruleDof = toRuleDegrees(dof);
        }

        return {
            roll: roll,
            target: targetNumber,
            success: success,
            dos: dos,
            dof: dof,
            unnaturalBonus,
            ruleDos: ruleDos,
            ruleDof: ruleDof
        }
    }

    async opposedTest(rollCheckSource, rollCheckTarget) {
        if(!rollCheckSource) {
            return null;
        }
        if(rollCheckTarget) {
            let success = false;
            if(rollCheckSource.success) {
                if(!rollCheckTarget.success) {
                    success = true;
                } else {
                    success = rollCheckSource.ruleDos >= rollCheckTarget.ruleDos;
                }
            }
            return {
                source: rollCheckSource,
                target: rollCheckTarget,
                success: success
            }
        } else {
            return {
                source: rollCheckSource,
                success: true
            };
        }
    }
}
