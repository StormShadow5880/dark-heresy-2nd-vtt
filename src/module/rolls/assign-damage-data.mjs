import { assignFlag } from '../actions/damage-undo.mjs';
import { hitDropdown } from '../rules/hit-locations.mjs';
import { criticalEntryId, getCriticalDamage } from '../rules/critical-damage.mjs';
import { unarmedFatigue } from '../rules/unarmed.mjs';
import { damageTypeDropdown } from '../rules/damage-type.mjs';

export class AssignDamageData {
    locations = hitDropdown();
    actor;
    hit;
    damageType = damageTypeDropdown();
    ignoreArmour = false;

    armour = 0;
    tb = 0;
    usableArmour = 0;
    reduction = 0;
    reducedDamage = 0;
    criticalBeforeGrit = 0;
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
    }

    async finalize() {
        let totalDamage = Number.parseInt(this.hit.totalDamage);
        let totalPenetration = Number.parseInt(this.hit.totalPenetration);

        // Reduce Armour by Penetration
        let usableArmour = this.armour;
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
        // We have damage to process
        if(reducedDamage > 0) {
            // No Wounds Available
            if(this.actor.system.wounds.value <= 0) {
                // All applied as critical
                this.hasCriticalDamage = true;
                this.criticalDamageTaken = reducedDamage;
            } else {
                //Reduce Wounds First
                if(this.actor.system.wounds.value >= reducedDamage) {
                    // Only Wound Damage
                    this.damageTaken = reducedDamage;
                } else {
                    // Wound and Critical
                    this.damageTaken = this.actor.system.wounds.value;
                    this.hasCriticalDamage = true;
                    this.criticalDamageTaken = reducedDamage - this.damageTaken;
                }
            }
        }

        this.criticalBeforeGrit = this.criticalDamageTaken;
        if(this.criticalDamageTaken > 0) {

            // Handle True Grit Talent
            if(this.actor.hasTalent?.('True Grit')) {
                // Reduces by Toughness Bonus to minimum of 1
                this.criticalDamageTaken = this.criticalDamageTaken - this.tb < 1 ? 1 : this.criticalDamageTaken - this.tb;
            }

            const level = this.actor.system.wounds.critical + this.criticalDamageTaken;
            this.criticalEffect = getCriticalDamage(this.hit.damageType, this.hit.location, level);
            this.criticalId = criticalEntryId(this.hit.damageType, this.hit.location, level);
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
