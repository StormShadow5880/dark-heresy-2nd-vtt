/**
 * Bodyguard as an entry of the context menu of an attack card (right click): the owner of a character with the talent steps in for an open target
 * row. The Reaction is booked, the row of the card gets the note, the rest (moving the token, assigning the damage to the bodyguard) is by hand.
 * rules/bodyguard.mjs has the rules.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { bodyguardReach, bodyguardStatus } from '../rules/bodyguard.mjs';
import { effectiveMovement } from '../tactical/servo.mjs';
import { useReactionFor } from './action-account.mjs';
import { notify } from '../tactical/texts.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const messageOf = (li) => game.messages.get(li?.dataset?.messageId ?? li?.closest?.('[data-message-id]')?.dataset?.messageId);

/** The characters of this user that may step in: a token of the scene with the talent */
function guardsOf(user) {
    return (canvas?.tokens?.placeables ?? []).filter((t) => t.actor && (user.isGM || t.actor.testUserPermission(user, 'OWNER')) && bodyguardStatus({ talents: talentsOf(t.actor.items), guardUuid: t.actor.uuid, targetUuid: '', attackerUuid: '' }).ok);
}

async function pick(title, options) {
    if (options.length === 1) return options[0].value;
    return foundry.applications.api.DialogV2.wait({
        classes: ['dh-ui', 'dh-dialog'], window: { title }, rejectClose: false, modal: false,
        buttons: options.map((o, i) => ({ action: String(i), label: o.label, default: i === 0, callback: () => o.value })),
    });
}

async function step(message) {
    const { openRowsOf, requestBodyguard } = await import('../actions/combat-resolution-manager.mjs');
    const rows = openRowsOf(message);
    const guards = guardsOf(game.user);
    if (!rows.length) return notify.warn('Bodyguard: there is no open hit on this card.');
    if (!guards.length) return notify.warn('Bodyguard: none of your characters on the scene has the talent.');
    const guardToken = await pick('Bodyguard: who steps in?', guards.map((t) => ({ label: t.name, value: t })));
    if (!guardToken) return;
    const candidates = rows.filter((r) => r.uuid !== guardToken.actor.uuid && r.attackerUuid !== guardToken.actor.uuid);
    if (!candidates.length) return notify.warn('Bodyguard: nobody to step in for.');
    const row = await pick('Bodyguard: for whom?', candidates.map((r) => ({ label: r.name, value: r })));
    if (!row) return;
    // only a warning when the target is out of reach (the player judges the map)
    const targetToken = row.tokenUuid ? fromUuidSync(row.tokenUuid)?.object : null;
    const distance = targetToken && canvas?.grid ? canvas.grid.measurePath([guardToken.center, targetToken.center]).distance : NaN;
    const reach = bodyguardReach({ distance, half: effectiveMovement(guardToken.actor)?.half });
    if (!reach.inReach) {
        const go = await foundry.applications.api.DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Bodyguard' }, content: `<p>${esc(reach.warning)} Step in anyway?</p>`, rejectClose: false, modal: false });
        if (go !== true) return;
    }
    // the Reaction is booked (a dialog if none is left); a refusal ends it
    if (!(await useReactionFor(guardToken.actor, `bodyguard:${message.id}`, 'Bodyguard'))) return;
    await requestBodyguard(message, row.rowId, guardToken.actor.uuid);
}

/** The entry of the context menu of the chat messages: only on an attack card, and only for a user with a Bodyguard on the scene */
export function registerBodyguard() {
    Hooks.on('getChatMessageContextOptions', (app, options) => {
        options.push({
            name: 'Bodyguard: step in',
            icon: '<i class="fa-solid fa-shield-halved"></i>',
            condition: (li) => {
                const message = messageOf(li);
                if (!message?.getFlag(SYSTEM_ID, 'attack')) return false;
                return message.getFlag(SYSTEM_ID, 'attack').targets?.some((t) => t.state === 'open' && !t.bodyguard) && guardsOf(game.user).length > 0;
            },
            callback: (li) => step(messageOf(li)),
        });
    });
}
