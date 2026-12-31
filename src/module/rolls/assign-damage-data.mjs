import { armourAgainstWarpWeapons } from '../rules/trait-damage.mjs';
import { assignFlag } from '../actions/damage-undo.mjs';
import { hitDropdown } from '../rules/hit-locations.mjs';
import { criticalEntryId, getCriticalDamage } from '../rules/critical-damage.mjs';
import { unarmedFatigue } from '../rules/unarmed.mjs';
import { daemonicToughness, nightmareIgnores, traitLevel } from '../rules/tactical/daemonic.mjs';
import { damageTypeDropdown } from '../rules/damage-type.mjs';
import { resolveCritical, roleOfActor, DEFAULT_SETTINGS } from '../rules/npc-critical.mjs';

/** Settings of the critical house rules: read lazily (the data object also runs without Foundry in tests) */
async function critSettings() {
    try { return (await import('../combat/death-service.mjs')).critSettings(); } catch { return DEFAULT_SETTINGS; }
}

export class AssignDamageData {
    locations = hitDropdown();
    actor;
    /** uuid of the token that was struck (when known): several tokens of one linked actor are told apart by it */
    tokenUuid = null;
    hit;
    damageType = damageTypeDropdown();
    ignoreArmour = false;
    /** Warp Weapons: the worn armour is warp-protected, so it counts after all (a choice of the dialog) */
    warpProtected = false;

    armour = 0;
    tb = 0;
    usableArmour = 0;
    reduction = 0;
    reducedDamage = 0;
    criticalBeforeGrit = 0;
    role = null;
    trueGrit = { applied: false, source: null, reduction: 0 };
    troopDeath = false;
    criticalTotalAfter = 0;
    woundsBefore = 0;

    hasFatigueDamage = false;
    fatigueTaken = 0;
    fatigueNote = '';
    directDamage = 0;

    hasDamage = false;
    damageTaken = 0;
    hasCriticalDamage = false;
    criticalDamageTaken = 0;
    criticalEffect = '';
    criticalId = null;

    constructor(actor, hit) {
        this.actor = actor;
        this.hit = hit;
    }

    async update() {
        this.armour = 0;
        this.tb = 0;
        const location = this.hit?.location;
        if(location) {
            for(const [name, locationArmour] of Object.entries(this.actor.system.armour ?? {})) {
                if(location.replace(/\s/g, "").toUpperCase() === name.toUpperCase()) {
                    this.armour = locationArmour.value;
                    this.tb = locationArmour.toughnessBonus;
                }
            }
        }
        this.tbBase = this.tb;
        this.applyDaemonic();
    }

    /** Daemonic (X): Toughness Bonus +X against everything except Force, psychic, holy and Daemonic attacks (rules/tactical/daemonic.mjs); Unnatural is already in `tb` */
    applyDaemonic() {
        this.daemonicNote = '';
        const traits = [...(this.actor?.items ?? [])].filter((i) => i.type === 'trait').map((i) => ({ name: i.name, level: i.system?.level }));
        const x = traitLevel(traits, 'Daemonic');
        if (!x) return;
        const r = daemonicToughness({ tb: this.tb, x, negated: !!this.hit?.negatesDaemonic });
        this.tb = r.tb;
        this.daemonicNote = r.note + (this.hit?.negatesDaemonic && this.hit?.negatesDaemonicReason ? ` (${this.hit.negatesDaemonicReason})` : '');
    }

    async finalize() {
        let totalDamage = Number.parseInt(this.hit.totalDamage);
        let totalPenetration = Number.parseInt(this.hit.totalPenetration);

        // Reduce Armour by Penetration
        let usableArmour = armourAgainstWarpWeapons({ armour: this.armour, warpWeapon: !!this.hit?.warpWeapon, warpProtected: this.warpProtected });
        usableArmour = usableArmour - totalPenetration;
        if (usableArmour < 0) {
            usableArmour = 0;
        }
        if (this.ignoreArmour) {
            usableArmour = 0;
        }

        const reduction = usableArmour + this.tb;
        this.usableArmour = usableArmour;
        this.reduction = reduction;
        // direct damage (Instrument of His Will) ignores armour and Toughness Bonus: it comes on top of the reduced damage
        this.directDamage = Number(this.hit.directDamage) || 0;
        const reducedDamage = this.directDamage > 0 ? Math.max(0, totalDamage - reduction) + this.directDamage : totalDamage - reduction;
        this.reducedDamage = Math.max(0, reducedDamage);
        this.woundsBefore = this.actor.system.wounds.value;
        // The critical step (rules/npc-critical.mjs, ONE rule for the damage, the sheet and the Tactica): wounds first, the rest is critical damage;
        // True Grit (talent, or the Master house rule) reduces only the NEW critical damage, once; a Troop dies from any real critical damage
        this.role = roleOfActor(this.actor);
        const step = resolveCritical({
            role: this.role,
            hasTalent: !!this.actor.hasTalent?.('True Grit'),
            settings: await critSettings(),
            toughnessBonus: this.tbBase ?? this.tb,
            woundsBefore: this.actor.system.wounds.value,
            reducedDamage: this.reducedDamage,
            criticalBefore: this.actor.system.wounds.critical,
        });
        this.damageTaken = step.woundsTaken;
        this.criticalBeforeGrit = step.criticalRaw;
        this.criticalDamageTaken = step.criticalApplied;
        this.hasCriticalDamage = step.criticalRaw > 0;
        this.trueGrit = step.trueGrit;
        this.troopDeath = step.troopDeath;
        this.criticalTotalAfter = step.criticalTotal;
        // a Troop dies at once: no critical table, no injury
        if (step.criticalRaw > 0 && !step.troopDeath) {
            this.criticalEffect = getCriticalDamage(this.hit.damageType, this.hit.location, step.criticalTotal);
            this.criticalId = criticalEntryId(this.hit.damageType, this.hit.location, step.criticalTotal);
            // Stuff of Nightmares: no structured consequence (Blood Loss, Stunning, Fatigue) is offered; the text and the critical damage stay
            const traits = [...(this.actor?.items ?? [])].filter((i) => i.type === 'trait').map((i) => ({ name: i.name, level: i.system?.level }));
            const n = nightmareIgnores({ traits, forceWeapon: false, psychic: false, sanctified: false });
            const negated = !!this.hit?.negatesNightmare;
            this.nightmareNote = n.note && !negated ? n.note : (n.note && negated ? 'Stuff of Nightmares does not protect against this attack (Force weapon, psychic power or holy attack).' : '');
            if (n.ignores && !negated) this.criticalId = null;
        }

        if(this.hit.totalFatigue > 0) {
            this.hasFatigueDamage = true;
            this.fatigueTaken = this.hit.totalFatigue;
        }

        // Unarmed Attack: the damage AFTER the reductions decides (at least the Toughness Bonus of the target); it counts once per hit
        if (this.hit.conditionalFatigue > 0) {
            const tb = this.tb || (this.actor.characteristics?.toughness?.bonus ?? 0);
            const extra = unarmedFatigue(this.reducedDamage, tb) * this.hit.conditionalFatigue;
            if (extra > 0) {
                this.hasFatigueDamage = true;
                this.fatigueTaken += extra;
                this.fatigueNote = `Unarmed Attack: ${this.reducedDamage} damage after the reductions, Toughness Bonus ${tb}: +${extra} Fatigue`;
            } else {
                this.fatigueNote = `Unarmed Attack: ${this.reducedDamage} damage after the reductions is below the Toughness Bonus ${tb}: no Fatigue`;
            }
        }

        if(this.damageTaken > 0){
            this.hasDamage = true;
        }
    }

    /** Writes the calculated damage to the actor (no chat message) */
    async apply() {
        await this.actor.update({
            system: {
                wounds: {
                    value: this.actor.system.wounds.value - this.damageTaken,
                    critical: this.actor.system.wounds.critical + this.criticalDamageTaken,
                },
                fatigue: {
                    value: this.actor.system.fatigue.value + this.fatigueTaken
                }
            }
        });
    }

    async performActionAndSendToChat() {
        // Assign Damage
        const criticalBefore = Number(this.actor.system.wounds.critical) || 0;
        const dies = this.actor.type === 'npc' && (this.troopDeath || (this.criticalDamageTaken > 0 && criticalBefore < 10 && this.criticalTotalAfter >= 10));
        this.actor = await this.actor.update({
            system: {
                wounds: {
                    value: this.actor.system.wounds.value - this.damageTaken,
                    critical: this.actor.system.wounds.critical + this.criticalDamageTaken,
                },
                fatigue: {
                    value: this.actor.system.fatigue.value + this.fatigueTaken
                }
            }
        });
        game.dh.log('performActionAndSendToChat', this)
        // a hit of the damage tool that kills an enemy writes the death record of its token (the event id lets the card's Undo take it back)
        if (dies) {
            try {
                const death = await import('../combat/death-service.mjs');
                const tok = death.tokenOf(this.actor, this.tokenUuid);
                if (!tok && death.deathAutoOn()) ui.notifications?.warn(`${this.actor.name} is dead, but the token could not be told apart (several tokens of one actor): mark the death by hand (token HUD).`);
                this.deathEvent = { tokenUuid: tok?.uuid ?? null, eventId: `assign:${foundry.utils.randomID(12)}` };
                if (death.deathAutoOn() && tok) await death.recordDeath({ ...this.deathEvent, role: this.role, hitLocation: this.hit?.location ?? null, damageRaw: this.hit?.totalDamage ?? null, damageAfterReduction: this.reducedDamage, woundsBefore: this.woundsBefore, criticalDamageBefore: criticalBefore, criticalDamageRaw: this.criticalBeforeGrit, criticalDamageApplied: this.criticalDamageTaken, criticalDamageTotal: this.criticalTotalAfter, trueGritApplied: this.trueGrit.applied, deathTrigger: this.troopDeath ? 'troopCritical' : 'criticalTotal', damageType: this.hit?.damageType ?? null, weaponName: this.hit?.weaponName ?? null, resolution: 'automatic' });
            } catch (e) { console.warn('Dark Heresy 2e | death record', e); }
        }

        const html = await foundry.applications.handlebars.renderTemplate('systems/dark-heresy-2nd/templates/chat/assign-damage-chat.hbs', this);
        let chatData = {
            author: game.user.id,
            rollMode: game.settings.get('core', 'rollMode'),
            content: html,
            style: CONST.CHAT_MESSAGE_STYLES.OTHER,
            // the change of this hit: the card offers Undo (actions/damage-undo.mjs)
            flags: assignFlag(this.actor, this),
        };
        if (['gmroll', 'blindroll'].includes(chatData.rollMode)) {
            chatData.whisper = ChatMessage.getWhisperRecipients('GM');
        } else if (chatData.rollMode === 'selfroll') {
            chatData.whisper = [game.user];
        }
        ChatMessage.create(chatData);
    }
}
