import { tokensAdjacent } from '../rules/range.mjs';
import { isUsable } from '../rules/loot/condition.mjs';
import { prepareWeaponRoll } from '../prompts/weapon-prompt.mjs';
import { preparePsychicPowerRoll } from '../prompts/psychic-power-prompt.mjs';
import { PsychicActionData, WeaponActionData } from '../rolls/action-data.mjs';
import { DarkHeresySettings } from '../dark-heresy-settings.mjs';
import { SYSTEM_ID } from '../hooks-manager.mjs';
import { autoCombatEnabled } from './combat-resolution-manager.mjs';

/**
 * The distance between two canvas tokens in scene units (metres): the way between their centres, measured by the grid; if the grid
 * gives nothing usable (no number, or 0 for tokens that are apart), the straight line in pixels turned into scene units.
 */
function measureTokens(a, b) {
    const ca = a.center ?? { x: a.x, y: a.y };
    const cb = b.center ?? { x: b.x, y: b.y };
    let metres = NaN;
    try {
        metres = Number(canvas.grid.measurePath([ca, cb])?.distance);
    } catch {
        metres = NaN;
    }
    const pixels = Math.hypot(cb.x - ca.x, cb.y - ca.y);
    if ((!Number.isFinite(metres) || metres === 0) && pixels > 0) {
        const size = Number(canvas.scene?.grid?.size ?? canvas.dimensions?.size) || 100;
        const unit = Number(canvas.scene?.grid?.distance ?? canvas.dimensions?.distance) || 1;
        metres = (pixels / size) * unit;
        game.dh?.log?.('distance: the grid measured nothing, straight line used', { pixels, metres });
    }
    return Number.isFinite(metres) ? metres : 0;
}

/** The token on the canvas: a token document (actor.token of an unlinked token) is turned into its canvas object; a canvas token stays */
const tokenObjectOf = (token) => (token?.object ? token.object : token?.document ? token : null);

export class TargetedActionManager {

    initializeHooks() {
        // Initialize Scene Control Buttons
        Hooks.on('getSceneControlButtons', (controls) => {
            const tools = controls.tokens?.tools;
            if (!tools) return;
            try {
                if (!game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.simpleAttackRolls)) {
                    tools.attack = {
                        name: 'attack',
                        title: 'Attack',
                        icon: 'fas fa-swords',
                        order: Object.keys(tools).length,
                        visible: true,
                        button: true,
                        onChange: async () => DHTargetedActionManager.performWeaponAttack(),
                    };
                }
            } catch (error) {
                game.dh.log('Unable to add game bar icon.', error)
            }
        });
    }

    tokenDistance(token1, token2) {
        // a token document (the actor of an unlinked token names it) stands for its token on the canvas
        token1 = tokenObjectOf(token1);
        token2 = tokenObjectOf(token2);
        if (!token1 || !token2) return 0;

        const flat = measureTokens(token1, token2);
        if (token1.document && token2.document) {
            if (token1.document.elevation !== token2.document.elevation) {
                const h = Math.abs((token2.document.elevation ?? 0) - (token1.document.elevation ?? 0));
                return Math.floor(Math.sqrt(h * h + flat * flat));
            }
            return Math.floor(flat);
        }
        return 0;
    }

    getSourceToken(source) {
        game.dh.log('getSourceToken', source);
        let sourceToken;
        if (source) {
            sourceToken = tokenObjectOf(source.token) ?? source.getActiveTokens()[0];
        } else {
            const controlledObjects = game.canvas.tokens.controlledObjects;
            if (!controlledObjects || controlledObjects.size === 0) {
                ui.notifications.warn('Take hold of a token first.');
                return
            }
            if (controlledObjects.size > 1) {
                ui.notifications.warn('One token at a time, please.');
                return;
            }
            sourceToken = [...controlledObjects.values()][0];
        }

        if (sourceToken && !sourceToken.actor) {
            ui.notifications.warn('That token has no one behind it.');
            return;
        }

        return sourceToken;
    }

    getTargetToken(target) {
        game.dh.log('getTargetToken', target);
        let targetToken;
        if (target) {
            targetToken = tokenObjectOf(target.token) ?? target.getActiveTokens()[0];
        } else {
            const targetedObjects = game.user.targets;
            if (!targetedObjects || targetedObjects.size === 0) return;
            if (targetedObjects.size > 1) {
                ui.notifications.warn('Target one token at a time.');
                return;
            }
            targetToken = [...targetedObjects.values()][0];
        }

        if (targetToken && !targetToken.actor) {
            ui.notifications.warn('That token has no one behind it.');
            return;
        }

        return targetToken;
    }

    createSourceAndTargetData(source, target) {
        game.dh.log('createSourceAndTargetData', { source, target });

        // Source
        const sourceToken = this.getSourceToken(source);
        const sourceActorData = sourceToken ? sourceToken.actor : source;
        if(!sourceActorData) return;

        // Target
        const targetToken = this.getTargetToken(target);
        const targetActorData = targetToken ? targetToken.actor : target;

        // Distance
        const targetDistance = sourceToken && targetToken ? this.tokenDistance(sourceToken, targetToken) : 0;

        // Melee: adjacent squares (rules/range.mjs tokensAdjacent); null when the tokens cannot be compared
        const box = (t) => (t?.document ? { x: t.document.x, y: t.document.y, w: (t.document.width ?? 1) * (canvas.grid?.size ?? 100), h: (t.document.height ?? 1) * (canvas.grid?.size ?? 100) } : null);
        const adjacent = sourceToken && targetToken ? tokensAdjacent(box(sourceToken), box(targetToken), canvas.grid?.size ?? 100) : null;

        return {
            actor: sourceActorData,
            target: targetActorData,
            adjacent,
            targetTokenUuid: targetToken?.document?.uuid ?? null,
            distance: targetDistance,
        };
    }

    async performWeaponAttack(source = null, target = null, weapon = null, { secondAttack = null, presetAction = null, meleeOnly = false } = {}) {
        game.dh.log('performWeaponAttack', { source, target, weapon });
        const rollData = this.createSourceAndTargetData(source, target);
        if (!rollData) return;

        // With the attack automation a weapon attack needs a target, otherwise the target would have to be added afterwards
        if (autoCombatEnabled() && !rollData.target) {
            ui.notifications.warn('Pick your victim first: select the token and press T. No target, no attack.');
            return;
        }

        // Weapon
        // a Basic weapon also offers its Weapon Butt (a melee profile of the same weapon, rules/weapon-butt.mjs): the choice is made in the dialog
        const withButt = (list) => list.flatMap((w) => (w.canWeaponButt && w.system.equipped ? [w, rollData.actor.weaponButt(w)].filter(Boolean) : [w]));
        let weapons;
        if (weapon?.isWeaponButt) {
            const source = rollData.actor.items.get(weapon.getFlag('dark-heresy-2nd', 'weaponButt').sourceId);
            weapons = [weapon, ...(source ? [source] : [])];
        } else if (weapon) {
            weapons = withButt([weapon]);
        } else {
            // a damaged or destroyed weapon is not offered (house rule); unarmed stays
            weapons = [...withButt(rollData.actor.items.filter((item) => item.type === 'weapon').filter((item) => item.system.equipped && isUsable(item))), ...(rollData.actor.unarmedWeapon ? [rollData.actor.unarmedWeapon] : []), ...(rollData.actor.luminenWeapons ?? [])];
        }
        if (!weapons || weapons.length === 0) {
            ui.notifications.warn('Draw a weapon first.');
            return;
        }

        const weaponAttack = new WeaponActionData();
        const weaponRollData = weaponAttack.rollData;
        weaponRollData.weapons = weapons;
        weaponRollData.sourceActor = rollData.actor;
        weaponRollData.targetActor = rollData.target;
        weaponRollData.targetTokenUuid = rollData.targetTokenUuid;
        weaponRollData.distance = rollData.distance;
        weaponRollData.adjacent = rollData.adjacent ?? null;
        // the second attack of a Two-Weapon Attack: its weapon, action and penalty are fixed, no action is charged
        weaponRollData.secondAttack = secondAttack;
        // an action chosen in the action list (Disarm): the dialog starts with it, and only melee weapons are offered
        if (meleeOnly) weaponRollData.weapons = weaponRollData.weapons.filter((w) => w.isMelee);
        if (presetAction) weaponRollData.action = presetAction;
        await prepareWeaponRoll(weaponAttack);
    }

    async performPsychicAttack(source = null, target = null, psychicPower = null) {
        game.dh.log('performPsychicAttack');
        const rollData = this.createSourceAndTargetData(source, target);
        if (!rollData) return;

        // Powers
        const powers = psychicPower ? [psychicPower] : rollData.actor.items.filter((item) => item.type === 'psychicPower');
        if (!powers || powers.length === 0) {
            ui.notifications.warn('No psychic power to call upon.');
            return;
        }

        // an opposed power (e.g. Dominate) needs its target for the opposed test: without one it is only a plain test
        if (!rollData.target && powers.some((p) => p.system?.target?.isOpposed)) {
            ui.notifications.warn('This power is a contest of wills: target the token first (press T), or the roll goes unopposed.');
        }

        const psychicAttack = new PsychicActionData();
        const psychicRollData = psychicAttack.rollData;
        psychicRollData.psychicPowers = powers;
        psychicRollData.sourceActor = rollData.actor;
        psychicRollData.targetActor = rollData.target;
        psychicRollData.distance = rollData.distance;
        await preparePsychicPowerRoll(psychicAttack);
    }
}

export const DHTargetedActionManager = new TargetedActionManager();
