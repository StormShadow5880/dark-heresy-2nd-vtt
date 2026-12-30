/**
 * The opposed test of a psychic power rolled by the target's player: a chat card with a roll button. The attack waits for the roll
 * (timeout: the attacker's client rolls for an absent player). Only the GM client rolls and updates the card (players cannot update
 * another user's message), the click of a player arrives by socket like every other answer of the combat cards.
 */
import { isExecutor } from './gm-executor.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { ASK_TIMEOUT_MS, REQUEST_STATES, ROLLING_GRACE_MS, canRollOpposed, claimRequest, needsPlayerRoll, requestView, resultOf, sideText, timeoutAction } from '../rules/opposed-request.mjs';

const FLAG = 'opposedRequest';
const SOCKET = `system.${SYSTEM_ID}`;
const TEMPLATE = 'systems/dark-heresy-2nd/templates/chat/opposed-request-chat.hbs';
export const OPPOSED_ROLL_SETTING = 'opposed-roll-button';

const enabled = () => {
    try {
        return !!game.settings.get(SYSTEM_ID, OPPOSED_ROLL_SETTING);
    } catch {
        return false;
    }
};

const render = (flag) => foundry.applications.handlebars.renderTemplate(TEMPLATE, requestView(flag));
const flagOf = (message) => message?.getFlag(SYSTEM_ID, FLAG);
const ownersOf = (actor) => game.users.filter((u) => actor.testUserPermission(u, 'OWNER')).map((u) => ({ id: u.id, active: u.active, isGM: u.isGM }));

let queue = Promise.resolve();
const enqueue = (job) => (queue = queue.then(job).catch((error) => console.error('Dark Heresy 2e | opposed roll failed', error)));

/** A rolled check as the attack code uses it (the stored roll becomes a Roll again) */
const checkFromResult = (r) => ({ roll: Roll.fromData(r.roll), success: r.success, dos: r.dos, dof: r.dof, ruleDos: r.ruleDos, ruleDof: r.ruleDof });

/**
 * Asks the target's player to roll. Returns the check, or null when nobody has to be asked (the caller rolls at once).
 */
export async function requestOpposedCheck({ attackerName, powerName, targetActor, label, targetNumber, attack = null, unnaturalKey = null }) {
    if (!targetActor || !needsPlayerRoll({ enabled: enabled(), owners: ownersOf(targetActor) })) return null;
    // first card: the attack (the test of the power), then the card on which the target defends, then the resolution
    if (attack) {
        const html = await foundry.applications.handlebars.renderTemplate('systems/dark-heresy-2nd/templates/chat/opposed-attack-chat.hbs', { attackerName, powerName, targetName: targetActor.name, attackText: sideText({ label: 'Test', ...attack }) });
        await ChatMessage.create({ author: game.user.id, content: html, style: CONST.CHAT_MESSAGE_STYLES.OTHER });
    }
    const flag = { id: foundry.utils.randomID(), targetUuid: targetActor.uuid, targetName: targetActor.name, attackerName, powerName, label, targetNumber, unnaturalKey, state: REQUEST_STATES.open, result: null };
    const message = await ChatMessage.create({ author: game.user.id, content: await render(flag), style: CONST.CHAT_MESSAGE_STYLES.OTHER, flags: { [SYSTEM_ID]: { [FLAG]: flag } } });
    return new Promise((resolve) => {
        let hookId = null;
        let timer = null;
        const finish = (check) => {
            if (hookId !== null) Hooks.off('updateChatMessage', hookId);
            clearTimeout(timer);
            resolve(check);
        };
        hookId = Hooks.on('updateChatMessage', (m) => {
            if (m.id !== message.id) return;
            const f = flagOf(m);
            if (f?.state === REQUEST_STATES.done && f.result) finish(checkFromResult(f.result));
        });
        const arm = (ms) => {
            timer = setTimeout(async () => {
                const current = flagOf(game.messages.get(message.id)) ?? flag;
                const action = timeoutAction(current);
                if (action === 'wait') return arm(ROLLING_GRACE_MS);
                if (action === 'none') return;
                // nobody rolled: the attacker's client rolls for the target (the author of the card may update it)
                const check = await targetActor.rollCheck(targetNumber, { unnaturalKey });
                const done = { ...current, state: REQUEST_STATES.done, result: resultOf(check), rolledBy: 'automatic' };
                await message.update({ content: await render(done), [`flags.${SYSTEM_ID}.${FLAG}`]: done }).catch(() => {});
                finish(check);
            }, ms);
        };
        arm(ASK_TIMEOUT_MS);
    });
}

/** GM client: roll for the target (button of a player or of the GM) and update the card */
async function resolveOpposed(messageId, userId) {
    const message = game.messages.get(messageId);
    const flag = flagOf(message);
    const claimed = claimRequest(flag);
    if (!claimed) return;
    const doc = await fromUuid(flag.targetUuid);
    const target = doc?.actor ?? doc;
    const user = game.users.get(userId);
    if (!target || !canRollOpposed({ user, ownerIds: game.users.filter((u) => target.testUserPermission(u, 'OWNER')).map((u) => u.id) })) {
        return ui.notifications.warn(`${user?.name ?? 'This user'} may not roll for ${target?.name ?? 'this target'}.`);
    }
    await message.update({ [`flags.${SYSTEM_ID}.${FLAG}`]: claimed, content: await render(claimed) });
    const check = await target.rollCheck(flag.targetNumber, { unnaturalKey: flag.unnaturalKey ?? null });
    const done = { ...claimed, state: REQUEST_STATES.done, result: resultOf(check), rolledBy: user.name };
    await message.update({ content: await render(done), [`flags.${SYSTEM_ID}.${FLAG}`]: done });
}

async function answerOpposed(message) {
    if (game.user.isGM) return enqueue(() => resolveOpposed(message.id, game.user.id));
    if (!game.users.activeGM) {
        ui.notifications.warn('No GM is here: the dice must wait.');
        return false;
    }
    game.socket.emit(SOCKET, { type: 'opposed', messageId: message.id, userId: game.user.id });
    return true;
}

export function registerOpposedSocket() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type !== 'opposed' || !isExecutor()) return;
        enqueue(() => resolveOpposed(data.messageId, data.userId));
    });
}

/** Called for every rendered chat message: the roll button for the owners of the target (and the GM) */
export function bindOpposedMessage(message, html) {
    const flag = flagOf(message);
    if (!flag) return;
    const button = html.querySelector('.dh-opposed__roll');
    if (!button) return;
    const target = fromUuidSync(flag.targetUuid);
    const actor = target?.actor ?? target;
    if (!game.user.isGM && !actor?.isOwner) {
        button.closest('footer')?.remove();
        return;
    }
    button.addEventListener('click', async (ev) => {
        ev.preventDefault();
        button.disabled = true;
        const sent = await answerOpposed(message);
        if (sent === false) button.disabled = false;
    });
}
