/**
 * One opposed test as one exchange on one chat card (rules/opposed-exchange.mjs). The exchange is stored in a flag of the chat message,
 * so a reload continues exactly where it was. All changes are made by the ACTIVE GM client (players' clicks arrive by socket, a click of a
 * second GM is forwarded too): it checks permission, state, revision (double click / repeated message) and cost, rolls, and updates the card.
 */
import { isExecutor } from './gm-executor.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { applyApplied, applyConfirm, applyGm, applyRoll, applyTalentReroll, can, createExchange, exchangeView, isFinal, rollRecord, statusOf, timeoutStep, validRoll } from '../rules/opposed-exchange.mjs';

const FLAG = 'exchange';
const SOCKET = `system.${SYSTEM_ID}`;
const TEMPLATE = 'systems/dark-heresy-2nd/templates/chat/opposed-exchange-chat.hbs';
const POLL_MS = 5000;
const SETTING = 'opposed-roll-button';

/** Does the target's player roll on the card? (setting on and an active player who owns the target; otherwise the roll is made at once) */
export async function shouldAsk(targetActor) {
    let enabled = false;
    try {
        enabled = !!game.settings.get(SYSTEM_ID, SETTING);
    } catch {
        enabled = false;
    }
    if (!enabled || !targetActor) return false;
    return game.users.some((u) => u.active && !u.isGM && targetActor.testUserPermission(u, 'OWNER'));
}

const render = (ex) => foundry.applications.handlebars.renderTemplate(TEMPLATE, exchangeView(ex));
const exchangeOf = (message) => message?.getFlag(SYSTEM_ID, FLAG);
const actorOf = async (uuid) => {
    const doc = await fromUuid(uuid);
    return doc?.actor ?? doc;
};
const ownerIdsOf = (actor) => (actor ? game.users.filter((u) => actor.testUserPermission(u, 'OWNER')).map((u) => u.id) : []);
const isActiveGM = () => isExecutor();

let queue = Promise.resolve();
const enqueue = (job) => (queue = queue.then(job).catch((error) => console.error('Dark Heresy 2e | opposed exchange failed', error)));
const waiting = new Set();

async function save(message, ex) {
    await message.update({ content: await render(ex), [`flags.${SYSTEM_ID}.${FLAG}`]: ex });
}

async function rollFor(actor, side) {
    const check = await actor.rollCheck(side.target, { unnaturalKey: side.unnaturalKey ?? null });
    return rollRecord({ ...check, total: check.roll.total, json: check.roll.toJSON() }, { target: side.target });
}

/** The authoritative handling of one request (active GM client only) */
export async function processExchangeRequest({ messageId, act, side, rev, userId, decision }) {
    const message = game.messages.get(messageId);
    let ex = exchangeOf(message);
    const user = game.users.get(userId);
    if (!ex || !user) return;
    const local = (text) => {
        if (userId === game.user.id) ui.notifications.warn(text);
    };
    // a repeated or late request (double click, re-delivered message) finds a newer revision and is dropped; timeouts and 'applied' are idempotent by state
    if (!['timeout', 'applied'].includes(act) && Number.isFinite(rev) && rev !== ex.rev) return;
    const actors = { initiator: await actorOf(ex.sides.initiator.uuid), opponent: await actorOf(ex.sides.opponent.uuid) };
    const ownerIds = { initiator: ownerIdsOf(actors.initiator), opponent: ownerIdsOf(actors.opponent) };
    const fate = side ? Number(actors[side]?.system?.fate?.value ?? 0) : 0;
    const verdict = can(ex, { action: act, side, user: { id: user.id, isGM: user.isGM }, ownerIds, fate, decision });
    if (!verdict.ok) return local(verdict.reason);
    const now = Date.now();

    if (act === 'roll') {
        if (!actors[side]) return local('The character does not exist any more.');
        ex = applyRoll(ex, side, await rollFor(actors[side], ex.sides[side]), now);
    } else if (act === 'fate') {
        const spent = await actors[side].spendFate({ label: 'Opposed test re-roll', requestId: `${ex.id}:${ex.rev}` });
        if (!spent.ok) return local(spent.reason);
        ex = applyRoll(ex, side, await rollFor(actors[side], ex.sides[side]), now, 'fate');
    } else if (act === 'talent') ex = applyTalentReroll(ex, side, await rollFor(actors[side], ex.sides[side]), now);
    else if (act === 'confirm') ex = applyConfirm(ex, side, now);
    else if (act === 'gm') ex = applyGm(ex, decision, now);
    else if (act === 'applied') {
        if (ex.consequence?.applied) return;
        ex = applyApplied(ex, now);
    } else if (act === 'timeout') {
        const step = timeoutStep(ex, now);
        if (!step || !actors[step.side]) return;
        ex = step.what === 'roll' ? applyRoll(ex, step.side, await rollFor(actors[step.side], ex.sides[step.side]), now, 'timeout') : applyConfirm(ex, step.side, now);
    } else return;
    await save(message, ex);
}

/** Sends a request to the active GM (or handles it here when this client is the active GM) */
function send(request) {
    const data = { ...request, userId: game.user.id };
    if (isActiveGM()) return enqueue(() => processExchangeRequest(data));
    if (!game.users.activeGM) {
        ui.notifications.warn('No GM is here: the dice must wait.');
        return false;
    }
    game.socket.emit(SOCKET, { type: 'exchange', ...data });
    return true;
}

export function registerExchangeSocket() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type !== 'exchange' || !isActiveGM()) return;
        enqueue(() => processExchangeRequest(data));
    });
}

/** The side of the exchange as a rolled check again (the shape the actions use) */
export function checkOfRecord(r) {
    return { roll: r.json ? Roll.fromData(r.json) : { total: r.total }, success: r.success, dos: r.dos, dof: r.dof, ruleDos: r.ruleDos, ruleDof: r.ruleDof };
}

/**
 * Creates the card. With `wait` the promise resolves with the final exchange (done / void), or null when the card was deleted;
 * the waiting client also asks for the timeouts (roll of an absent player, confirmation), the active GM checks the clock.
 */
export async function startExchange(spec, { wait = false } = {}) {
    const ex = createExchange({ ...spec, id: foundry.utils.randomID(), now: Date.now() });
    const message = await ChatMessage.create({ author: game.user.id, content: await render(ex), style: CONST.CHAT_MESSAGE_STYLES.OTHER, flags: { [SYSTEM_ID]: { [FLAG]: ex } } });
    if (!wait) return { messageId: message.id, exchange: ex, done: Promise.resolve(null) };
    waiting.add(message.id);
    const done = new Promise((resolve) => {
        let timer = null;
        let update = null;
        let removed = null;
        const finish = (value) => {
            Hooks.off('updateChatMessage', update);
            Hooks.off('deleteChatMessage', removed);
            clearInterval(timer);
            waiting.delete(message.id);
            resolve(value);
        };
        update = Hooks.on('updateChatMessage', (m) => {
            if (m.id !== message.id) return;
            const current = exchangeOf(m);
            if (current && isFinal(current)) finish(current);
        });
        removed = Hooks.on('deleteChatMessage', (m) => m.id === message.id && finish(null));
        timer = setInterval(() => send({ messageId: message.id, act: 'timeout' }), POLL_MS);
    });
    return { messageId: message.id, exchange: ex, done };
}

/** The action handed over its consequence (stored once) */
export function markApplied(messageId) {
    return send({ messageId, act: 'applied' });
}

/** Called for every rendered chat message: buttons for the people who may press them */
export function bindExchangeMessage(message, html) {
    const ex = exchangeOf(message);
    if (!ex) return;
    const view = exchangeView(ex);
    for (const button of html.querySelectorAll('[data-ex-act]')) {
        const act = button.dataset.exAct;
        const side = button.dataset.exSide;
        const doc = side ? fromUuidSync(ex.sides[side].uuid) : null;
        const actor = doc?.actor ?? doc;
        const owner = game.user.isGM || !!actor?.isOwner;
        const verdict = can(ex, { action: act, side, user: { id: game.user.id, isGM: game.user.isGM }, ownerIds: side ? { [side]: owner ? [game.user.id] : [] } : {}, fate: 99, decision: button.dataset.exDecision });
        const fateOk = act !== 'fate' || Number(actor?.system?.fate?.value ?? 0) >= 1;
        if (!owner || !verdict.ok || !fateOk) {
            // the GM buttons are only for the GM; the others stay visible but disabled for people who may not press them
            if (act === 'gm' || !owner) button.remove();
            else button.disabled = true;
            continue;
        }
        button.addEventListener('click', (ev) => {
            ev.preventDefault();
            button.disabled = true;
            const sent = send({ messageId: message.id, act, side, rev: ex.rev, decision: button.dataset.exDecision });
            if (sent === false) button.disabled = false;
        });
    }
    if (view.final && ex.consequence?.pending && view.result?.winnerName && !waiting.has(message.id) && game.user.isGM) {
        const note = document.createElement('p');
        note.className = 'dh-note';
        note.textContent = 'The effect of this test was not applied automatically (the game was reloaded or the action was cancelled while the test ran). The GM applies it if needed.';
        html.querySelector('.dh-ex')?.append(note);
    }
}

/** For tests/diagnostics */
export const exchangeStatus = (message) => (exchangeOf(message) ? statusOf(exchangeOf(message)) : null);
export const hasValidRoll = (message, side) => !!(exchangeOf(message) && validRoll(exchangeOf(message), side));
