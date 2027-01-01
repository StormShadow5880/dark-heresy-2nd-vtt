import { baseHalfMove, crawlerMovement, quadrupedMovement } from '../rules/size.mjs';
import { prepareSimpleRoll } from '../prompts/simple-prompt.mjs';
import { SimpleSkillData } from '../rolls/action-data.mjs';
import { toCamelCase } from '../handlebars/handlebars-helpers.mjs';

export class DarkHeresyBaseActor extends Actor {

    async _preCreate(data, options, user) {
        await super._preCreate(data, options, user);
        let initData = {
            'prototypeToken.bar1.attribute': 'wounds',
            'prototypeToken.bar2.attribute': 'fate',
            'prototypeToken.displayName': CONST.TOKEN_DISPLAY_MODES.OWNER_HOVER,
            'prototypeToken.displayBars': CONST.TOKEN_DISPLAY_MODES.OWNER_HOVER,
            'prototypeToken.disposition': CONST.TOKEN_DISPOSITIONS.NEUTRAL,
            'prototypeToken.name': data.name,
        };
        if (data.type === 'vehicle') {
            initData['prototypeToken.bar1.attribute'] = 'integrity';
            initData['prototypeToken.bar2.attribute'] = null;
        }
        if (data.type === 'acolyte') {
            initData['token.vision'] = true;
            initData['prototypeToken.actorLink'] = true;
        }
        this.updateSource(initData);
    }

    get characteristics() {
        return this.system.characteristics;
    }

    get initiative() {
        return this.system.initiative;
    }

    get wounds() {
        return this.system.wounds;
    }

    get size() {
        return Number.parseInt(this.system.size);
    }

    get movement() {
        return this.system.movement;
    }

    /** Calculated values run after the Active Effects were applied (see DarkHeresyAcolyte.prepareDerivedData) */
    prepareDerivedData() {
        super.prepareDerivedData();
        this._computeCharacteristics();
        this._computeMovement();
    }

    /** @param options.presetModifier a modifier that the dialog starts with; options.onResult({ success, dos, dof, roll }) runs after the roll (not when the dialog is closed) */
    async rollCharacteristic(characteristicName, override, options = {}) {
        const characteristic = this.characteristics[characteristicName];

        const simpleSkillData = new SimpleSkillData();
        const rollData = simpleSkillData.rollData;
        rollData.actor = this;
        rollData.nameOverride = characteristic.label;
        simpleSkillData.charKey = characteristicName;
        rollData.type = override ? override : 'Characteristic';
        rollData.baseTarget = characteristic.total;
        rollData.modifiers.modifier = options.presetModifier ?? 0;
        simpleSkillData.onResult = options.onResult ?? null;
        simpleSkillData.isRetry = !!options.retry;
        await prepareSimpleRoll(simpleSkillData);
    }

    getCharacteristicFuzzy(char) {
        // This tries to account for case sensitivity and abbreviations
        for (const [name, characteristic] of Object.entries(this.characteristics)) {
            if (char.toUpperCase() === name.toUpperCase() || char.toLocaleString() === characteristic.short.toUpperCase()) {
                return characteristic;
            }
        }
    }

    _computeCharacteristics() {
        for (const [name, characteristic] of Object.entries(this.characteristics)) {
            characteristic.total = characteristic.base + characteristic.advance * 5 + characteristic.modifier;
            characteristic.bonus = Math.floor(characteristic.total / 10) + characteristic.unnatural;
        }

        this.initiative.bonus = this.characteristics[this.initiative.characteristic].bonus;
    }

    _computeMovement() {
        let agility = this.characteristics.agility;
        let size = this.size;
        // the Size adjustment comes first; the movement is never below 1 (rules/size.mjs)
        const half = baseHalfMove(agility.bonus, size);
        this.system.movement = { half, full: half * 2, charge: half * 3, run: half * 6 };
        // Quadruped: the movement doubled, +2 for each complete pair of legs beyond four (the level of the trait is the number of legs)
        const quad = [...(this.items ?? [])].find((i) => i.type === 'trait' && /^quadruped\b/i.test(i.name));
        const quadruped = quadrupedMovement({ agilityBonus: agility.bonus, size, level: quad?.system?.level, hasQuadruped: !!quad });
        if (quadruped) { this.system.movement = quadruped.movement; this.system.movementNote = quadruped.note; }
        // Crawler: base movement halved (rules/size.mjs); the origin goes into the tooltip of the sheet
        const crawler = crawlerMovement(this.system.movement, [...(this.items ?? [])].some((i) => i.type === 'trait' && /^crawler\b/i.test(i.name)));
        this.system.movement = crawler.movement;
        if (crawler.note || !quad) this.system.movementNote = crawler.note;
    }

    _findCharacteristic(short) {
        for (let characteristic of Object.values(this.characteristics)) {
            if (characteristic.short === short) {
                return characteristic;
            }
        }
        return { total: 0 };
    }

    async addSpecialitySkill(skill, speciality) {
        const parent = this.system.skills[skill];
        const specialityKey = toCamelCase(speciality);

        if(parent.specialities[specialityKey]) {
            ui.notifications.warn(`That speciality already exists.`);
            return;
        }

        await this.update({
            system: {
                skills: {
                    [skill]: {
                        specialities:{
                            [specialityKey]: {
                                label: speciality,
                                advance: 0,
                                cost: 0,
                                taken: true,
                                custom: true
                            }
                        }
                    }
                }
            }
        });
    }

}
