import { isContainer } from '../rules/containers.mjs';
import { isStowedItem } from '../combat/container-state.mjs';
import { effectsOfWeapon, scaled } from '../rules/weapon-mod-model.mjs';
import { conditionOf } from '../rules/loot/condition.mjs';
import { DarkHeresyItemContainer } from './item-container.mjs';
import { specialName as forceSpecialName } from '../rules/force-weapon.mjs';

export class DarkHeresyItem extends DarkHeresyItemContainer {
    /** An item in an own container cannot be equipped or switched on: it has to be taken out first */
    async _preUpdate(changes, options, user) {
        const allowed = await super._preUpdate?.(changes, options, user);
        if (allowed === false) return false;
        const equips = foundry.utils.getProperty(changes, 'system.equipped') === true;
        const stowing = foundry.utils.getProperty(changes, 'system.backpack.stowedIn');
        if (equips && !stowing && this.parent?.documentName === 'Actor' && isStowedItem(this)) {
            ui.notifications?.warn(game.i18n.format('DH2.Container.StowedBlock', { name: this.name }));
            return false;
        }
    }

    /** A backpack / combat vest on a character is not removed by accident: a player has to confirm the final removal (the GM and transfers are not asked) */
    async _preDelete(options, user) {
        const allowed = await super._preDelete?.(options, user);
        if (allowed === false) return false;
        if (this.parent?.documentName === 'Actor' && isContainer(this) && !user.isGM && !options?.dhForce) {
            const ok = await foundry.applications.api.DialogV2.confirm({
                window: { title: game.i18n.localize('DH2.Container.DeleteTitle') },
                content: `<p>${game.i18n.format('DH2.Container.DeleteConfirm', { name: foundry.utils.escapeHTML(this.name) })}</p>`,
                yes: { label: game.i18n.localize('DH2.Container.DeleteYes') },
                no: { label: game.i18n.localize('DH2.Container.DeleteNo'), default: true },
                rejectClose: false,
            });
            if (!ok) return false;
        }
    }

    get totalWeight() {
        // a stack of identical pieces weighs its quantity times (nested items such as modifications are counted once)
        const quantity = Number.isInteger(this.system.quantity) && this.system.quantity > 0 ? this.system.quantity : 1;
        // modifications may scale the weight of the weapon itself (Compact, Reinforced): src/data/weapon-mod-effects.yml
        const own = this.type === 'weapon' ? scaled(effectsOfWeapon(this), 'weight', this.system.weight || 0) : (this.system.weight || 0);
        let weight = own * quantity;
        if (this.items && this.items.size > 0) {
            this.items.forEach((item) => (weight += item.totalWeight));
        }
        return weight;
    }

    get equipped() {
        return !!this.system.equipped;
    }

    /** House rule: intact / damaged / destroyed (flag `condition`, independent of the craftsmanship) */
    get conditionState() {
        return conditionOf(this).state;
    }

    /** A damaged or destroyed item cannot be used */
    get isUsable() {
        return this.conditionState === 'intact';
    }

    get isMentalDisorder() {
        return this.type === 'mentalDisorder';
    }

    get isMalignancy() {
        return this.type === 'malignancy';
    }

    get isMutation() {
        return this.type === 'mutation';
    }

    get isTalent() {
        return this.type === 'talent';
    }

    get isTrait() {
        return this.type === 'trait';
    }

    get isAptitude() {
        return this.type === 'aptitude';
    }

    get isSpecialAbility() {
        return this.type === 'specialAbility';
    }

    get isPsychicPower() {
        return this.type === 'psychicPower';
    }

    get isPsychicBarrage() {
        return this.type === 'psychicPower' && this.system.attackType === 'Psychic Barrage';
    }

    get isPsychicStorm() {
        return this.type === 'psychicPower' && this.system.attackType === 'Psychic Storm';
    }

    get isCriticalInjury() {
        return this.type === 'criticalInjury';
    }

    /** The innate unarmed attack of an actor (a virtual weapon, never stored) */
    get isUnarmedAttack() {
        return !!this.getFlag?.('dark-heresy-2nd', 'unarmedAttack');
    }

    /** Luminen Shock / Blast of the talents (a virtual weapon, never stored, rules/luminen.mjs) */
    get isLuminen() {
        return !!this.getFlag?.('dark-heresy-2nd', 'luminen');
    }

    /** The derived Weapon Butt profile of a Basic weapon (a virtual weapon, never stored) */
    get isWeaponButt() {
        return !!this.getFlag?.('dark-heresy-2nd', 'weaponButt');
    }

    /** A Basic ranged weapon can be used for a Weapon Butt (rules/weapon-butt.mjs) */
    get canWeaponButt() {
        return this.type === 'weapon' && String(this.system?.class ?? '').toLowerCase() === 'basic' && !this.isUnarmedAttack && !this.isWeaponButt;
    }

    get isWeapon() {
        return this.type === 'weapon';
    }

    get isRanged() {
        return this.type === 'weapon' && this.system.class.toLowerCase() !== 'melee';
    }

    get isThrown() {
        return this.type === 'weapon' && this.system.class.toLowerCase() === 'thrown';
    }

    get usesAmmo() {
        return this.isRanged && this.system.reload && this.system.reload !== 'N/A';
    }

    get isMelee() {
        return this.type === 'weapon' && this.system.class.toLowerCase() === 'melee';
    }

    get isArmour() {
        return this.type === 'armour';
    }

    get isArmourModification() {
        return this.type === 'armourModification';
    }

    get isGear() {
        return this.type === 'gear' || this.isConsumable || this.isDrug || this.isAmmunition || this.isTool;
    }

    get isDrug() {
        return this.type === 'drug';
    }

    get isConsumable() {
        return this.type === 'consumable';
    }

    get isTool() {
        return this.type === 'tool';
    }

    get isCybernetic() {
        return this.type === 'cybernetic';
    }

    get isWeaponModification() {
        return this.type === 'weaponModification';
    }

    get isAmmunition() {
        return this.type === 'ammunition';
    }

    get isForceField() {
        return this.type === 'forceField';
    }

    get isAttackSpecial() {
        return this.type === 'attackSpecial';
    }

    get isStorageLocation() {
        return this.type === 'storageLocation';
    }

    get isBackpack() {
        return this.type === 'backpack';
    }

    get isInBackpack() {
        return this.system.backpack?.inBackpack || false;
    }

    get isJournalEntry() {
        return this.type === 'journalEntry';
    }

    get isEnemy() {
        return this.type === 'enemy';
    }

    get isPeer() {
        return this.type === 'peer';
    }

    _onCreate(data, options, user) {
        game.dh.log('Determining nested items for', this);
        this._determineNestedItems();
        return super._onCreate(data, options, user);
    }

    prepareData() {
        super.prepareData();
        game.dh.log('Item prepare data', this);

        this.convertNestedToItems();

        if (this.isPsychicPower) {
            if(!this.system.damage || this.system.damage === '') {
                this.system.damage = 0;
            }
            if(!this.system.penetration || this.system.penetration === '') {
                this.system.penetration = 0;
            }
        }

        // Fix Broken Selects
        if(!this.system.craftsmanship || this.system.craftsmanship === '') {
            this.system.craftsmanship = 'Common';
        }
        if(!this.system.availability || this.system.availability === '') {
            this.system.availability = 'Common';
        }
    }

    /**
     * This unlocks and loads nested items dynamically from the adjacent compendium.
     * I tried to find another way to do this but couldn't find anything online - I made my own hack.
     */
    async _determineNestedItems() {
        // Already has items just skip
        if ((this.items && this.items.size > 0) || this.hasNested()) return;

        // Check for specials
        if (this.system.special) {
            game.dh.log('Performing first time nested item configuration for item: ' + this.name + ' with specials: ', this.system.special);
            if (this.isWeapon) await this._updateSpecialsFromPack('dark-heresy-2nd.weapons', this.system.special);
            if (this.isAmmunition) await this._updateSpecialsFromPack('dark-heresy-2nd.ammo', this.system.special);
            game.dh.log('Special migrated for item: ' + this.name, this.system.special);
            this.system.special = undefined;

            this.convertNestedToItems();
        }
    }

    async _updateSpecialsFromPack(pack, data) {
        const compendium = game.packs.find((p) => p.collection === pack);
        if (!compendium) return;
        await compendium.configure({ locked: false });
        const attackSpecials = await this._getAttackSpecials(data);
        if (attackSpecials.length > 0) {
            await this.createNestedDocuments(attackSpecials);
        }
        await compendium.configure({ locked: true });
    }

    async _getAttackSpecials(specialData) {
        const attackSpecialPack = game.packs.find((p) => p.collection === 'dark-heresy-2nd.attack-specials');
        if (!attackSpecialPack) return;
        const index = await attackSpecialPack.getIndex({ fields: ['name', 'img', 'type', 'system'] });
        const specials = [];
        for (const special of Object.keys(specialData)) {
            const specialName = forceSpecialName(special);
            const attackSpecial = index.find((n) => n.name === specialName);
            if (attackSpecial) {
                if (attackSpecial.system.hasLevel) {
                    attackSpecial.system.level = specialData[special];
                } else {
                    attackSpecial.system.enabled = specialData[special];
                }
                specials.push(attackSpecial);
            }
        }
        return specials;
    }
}
