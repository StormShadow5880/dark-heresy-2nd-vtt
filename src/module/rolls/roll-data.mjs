import { hitModifierAgainst } from '../rules/size.mjs';
import { recallAttack } from './dialog-memory-store.mjs';
import { weaponSkillModifier } from '../rules/quality-effects.mjs';
import { effectsOfWeapon, penaltyBreakdown } from '../rules/weapon-mod-model.mjs';
import { hasTalent as hasConduitTalent, ratingBonus } from '../rules/warp-conduit.mjs';
import { isUnconfirmed } from '../rules/source-status.mjs';
import { ownsPsyFocus } from '../rules/item-bonuses.mjs';
import { pushStatus } from '../rules/psychic-push.mjs';
import { rollDifficulties } from '../rules/difficulties.mjs';
import { aimModifiers } from '../rules/aim.mjs';
import { calculatePsychicPowerRange, calculateWeaponRange } from '../rules/range.mjs';
import { allCombatActions, calculateCombatActionModifier, updateAvailableCombatActions } from '../rules/combat-actions.mjs';
import { calculateAttackSpecialAttackBonuses, updateAttackSpecials } from '../rules/attack-specials.mjs';
import { calculateAmmoAttackBonuses, calculateAmmoInformation } from '../rules/ammo.mjs';
import { conditionsOf } from '../combat/condition-list.mjs';
import { applyStunned } from '../rules/stunned-bonus.mjs';
import { tr } from '../i18n.mjs';
import { shootIntoMeleeModifier } from '../rules/shoot-into-melee.mjs';
import { weaponStatus, statusText } from '../combat/heavy-state.mjs';
import { calculateWeaponModifiersAttackBonuses, updateWeaponModifiers } from '../rules/weapon-modifiers.mjs';
import { hitDropdown } from '../rules/hit-locations.mjs';
import { DarkHeresy } from '../rules/config.mjs';
import { buttTraining } from '../rules/weapon-butt.mjs';
import { describeWeapon, handsOfActor, otherHand } from '../rules/hands.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { AIM_FLAG, storedAim } from '../rules/hud-handling.mjs';
import { TWO_WEAPON_ACTIONS, actionAvailability, twoWeaponPlan, twoWeaponStatus } from '../rules/combat-talents.mjs';
import { talentGatingEnabled } from '../combat/talent-gating.mjs';
import { evaluateTalentRules } from '../rules/talent-rules.mjs';
import { doubleTapModifier } from '../rules/follow-up.mjs';
import { hardTargetModifier } from '../rules/defence-offers.mjs';
import { hardTargetOn } from '../combat/defence-state.mjs';
import { SIGHT_OPTIONS, sightModifier } from '../rules/sight.mjs';
import { hasTalent, talentsOf, traitSet } from '../rules/talent-query.mjs';

/** What is known about a target, for the automatic Hatred group (name, trait names, text fields of the bio) */
const targetLabels = (actor) => [actor?.name, ...[...(actor?.items ?? [])].filter((i) => i.type === 'trait').map((i) => i.name), ...Object.values(actor?.system?.bio ?? {}).filter((v) => typeof v === 'string')].filter(Boolean);
import { taintedBonus, taintedOffered, taintedPoints } from '../rules/tainted-psyker.mjs';
import { inspiredOn } from '../combat/inspire.mjs';
import { daemonologistBonus, daemonologistOffered } from '../rules/reroll-offers.mjs';
import { effectOnTest, techOf } from '../rules/tactical/haywire.mjs';
import { haywireLevelFor } from '../tactical/haywire-lookup.mjs';
import { L } from '../tactical/texts.mjs';
import { trainingHint } from '../rules/weapon-training.mjs';
import { vivisectionHint } from '../rules/action-offers.mjs';
import { homeworldAttackOptions } from '../rules/homeworld-attack.mjs';
import { namedTalents } from '../rules/test-offers.mjs';
import { killingStrikeState } from '../rules/tactical/killing-strike.mjs';
import { accountOf } from '../combat/action-account.mjs';
import { choiceNote, tacticalModifier } from '../tactical/tactical-modifiers.mjs';
import { meleeRulesMode } from '../melee-mode.mjs';
import { armedStateText, fighterOf, targetArmedState, unarmedAttackMalus } from '../rules/unarmed.mjs';
import { toFormula } from '../rules/formula.mjs';
import { gangingUp, isSuppressing, attackModifiers, resultSummary, summariseModifiers } from '../rules/roll-summary.mjs';

/** The key of a characteristic from its short name or key ("Per", "weaponSkill") */
export function keyOfShort(actor, short) {
    const s = String(short ?? '').toLowerCase();
    return Object.entries(actor?.characteristics ?? {}).find(([k, c]) => k.toLowerCase() === s || String(c.short ?? '').toLowerCase() === s)?.[0] ?? null;
}

export class RollData {
    difficulties = rollDifficulties();
    aims = aimModifiers();
    locations = hitDropdown();
    lasModes = DarkHeresy.combat.las_fire_modes;

    // Chat Controls
    ignoreModifiers = false;
    ignoreDegrees = false;
    ignoreSuccess = false;
    ignoreControls = false;
    ignoreDamage = false;

    sourceActor;
    targetActor;

    maxRange = 0;
    distance = 0;
    rangeName = '';
    rangeBonus = 0;

    combatActionInformation = {};
    actions = {};
    action = '';

    baseTarget = 0;
    baseChar = '';

    isOpposed = false;
    opposedTarget = 0;
    opposedChar = '';
    opposedKey = null;
    baseBonus = 0; // characteristic bonus of the characteristic used (opposed psychic tests)
    opposedBonus = 0;
    opposedSuccess = false;
    opposedDof = 0;
    opposedDos = 0;
    opposedRoll;

    baseAim = 0;
    modifiers = {
        difficulty: 0,
        modifier: 0,
        aim: 0,
    };
    specialModifiers = {};
    modifierTotal = 0;
    hasEyeOfVengeanceAvailable = false;
    eyeOfVengeance = false;

    attackSpecials = [];
    roll;
    render;
    previousRolls = [];
    automatic = false;
    success = false;
    // degrees as shown on the card (tens digit difference); the rules use ruleDos / ruleDof, see rules/degrees.mjs
    dos = 0;
    dof = 0;
    ruleDos = 0;
    ruleDof = 0;

    get showDamage() {
        return this.success || this.isThrown;
    }

    reset() {
        this.automatic = false;
        this.success = false;
        this.opposedSuccess = false;
    }

    nameOverride;
    get name() {
        if(this.nameOverride) return this.nameOverride;

        let actionItem = this.weapon ?? this.power;
        if (actionItem) return actionItem.name;

        return '';
    }

    get effectString() {
        let actionItem = this.weapon ?? this.power;
        if(!actionItem) return '';

        const str = [];

        const ammo = actionItem.items.find((i) => i.isAmmunition);
        if (ammo) {
            str.push(ammo.name)
        }

        const specials = this.attackSpecials.map(s => s.name).join(',')
        if(specials) {
            str.push(specials);
        }

        if(this.hasWeaponModification) {
            const mods = this.weaponModifications.map(m => m.name).join(',');
            if(mods) {
                str.push(mods);
            }
        }
        return str.join(' | ');
    }

    /** The result line of the dialog: what is really calculated (rules/roll-summary.mjs) */
    get summary() {
        return summariseModifiers(this.baseTarget, this.modifiers);
    }

    /** The calculation at the end of the dialog: base, every modifier and the target number that is really rolled against */
    get result() {
        return resultSummary(this.baseTarget, this.modifiers, this.modifierTotal, this.penaltyLines, this.weaponModifiers);
    }

    get modifiedTarget() {
        return this.baseTarget + this.modifierTotal;
    }

    get activeModifiers() {
        const modifiers = {};
        for (const m of Object.keys(this.modifiers)) {
            try {
                const value = Number.parseInt(this.modifiers[m]);
                if (value !== 0) {
                    console.log(`Modifier ${m.toUpperCase()} value ${value}`, value !== 0);
                    modifiers[m.toUpperCase()] = value;
                }
            } catch (err) {
                game.dh.error('Error while calculate roll data modifiers:', err);
            }
        }
        return modifiers;
    }

    hasAttackSpecial(special) {
        return !!this.attackSpecials.find((s) => s.name === special);
    }

    getAttackSpecial(special) {
        return this.attackSpecials.find((s) => s.name === special);
    }

    modifiersToRollData() {
        let formula = '0 ';
        const rollParams = {};
        for (const modifier of Object.keys(this.modifiers)) {
            if (this.modifiers[modifier] !== 0) {
                if (this.modifiers[modifier] >= 0) {
                    formula += ` + @${modifier}`;
                } else {
                    formula += ` - @${modifier}`;
                }
                rollParams[modifier] = Math.abs(this.modifiers[modifier]);
            }
        }
        return {
            formula: formula,
            params: rollParams,
        };
    }

    async calculateTotalModifiers() {
        const rollDetails = this.modifiersToRollData();
        try {
            const roll = new Roll(toFormula(rollDetails.formula), rollDetails.params);
            await roll.evaluate();
            if (roll.total > 60) {
                this.modifierTotal = 60;
            } else if (roll.total < -60) {
                this.modifierTotal = -60;
            } else {
                this.modifierTotal = roll.total;
            }
        } catch (error) {
            this.modifierTotal = 0;
        }
    }
}

export class WeaponRollData extends RollData {
    weapons = [];
    weapon;
    weaponSelect = false;

    weaponModifications = [];
    isCalledShot = false;
    calledShotLocation;
    usesAmmo = false;
    ammoText = '';
    ammoPerShot = 1;
    fireRate = 1;
    ammoUsed = 0;
    weaponModifiers = {};

    /** Targeter: a final penalty of the test is reduced (data: src/data/weapon-mod-effects.yml) */
    async calculateTotalModifiers() {
        // Modifier labels (e.g. "target stunned", "Twin-Linked") are not Roll variables.
        // Use the same numeric sum and cap as the breakdown, including when chat recalculates.
        const result = penaltyBreakdown(this.summary.applied, this.weapon ? effectsOfWeapon(this.weapon) : [],
            { ranged: !!this.weapon?.isRanged, action: this.action, aim: Number(this.modifiers.aim) || 0 });
        this.modifierTotal = result.total;
        this.penaltyLines = result.lines;
    }

    canAim = true;
    isKnockDown = false;
    isFeint = false;
    isDisarm = false;
    isStun = false;
    isThrown = false;
    isSpray = false;
    isLasWeapon = false;
    lasMode = 'Standard';
    /** Unarmed Attack: is the target armed? 'auto' (detected) | 'yes' | 'no' */
    armedChoice = 'auto';
    /** the switch of the dialog for a stunned target (used only when the target itself is not detected as stunned) */
    targetStunnedManual = false;
    /** what the stunned bonus is now: { value, source, text } */
    stunned = { value: 0, source: null, text: '' };
    /** the shot goes into a melee (−20, unless Target Selection): chosen in the dialog */
    intoMelee = false;
    /** Ganging Up (p. 229): 2:1 grants +10 WS, 3:1 or more grants +20; Double Team comes on top of it */
    outnumbering = false;
    reachNote = '';
    combatMasterNote = '';
    /** how well the attacker sees the target (rules/sight.mjs): chosen in the dialog, never guessed */
    visibility = 'none';
    sightOptions = SIGHT_OPTIONS;
    sightNote = '';
    /** Heavy (X): the weapon is braced (a choice of the dialog, only for a ranged weapon); the status as shown in the dialog */
    braced = false;
    heavy = null;
    /** Combat talents (rules/talent-rules.mjs): the boxes the player ticked and the evaluated plan */
    talentSelected = {};
    talentPlan = null;
    tacticalKeys = [];
    trainingNote = '';
    trainingMissing = '';
    remembered = false;
    vivisectionNote = '';
    unnaturalKey = null;
    unnaturalBonus = 0;
    haywireNote = '';
    talentOptions = [];
    talentAttackKeys = [];
    /** Two-weapon combat (rules/combat-talents.mjs): the choices of the dialog and the plan */
    /** the stored second attack of a Two-Weapon Attack while it is rolled (rules/pending-attack.mjs) */
    secondAttack = null;
    twoWeaponChoice = { enabled: false, weaponId: '', action: 'Standard Attack' };
    twoWeaponPlan = null;
    twoWeaponOptions = [];
    twoWeaponActions = [];
    armedState = 'unknown';
    armedText = '';

    constructor() {
        super();
        this.template = 'systems/dark-heresy-2nd/templates/chat/action-roll-chat.hbs';
    }

    hasWeaponModification(special) {
        return !!this.weaponModifications.find((s) => s.name === special);
    }

    getWeaponModification(special) {
        return this.weaponModifications.find((s) => s.name === special);
    }

    async update() {
        if(this.weapon.system.attackBonus) {
            this.modifiers['weapon'] = this.weapon.system.attackBonus;
        }
        // Unarmed Attack: -20 against a target that wields a Melee or Pistol weapon. Never guessed: an unknown state is chosen in the dialog.
        if (this.weapon.isUnarmedAttack) {
            this.armedState = targetArmedState(fighterOf(this.targetActor), { naturalCountsAsArmed: meleeRulesMode() === 'opposed' });
            this.armedText = armedStateText(this.armedState);
            this.modifiers['unarmed vs armed'] = unarmedAttackMalus(this.armedState, this.armedChoice ?? 'auto');
        } else {
            delete this.modifiers['unarmed vs armed'];
        }
        // Combat Master (target): no outnumbering bonus against it (the chosen value stays in the dialog, it just counts for nothing)
        this.combatMasterNote = this.weapon.isMelee && this.targetActor && hasTalent(talentsOf(this.targetActor.items), 'Combat Master') ? 'The target has Combat Master: no outnumbering bonus, Double Team adds nothing.' : '';
        const advantage = this.weapon.isMelee && !this.combatMasterNote ? gangingUp(this.outnumbering) : 0;
        if (advantage) this.modifiers['outnumbering'] = advantage;
        else delete this.modifiers['outnumbering'];
        // Shooting into a melee: −20 (Target Selection removes it). A choice of the dialog, never guessed.
        if (this.weapon.isRanged && this.intoMelee) {
            const m = shootIntoMeleeModifier({ chosen: true, talents: talentsOf(this.sourceActor?.items) });
            if (m.malus) this.modifiers['shooting into melee'] = m.malus;
            else delete this.modifiers['shooting into melee'];
        } else {
            delete this.modifiers['shooting into melee'];
        }
        // Hard Target: after a Run or a Charge, ranged attacks against the target are -20 until its next turn (rules/defence-offers.mjs)
        {
            const m = this.targetActor ? hardTargetModifier({ talents: talentsOf(this.targetActor.items), melee: !!this.weapon.isMelee, ranged: !!this.weapon.isRanged, active: hardTargetOn(this.targetActor) }) : 0;
            if (m) this.modifiers['hard target'] = m;
            else delete this.modifiers['hard target'];
        }
        // Sight: darkness, smoke, the Blind trait; Blind Fighting and Dark-sight lift the penalty (rules/sight.mjs)
        {
            const sight = sightModifier({ choice: this.visibility, melee: !!this.weapon.isMelee, ranged: !!this.weapon.isRanged, talents: talentsOf(this.sourceActor?.items), traits: traitSet(this.sourceActor?.items) });
            if (sight.value) this.modifiers['sight'] = sight.value;
            else delete this.modifiers['sight'];
            this.sightNote = L(sight.note);
            this.sightBlocked = sight.blocked;
        }
        // Target is stunned: +20 for Weapon Skill / Ballistic Skill attacks; one modifier, detected by the condition id of THIS attack's target
        {
            const attackChar = this.action === 'Knock Down' ? 'S' : this.weapon.isRanged ? 'BS' : 'WS';
            const found = applyStunned(this.modifiers, { conditionIds: conditionsOf(this.targetActor).map((c) => c.id), manual: this.targetStunnedManual, attackChar });
            this.stunned = { ...found, text: found.value ? tr('DH2.Stunned.Note') : '' };
        }
        // Size of the target (Table 4-6): +10 / −10 per step from average (4); a line in the dialog
        if (this.targetActor) {
            const m = hitModifierAgainst(this.targetActor.system?.size);
            if (m) this.modifiers['target size'] = m;
            else delete this.modifiers['target size'];
        } else {
            delete this.modifiers['target size'];
        }
        // Weapon Butt: a Low-Tech weapon needs Weapon Training (Low-Tech); without it the general -20 of an untrained weapon applies
        if (this.weapon.isWeaponButt) {
            const training = buttTraining(talentsOf(this.sourceActor?.items));
            if (training.malus) this.modifiers['untrained (Weapon Training Low-Tech)'] = training.malus;
            else delete this.modifiers['untrained (Weapon Training Low-Tech)'];
        } else {
            delete this.modifiers['untrained (Weapon Training Low-Tech)'];
        }
        // Heavy (X): a weapon that needs more Strength Bonus than the wielder has now gives -20 (calculated now, never stored)
        this.heavy = weaponStatus(this.sourceActor, this.weapon, { braced: this.braced });
        if (this.heavy.penalty) this.modifiers['heavy'] = this.heavy.penalty;
        else delete this.modifiers['heavy'];
        this.heavyText = statusText(this.heavy);
        // craftsmanship of a melee weapon: WS -10 / +5 / +10 (rules/quality-effects.mjs; derived, never stored)
        const qualityWs = weaponSkillModifier(this.weapon);
        if (qualityWs) this.modifiers['craftsmanship'] = qualityWs;
        else delete this.modifiers['craftsmanship'];
        this.canAim = this.action !== 'All Out Attack';
        this.isLasWeapon = this.weapon.system.type === 'Las';
        this.isSpray = this.hasAttackSpecial('Spray');
        this.isStun = this.action === 'Stun';
        this.isFeint = this.action === 'Feint';
        this.isKnockDown = this.action === 'Knock Down';
        this.isDisarm = this.action === 'Disarm';

        this.ignoreModifiers = this.isSpray;
        this.ignoreDegrees = this.isSpray;
        this.ignoreSuccess = this.isSpray;
        this.ignoreControls = this.isFeint || this.isStun || this.isKnockDown || this.isDisarm;
        this.ignoreDamage = this.isStun || this.isFeint || this.isKnockDown || this.isDisarm;
        this.isThrown = this.weapon.isThrown;

        this.isOpposed = this.isKnockDown || this.isFeint || this.isDisarm;
        if(this.isOpposed && this.targetActor) {
            if(this.isFeint || this.isDisarm) {
                this.opposedTarget = this.targetActor?.characteristics?.weaponSkill?.total ?? 0;
                this.opposedChar = 'WS';
                this.opposedKey = 'weaponSkill';
            } else if (this.isKnockDown) {
                this.opposedTarget = this.targetActor?.characteristics?.strength?.total ?? 0;
                this.opposedChar = 'S';
                this.opposedKey = 'strength';
            }
        }

        this.evaluateTalents();
        this.evaluateTactical();
        this.evaluateTwoWeapon();
        await updateWeaponModifiers(this);
        await updateAttackSpecials(this);
        updateAvailableCombatActions(this);
        calculateCombatActionModifier(this);
        if (this.weapon.usesAmmo) {
            this.usesAmmo = true;
            calculateAmmoInformation(this);
        } else {
            this.usesAmmo = false;
        }
        await calculateWeaponRange(this);
        this.updateBaseTarget();
    }

    /** Two-Weapon Wielder: a free second attack with another wielded weapon (the section of the dialog, the penalty on both attacks) */
    evaluateTwoWeapon() {
        const actor = this.sourceActor;
        delete this.modifiers['two-weapon'];
        this.twoWeaponPlan = null;
        this.twoWeaponOptions = [];
        // the second attack: only the penalty of the first one, no further choice
        if (this.secondAttack) {
            if (this.secondAttack.followUp) {
                // Counter Attack / Devastating Assault: its own line, the manual choices of the first attack carry over once (initialize)
                delete this.modifiers[this.secondAttack.label.toLowerCase()];
                if (this.secondAttack.penalty) this.modifiers[this.secondAttack.label.toLowerCase()] = this.secondAttack.penalty;
                return;
            }
            if (this.secondAttack.penalty) this.modifiers['two-weapon'] = this.secondAttack.penalty;
            // Double Tap: the first ranged attack hit this same target
            const tap = doubleTapModifier({ record: this.secondAttack.doubleTap, ranged: !!this.weapon?.isRanged, targetUuid: this.targetTokenUuid ?? null });
            if (tap) this.modifiers['double tap'] = tap;
            else delete this.modifiers['double tap'];
            return;
        }
        if (!actor || !this.weapon || this.weapon.isUnarmedAttack || this.weapon.isWeaponButt || this.weapon.isLuminen) return;
        const talents = talentsOf(actor.items);
        if (!hasTalent(talents, 'Two-Weapon Wielder')) return;
        const describe = describeWeapon;
        const primary = describe(this.weapon);
        // Primary Hand / Off Hand of the Combat tab: the second weapon is the one in the other hand. Without any hand chosen, the other equipped weapons are offered (older characters).
        const hands = handsOfActor(actor, SYSTEM_ID);
        const handsChosen = !!(hands.stored.primary || hands.stored.off);
        const partner = otherHand(hands, this.weapon.id);
        const others = handsChosen ? (partner ? [actor.items.get(partner)].filter(Boolean) : []) : actor.items.filter((i) => i.type === 'weapon' && i.system?.equipped && i.id !== this.weapon.id);
        this.twoWeaponOptions = others.map((w) => {
            const status = twoWeaponStatus(primary, describe(w), talents);
            return { id: w.id, name: w.name, allowed: status.allowed, reason: status.reasons.join(', '), selected: w.id === this.twoWeaponChoice.weaponId };
        });
        if (!this.twoWeaponOptions.length) return;
        if (!this.twoWeaponOptions.some((o) => o.id === this.twoWeaponChoice.weaponId)) this.twoWeaponChoice.weaponId = (this.twoWeaponOptions.find((o) => o.allowed) ?? this.twoWeaponOptions[0]).id;
        for (const o of this.twoWeaponOptions) o.selected = o.id === this.twoWeaponChoice.weaponId;
        const second = others.find((w) => w.id === this.twoWeaponChoice.weaponId);
        const secondary = describe(second);
        // the actions of the second weapon: Half Action attacks that this weapon and the character can do
        this.twoWeaponActions = TWO_WEAPON_ACTIONS.filter((name) => {
            const info = allCombatActions().find((a) => a.name === name);
            if (!info || !info.subtype.includes(secondary.isRanged ? 'Ranged' : 'Melee')) return false;
            if (secondary.isRanged && ((name === 'Semi-Auto Burst' && (second.system.rateOfFire?.burst ?? 0) <= 0) || (name === 'Full Auto Burst' && (second.system.rateOfFire?.full ?? 0) <= 0))) return false;
            return actionAvailability(name, { talents, specials: secondary.specials, gating: talentGatingEnabled() }).ok;
        });
        if (!this.twoWeaponActions.includes(this.twoWeaponChoice.action)) this.twoWeaponChoice.action = this.twoWeaponActions[0] ?? 'Standard Attack';
        this.twoWeaponPlan = twoWeaponPlan({ primary, secondary, talents, choice: { enabled: this.twoWeaponChoice.enabled, primaryAction: this.action, secondaryAction: this.twoWeaponChoice.action } });
        // both attack rolls carry the two-weapon penalty
        if (this.twoWeaponPlan.enabled && this.twoWeaponPlan.allowed && this.twoWeaponPlan.penalty) this.modifiers['two-weapon'] = this.twoWeaponPlan.penalty;
    }

    /** The combat talents of the character for this weapon, action and target (the named boxes of the dialog and what they do) */
    /** Killing Strike: in a combat it is declared once at the start of the turn (1 Fate) and then covers every own melee attack of the round (rules/tactical/killing-strike.mjs) */
    applyKillingStrike(actor) {
        const plan = this.talentPlan;
        const option = plan?.options.find((o) => o.tick === 'killing-strike');
        const combat = game.combat;
        if (!option || !combat?.started) return;
        const combatant = combat.combatants.find((c) => c.actorId === actor.id && c.id === combat.combatant?.id);
        if (!combatant) return;
        const state = killingStrikeState({ flagRound: combatant.getFlag(SYSTEM_ID, 'killingStrike') ?? null, round: combat.round, inCombat: true, actionsBooked: accountOf(combatant).log.length });
        if (state.active) {
            Object.assign(option, { checked: true, auto: true, label: L('Killing Strike is active this round: the melee attack cannot be avoided (no further Fate Point)') });
            plan.fate.declare = plan.fate.declare.filter((u) => u.id !== 'killing-strike');
            if (!plan.applied.some((a) => a.id === 'killing-strike')) plan.applied.push({ id: 'killing-strike', talent: 'Killing Strike', group: '', source: 'PG 129 CB' });
            plan.effects.unavoidable = true;
        } else if (!state.canStart) {
            Object.assign(option, { checked: false, disabled: state.reason });
            plan.fate.declare = plan.fate.declare.filter((u) => u.id !== 'killing-strike');
            plan.applied = plan.applied.filter((a) => a.id !== 'killing-strike');
            plan.effects.unavoidable = plan.applied.some((a) => a.id === 'inescapable-attack') ? plan.effects.unavoidable : false;
        }
    }

    evaluateTalents() {
        const actor = this.sourceActor;
        if (!actor || !this.weapon) return;
        const bonusOf = (key) => actor.characteristics?.[key]?.bonus ?? 0;
        this.talentPlan = evaluateTalentRules({
            talents: talentsOf(actor.items),
            weapon: { isMelee: !!this.weapon.isMelee, isRanged: !!this.weapon.isRanged, type: this.weapon.system?.type },
            action: this.action,
            target: this.targetActor && !isSuppressing(this.action) ? { traits: traitSet(this.targetActor.items), labels: targetLabels(this.targetActor) } : null,
            targetCombatMaster: !!this.targetActor && hasTalent(talentsOf(this.targetActor.items), 'Combat Master'),
            bonuses: { weaponSkill: bonusOf('weaponSkill'), intelligence: bonusOf('intelligence'), willpower: bonusOf('willpower') },
            selected: this.talentSelected,
            fate: Number(actor.system?.fate?.value ?? 0),
        });
        this.applyKillingStrike(actor);
        const training = trainingHint({ talents: talentsOf(actor.items), weapon: { type: this.weapon.system?.type, class: this.weapon.system?.class, name: this.weapon.name, unarmed: !!this.weapon.isUnarmedAttack } });
        this.suppressionTraining = isSuppressing(this.action) && training?.missing?.length ? (training.intuition ? -10 : -20) : 0;
        this.trainingNote = this.suppressionTraining
            ? `Weapon Training: ${this.suppressionTraining} included once in Suppressing Fire.`
            : L(training?.text ?? '');
        this.trainingMissing = (training?.missing ?? []).map((m) => m.replace(/^(Exotic )?Weapon Training \(|\)$/g, '')).join(', ');
        this.vivisectionNote = vivisectionHint({ named: namedTalents(actor.items), calledShot: !!this.isCalledShot, melee: !!this.weapon.isMelee, ranged: !!this.weapon.isRanged });
        // home world bonus of the attack (Hrax: A Keen Blade): an option the player ticks, listed with the talents
        const origin = homeworldAttackOptions({ bio: actor.system?.bio, weapon: { isMelee: !!this.weapon.isMelee }, selected: this.talentSelected });
        this.talentPlan.options.push(...origin.options);
        Object.assign(this.talentPlan.effects.attack, origin.attack);
        this.talentOptions = this.talentPlan.options;
        for (const key of this.talentAttackKeys) delete this.modifiers[key];
        this.talentAttackKeys = [];
        for (const [label, value] of Object.entries(this.talentPlan.effects.attack)) {
            const key = `talent: ${label}`;
            this.modifiers[key] = value;
            this.talentAttackKeys.push(key);
        }
    }

    /** Interaction Attack (Hinder) and Analysis (Weak Point) change the WS/BS attack of the dialog and of the roll alike (tactical/tactical-modifiers.mjs) */
    /** A Haywire field at the attacker: technology weapons suffer the malus once (rules/tactical/haywire.mjs); an unknown weapon only gets a line */
    evaluateHaywire() {
        this.haywireNote = '';
        const level = haywireLevelFor(this.sourceActor, this.sourceTokenUuid ?? null);
        const tech = techOf({ kind: 'weapon', type: this.weapon.system?.type, qualities: Object.values(this.weapon.system?.special ?? {}).map((q) => q?.name ?? q?.label ?? ''), override: this.weapon.getFlag?.(SYSTEM_ID, 'haywire') ?? null });
        const r = effectOnTest(level, this.weapon.isMelee && !this.weapon.isUnarmedAttack && tech === 'unknown' ? 'unknown' : tech);
        this.haywireNote = L(r.note);
        if (r.modifier) { this.modifiers['haywire'] = r.modifier; this.tacticalKeys.push('haywire'); }
    }

    evaluateTactical() {
        for (const key of this.tacticalKeys) delete this.modifiers[key];
        this.tacticalKeys = [];
        if (!this.weapon || !this.sourceActor) return;
        this.evaluateHaywire();
        if (inspiredOn(this.sourceActor)) { this.modifiers['inspired'] = 10; this.tacticalKeys.push('inspired'); }
        const m = tacticalModifier('attack', { actor: this.sourceActor, tokenUuid: this.sourceTokenUuid ?? null }, { actor: this.targetActor, tokenUuid: this.targetTokenUuid ?? null, area: isSuppressing(this.action) });
        const key = m.needsChoice ? `tactical: ${choiceNote(m)}` : m.applied ? `tactical: ${m.label}` : null;
        if (!key) return;
        this.modifiers[key] = m.value;
        this.tacticalKeys.push(key);
    }

    initialize() {
        this.baseTarget = 0;
        this.modifiers['attack'] = 0;
        this.modifiers['difficulty'] = 0;
        // an Aim action taken before (HUD): its bonus is pre-filled and used up with the attack
        this.modifiers['aim'] = storedAim(this.sourceActor?.getFlag?.(SYSTEM_ID, AIM_FLAG));
        this.modifiers['modifier'] = 0;
        // what rarely changes in a fight (visibility, difficulty, free modifier) is taken over from the last attack of this character in this combat
        const remembered = recallAttack(this.sourceActor);
        this.remembered = !!remembered;
        if (remembered) {
            this.visibility = remembered.visibility;
            this.modifiers['difficulty'] = remembered.difficulty;
            this.modifiers['modifier'] = remembered.modifier;
        }
        // Devastating Assault: the manual choices of the first All Out Attack carry over
        if (this.secondAttack?.manual) Object.assign(this.modifiers, this.secondAttack.manual);

        // update() already derives target size via hitModifierAgainst. Never add a second key.

        // Talents
        if(this.sourceActor.hasTalent('Eye of Vengeance') && this.sourceActor.system.fate.value > 0) {
            this.hasEyeOfVengeanceAvailable = true;
        }

        this.weaponSelect = this.weapons.length > 1;
        this.weapon = this.weapons[0];
        this.weapon.isSelected = true;
    }

    selectWeapon(weaponName) {
        // Unselect All
        this.weapons.filter((weapon) => weapon.id !== weaponName).forEach((weapon) => (weapon.isSelected = false));
        this.weapon = this.weapons.find((weapon) => weapon.id === weaponName);
        this.weapon.isSelected = true;
    }

    updateBaseTarget() {
        if (this.weapon.isRanged) {
            this.baseTarget = this.sourceActor?.characteristics?.ballisticSkill?.total ?? 0;
            this.baseChar = 'BS';
        } else {
            this.baseTarget = this.sourceActor?.characteristics?.weaponSkill?.total ?? 0;
            this.baseChar = 'WS';
        }

        if (this.action === 'Knock Down') {
            this.baseTarget = this.sourceActor?.characteristics?.strength?.total ?? 0;
            this.baseChar = 'S';
        }
    }

    /** Project one attack without changing form fields, spending Aim or selecting a weapon. */
    async attackPreview() {
        const view = Object.assign(Object.create(Object.getPrototypeOf(this)), this, {
            modifiers: { ...this.modifiers }, specialModifiers: {}, weaponModifiers: {},
        });
        if (view.action === 'All Out Attack') view.modifiers.aim = 0;
        // Attack specials reset specialModifiers. Add ammunition afterwards so it survives.
        await calculateAttackSpecialAttackBonuses(view);
        await calculateAmmoAttackBonuses(isSuppressing(view.action) ? { ...view, targetActor: null } : view);
        await calculateWeaponModifiersAttackBonuses(view);
        view.modifiers = attackModifiers(view);
        await view.calculateTotalModifiers();
        return view;
    }

    async finalize() {
        const view = await this.attackPreview();
        if (this.sourceActor?.getFlag?.(SYSTEM_ID, AIM_FLAG)) await this.sourceActor.unsetFlag(SYSTEM_ID, AIM_FLAG);
        this.modifiers = view.modifiers;
        this.specialModifiers = view.specialModifiers;
        this.weaponModifiers = view.weaponModifiers;
        this.modifierTotal = view.modifierTotal;
        this.penaltyLines = view.penaltyLines;
        this.weapon.isSelected = false;
    }
}

export class PsychicRollData extends RollData {
    psychicPowers = [];
    power;
    powerSelect = false;
    hasFocus = false;

    hasDamage = false;

    maxPr = 0;
    pr = 0;
    /** Warp Conduit (rules/warp-conduit.mjs): the talent is there, the player wants it, the d5 that was rolled */
    hasConduit = false;
    useConduit = false;
    /** Daemonologist (rules/reroll-offers.mjs): offered while the target is a Daemon; on by default */
    offerDaemonologist = false;
    useDaemonologist = true;
    conduitRoll = null;
    /** Tainted Psyker (rules/tainted-psyker.mjs): the field is offered with the talent; the points give +10 each on the test and +5 each on the Phenomena roll */
    offerTainted = false;
    taintedPoints = 0;
    /** Pushing information for the dialog (rules/psychic-push.mjs) */
    push = null;

    constructor() {
        super();
        this.template = 'systems/dark-heresy-2nd/templates/chat/action-roll-chat.hbs';
    }

    initialize() {
        this.baseTarget = 0;
        this.modifiers['bonus'] = 0;
        this.modifiers['difficulty'] = 0;
        this.modifiers['modifier'] = 0;
        this.pr = this.availableRating();
        this.hasConduit = hasConduitTalent((this.sourceActor.items ?? []).map((i) => i.name));
        this.hasFocus = !!this.sourceActor.psy.hasFocus || ownsPsyFocus((this.sourceActor.items ?? []).map((i) => i.name));

        this.powerSelect = this.psychicPowers.length > 1;
        this.power = this.psychicPowers[0];
        this.power.isSelected = true;
        this.hasDamage = this.power.system.subtype.includes('Attack') && !isUnconfirmed(this.power);
    }

    /** Psy rating that is still free: the rating minus the powers that are sustained */
    availableRating() {
        const psy = this.sourceActor.psy;
        return Math.max(0, psy.currentRating ?? (psy.rating ?? 0) - (psy.sustained ?? 0));
    }

    selectPower(powerName) {
        this.psychicPowers.filter((power) => power.id !== powerName).forEach((power) => (power.isSelected = false));
        this.power = this.psychicPowers.find((power) => power.id === powerName);
        this.power.isSelected = true;
    }

    async update() {
        const psy = this.sourceActor.psy;
        this.push = pushStatus({ pr: this.pr, available: this.availableRating(), baseRating: psy.rating, psyClass: psy.class });
        // Warp Conduit: the d5 raises the rating that is USED (effect, push level, Phenomena) but is no extra difficulty: the penalty comes from the CHOSEN rating only
        this.modifiers['bonus'] = ratingBonus({ available: this.availableRating(), used: this.pr, d5: this.conduitRoll });
        this.modifiers['focus'] = this.hasFocus ? 10 : 0;
        // Daemonologist: the first targeted token is a Daemon (the tick is shown only then)
        const daemonTarget = [...(game.user?.targets ?? [])].some((t) => [...(t.actor?.items ?? [])].some((i) => i.type === 'trait' && /^daemonic\b/i.test(i.name)));
        const talents = talentsOf(this.sourceActor.items ?? []);
        this.offerDaemonologist = daemonologistOffered({ talents, daemonTarget });
        this.modifiers['daemonologist'] = daemonologistBonus({ talents, daemonTarget, use: this.useDaemonologist });
        this.offerTainted = taintedOffered({ talents });
        this.taintedPoints = taintedPoints({ talents, points: this.taintedPoints, psyRating: psy.rating });
        this.modifiers['tainted'] = taintedBonus(this.taintedPoints);
        this.modifiers['power'] = this.power.system.target.bonus ?? 0;
        this.hasDamage = this.power.system.subtype.includes('Attack') && !isUnconfirmed(this.power);
        await updateAttackSpecials(this);
        this.updateBaseTarget();
        await calculatePsychicPowerRange(this);
    }

    updateBaseTarget() {
        const target = this.power.system.target;
        if(!target) return;

        if(target.useSkill) {
            const skill = target.skill;
            const actorSkill = this.sourceActor.getSkillFuzzy(skill);
            this.baseTarget = actorSkill.current;
            this.baseChar = actorSkill.label;
            this.baseBonus = this.sourceActor.skillBonus(actorSkill);
            this.unnaturalKey = keyOfShort(this.sourceActor, actorSkill.characteristic || actorSkill.characteristics?.[0]);
        } else {
            const characteristic = target.characteristic;
            const actorCharacteristic = this.sourceActor.getCharacteristicFuzzy(characteristic);
            this.baseTarget = actorCharacteristic.total;
            this.baseChar = actorCharacteristic.short;
            this.baseBonus = actorCharacteristic.bonus ?? Math.floor(actorCharacteristic.total / 10);
            this.unnaturalKey = keyOfShort(this.sourceActor, actorCharacteristic.short);
        }

        if(target.isOpposed && this.targetActor) {
            this.isOpposed = true;

            if(target.useOpposedSkill) {
                const skill = target.opposedSkill;
                const actorSkill = this.targetActor.getSkillFuzzy(skill);
                this.opposedTarget = actorSkill.current;
                this.opposedChar = actorSkill.label;
                this.opposedBonus = this.targetActor.skillBonus(actorSkill);
                this.opposedKey = keyOfShort(this.targetActor, actorSkill.characteristic || actorSkill.characteristics?.[0]);
            } else {
                const characteristic = target.opposed;
                const actorCharacteristic = this.targetActor.getCharacteristicFuzzy(characteristic);
                this.opposedTarget = actorCharacteristic.total;
                this.opposedChar = actorCharacteristic.short;
                this.opposedBonus = actorCharacteristic.bonus ?? Math.floor(actorCharacteristic.total / 10);
                this.opposedKey = keyOfShort(this.targetActor, actorCharacteristic.short);
            }
        }
    }

    async finalize() {
        await calculateAttackSpecialAttackBonuses(this);
        this.modifiers = { ...this.modifiers, ...this.specialModifiers };
        await this.calculateTotalModifiers();
    }
}
