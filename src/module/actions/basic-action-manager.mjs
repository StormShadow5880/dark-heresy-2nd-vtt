import { bindHealingMessage } from './healing-manager.mjs';
import { bindRestMessage } from './time-runner.mjs';
import { bindOpposedMessage } from './opposed-request.mjs';
import { bindExchangeMessage } from './opposed-exchange.mjs';
import { bindShockingMessage } from './shocking.mjs';
import { bindCriticalEffectsMessage } from './critical-effects.mjs';
import { bindUndoMessage } from './damage-undo.mjs';
import { bindDefenceMessage, refreshAnsweredRequest } from './combat-resolution-manager.mjs';
import { refundAmmo } from '../rules/ammo.mjs';
import { uuid } from '../rolls/roll-helpers.mjs';
import { AssignDamageData } from '../rolls/assign-damage-data.mjs';
import { prepareAssignDamageRoll } from '../prompts/assign-damage-prompt.mjs';
import { DHTargetedActionManager } from './targeted-action-manager.mjs';
import { Hit } from '../rolls/damage-data.mjs';
import { DarkHeresySettings } from '../dark-heresy-settings.mjs';
import { SYSTEM_ID } from '../hooks-manager.mjs';
import { confirmDialog } from '../prompts/dialog-helpers.mjs';
import { markTooltips } from '../ui/tooltips.mjs';

import { bindXpRequestMessage } from './xp-request.mjs';
import { bindWarpLock } from '../combat/warp-lock.mjs';
import { bindSanctic, bindWarpChoice, bindWarpMessage, rollWarpTable } from './warp-manager.mjs';

/** The button of the psychic power card: rolls the Phenomena of this cast once (the roll of the power card is not repeated) */
function bindPhenomenaButton(message, html) {
    html.querySelectorAll('[data-warp-phenomena]').forEach((button) => {
        if (message.getFlag(SYSTEM_ID, 'phenomenaDone')) { button.disabled = true; return; }
        button.addEventListener('click', async (ev) => {
            ev.preventDefault();
            if (message.getFlag(SYSTEM_ID, 'phenomenaDone')) return;
            // the character that CAST the power (the sheet it was rolled from), not the speaker of the card: the speaker is the token name and may be another actor
            const actor = (button.dataset.warpActor ? await fromUuid(button.dataset.warpActor) : null) ?? ChatMessage.getSpeakerActor(message.speaker);
            if (actor && !actor.isOwner && !game.user.isGM) return ui.notifications.warn('The Administratum denies your request: no permission.');
            button.disabled = true;
            await message.setFlag(SYSTEM_ID, 'phenomenaDone', true);
            await rollWarpTable('phenomena', { actor, modifier: Number(button.dataset.warpModifier) || 0, discipline: button.dataset.warpDiscipline || null });
        });
    });
}

export class BasicActionManager {
    // This is stored rolls for allowing re-rolls, ammo refund, etc.
    storedRolls = {};

    initializeHooks() {
        Hooks.on('createChatMessage', (message) => refreshAnsweredRequest(message));
        // Add show/hide support for chat messages
        Hooks.on('renderChatMessageHTML', (message, html, data) => {
            game.dh.log('renderChatMessageHTML', { message, html, data });
            if (html.querySelector('.dh-card')) markTooltips(html);
            const bind = (selector, handler) =>
                html.querySelectorAll(selector).forEach((el) => el.addEventListener('click', async (ev) => await handler(ev)));
            bindDefenceMessage(message, html);
            bindUndoMessage(message, html);
            bindShockingMessage(message, html);
            bindCriticalEffectsMessage(message, html);
            bindOpposedMessage(message, html);
            bindExchangeMessage(message, html);
            bindHealingMessage(message, html);
            bindRestMessage(message, html);
            bindWarpMessage(message, html);
            bindSanctic(message, html);
            bindWarpLock(message, html);
            bindWarpChoice(message, html);
            bindXpRequestMessage(message, html);
            bindPhenomenaButton(message, html);
            bind('.roll-control__hide-control', (ev) => this._toggleExpandChatMessage(ev));
            bind('.roll-control__refund', (ev) => this._refundResources(ev));
            bind('.roll-control__fate-reroll', (ev) => this._fateReroll(ev));
            bind('.roll-control__assign-damage', (ev) => this._assignDamage(ev));
            bind('.roll-control__apply-damage', (ev) => this._applyDamage(ev));
        });

        // Initialize Scene Control Buttons
        Hooks.on('getSceneControlButtons', (controls) => {
            const tools = controls.tokens?.tools;
            if (!tools) return;
            tools.assignDamage = {
                name: 'assignDamage',
                title: 'Assign Damage',
                icon: 'fas fa-shield',
                order: Object.keys(tools).length,
                visible: true,
                button: true,
                onChange: async () => DHBasicActionManager.assignDamageTool(),
            };
        });
    }

    async _toggleExpandChatMessage(event) {
        game.dh.log('roll-control-toggle');
        event.preventDefault();
        const displayToggle = $(event.currentTarget);
        $('span', displayToggle).toggleClass('active');
        const target = displayToggle.data('toggle');
        $('#' + target).toggle();
    }

    async _refundResources(event) {
        event.preventDefault();
        const div = $(event.currentTarget);
        const rollId = div.data('rollId');
        const actionData = this.getActionData(rollId);

        if (!actionData) {
            ui.notifications.warn(`That moment has passed. Start the action again.`);
            return;
        }

        // once only: a second click must not give the ammunition and Fate Points back a second time
        if (actionData.refunded) {
            ui.notifications.info(`Already returned to the stores.`);
            return;
        }

        await confirmDialog({
            title: 'Confirm Refund',
            content: '<p>Are you sure you would like to refund ammo, fate, etc for this action?</p>',
            yes: async () => {
                if (actionData.refunded) return;
                actionData.refunded = true;
                await actionData.refundResources();
                ui.notifications.info(`Returned to the stores.`);
            },
        });
    }

    async _fateReroll(event) {
        event.preventDefault();
        const div = $(event.currentTarget);
        const rollId = div.data('rollId');
        const actionData = this.getActionData(rollId);

        if (!actionData) {
            ui.notifications.warn(`That moment has passed. Start the action again.`);
            return;
        }

        if (actionData.rollData?.sourceActor?.system?.fate?.value <= 0) {
            ui.notifications.warn(`No Fate Point left to burn.`);
            return;
        }

        await confirmDialog({
            title: 'Confirm Re-Roll',
            content: '<p>Are you sure you would like to use a fate point to re-roll action?</p>',
            yes: async () => {
                // Generate new ID for action data
                actionData.id = uuid();
                // Use a FP
                await actionData.rollData.sourceActor.spendFate({ label: 'Re-roll' });
                // Refund Initial Resources (not a second time when the Refund button was used before)
                if (!actionData.refunded) await actionData.refundResources();
                // Reset
                actionData.reset();
                actionData.refunded = false;
                // Run it back
                await actionData.performActionAndSendToChat();
            },
        });
    }

    async _assignDamage(event) {
        event.preventDefault();
        const div = $(event.currentTarget);

        const location = div.data('location');
        const totalDamage = div.data('totalDamage');
        const totalPenetration = div.data('totalPenetration');
        const totalFatigue = div.data('totalFatigue');
        const damageType = div.data('damageType');

        const hitData = new Hit();
        hitData.location = location;
        hitData.totalDamage = totalDamage;
        hitData.totalPenetration = totalPenetration;
        hitData.totalFatigue = totalFatigue;
        hitData.damageType = damageType;

        const targetUuid = div.data('targetUuid');

        let targetActor;
        let tokenUuid = null;
        if (targetUuid) {
            targetActor = await fromUuid(targetUuid);
            if (targetActor.actor != undefined) {
                tokenUuid = targetActor.documentName === 'Token' ? targetActor.uuid : null;
                targetActor = targetActor.actor;
            }
        } else {
            const targetedObjects = game.user.targets;
            if (targetedObjects && targetedObjects.size > 0) {
                const target = targetedObjects.values().next().value;
                targetActor = target.actor;
                tokenUuid = target.document?.uuid ?? null;
            }
        }
        if (!targetActor) {
            ui.notifications.warn(`The hit finds no one to strike.`);
            return;
        }

        const assignData = new AssignDamageData(targetActor, hitData);
        assignData.tokenUuid = tokenUuid;
        await prepareAssignDamageRoll(assignData);
    }

    async _applyDamage(event) {
        event.preventDefault();
        const div = $(event.currentTarget);
        console.log(div);
        const uuid = div.data('uuid');
        const damageType = div.data('type');
        const ignoreArmour = div.data('ignoreArmour');
        const location = div.data('location');
        const damage = div.data('damage');
        const penetration = div.data('penetration');
        const fatigue = div.data('fatigue');

        const struck = await fromUuid(uuid);
        const actor = struck?.actor;
        if (!actor) {
            ui.notifications.warn(`The hit finds no one to strike.`);
            return;
        }
        for(const field of [damage, penetration, fatigue]) {
            if(field && !Number.isInteger(field)) {
                ui.notifications.warn(`The blow carries no damage.`);
                return;
            }
        }

        const assignDamageData = new AssignDamageData();
        assignDamageData.actor = actor;
        assignDamageData.tokenUuid = struck.documentName === 'Token' ? struck.uuid : null;
        if(ignoreArmour || "true" === ignoreArmour || "TRUE" === ignoreArmour) {
            assignDamageData.ignoreArmour = true;
        }

        const hit = new Hit();
        if(location) {
            hit.location = location;
        }
        if(damage) {
            hit.totalDamage = Number.parseInt(damage);
        }
        if(penetration) {
            hit.totalPenetration = Number.parseInt(penetration);
        }
        if(fatigue) {
            hit.totalFatigue = Number.parseInt(fatigue);
        }
        if(damageType) {
            hit.damageType = damageType;
        }

        assignDamageData.hit = hit;

        await assignDamageData.update();
        await assignDamageData.finalize();
        await assignDamageData.performActionAndSendToChat();
    }

    async assignDamageTool() {
        const sourceToken = DHTargetedActionManager.getSourceToken();
        const sourceActorData = sourceToken ? sourceToken.actor : source;
        if(!sourceActorData) return;

        const hitData = new Hit();
        const assignData = new AssignDamageData(sourceActorData, hitData);
        assignData.tokenUuid = sourceToken?.document?.uuid ?? null;
        await prepareAssignDamageRoll(assignData);
    }

    getActionData(id) {
        return this.storedRolls[id];
    }

    storeActionData(actionData) {
        //TODO: Cleanup all rolls older than ? minutes
        this.storedRolls[actionData.id] = actionData;
    }

    /**
     * Data Expected to vocalize item:
     * actor, name, type description
     * @param data
     * @returns {Promise<void>}
     */
    async sendItemVocalizeChat(data) {
        const html = await foundry.applications.handlebars.renderTemplate('systems/dark-heresy-2nd/templates/chat/item-vocalize-chat.hbs', data);
        let chatData = {
            author: game.user.id,
            content: html,
            rollMode: game.settings.get('core', 'rollMode'),
            style: CONST.CHAT_MESSAGE_STYLES.IC,
        };
        if (['gmroll', 'blindroll'].includes(chatData.rollMode)) {
            chatData.whisper = ChatMessage.getWhisperRecipients('GM');
        } else if (chatData.rollMode === 'selfroll') {
            chatData.whisper = [game.user];
        }
        ChatMessage.create(chatData);
    }
}

export const DHBasicActionManager = new BasicActionManager();
