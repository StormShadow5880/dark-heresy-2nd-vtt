/**
 * Shocking on the chat cards: the button "Resolve Shocking" on a card with a Shocking hit that really did damage, the roll for the target that
 * was really hurt, the consequences through the existing functions (applyFatigue, addCondition) and the GM correction.
 * The process itself is shocking-flow.mjs; the operation runs once on the GM executor (actions/gm-executor.mjs).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { ASSIGN } from './damage-undo.mjs';
import { offersOf, shockingOpId } from '../rules/shocking.mjs';
import { shockingCorrectFlow, shockingFlow } from './shocking-flow.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from './gm-executor.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
const FLAG = 'shocking';
const ATTACK = 'attack';
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | shocking', e)));

const actorOf = async (uuid) => {
    const doc = await fromUuid(uuid);
    return doc?.actor ?? doc ?? null;
};
const offersOfMessage = (message) => offersOf({ assign: message.getFlag(SYSTEM_ID, ASSIGN), attack: message.getFlag(SYSTEM_ID, ATTACK) });
const chat = (actor, lines) =>
    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(tr('DH2.Shocking.Title'))}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>`,
    });

function envFor(message, offer, actor) {
    const opId = shockingOpId(message.id, offer.key);
    return {
        opId,
        weapon: offer.weapon,
        targetName: actor.name,
        isGM: () => game.user.isGM,
        stored: () => message.getFlag(SYSTEM_ID, FLAG)?.[offer.key] ?? null,
        store: (result) => message.update({ [`flags.${SYSTEM_ID}.${FLAG}.${offer.key}`]: result }),
        // still valid: the card is in the offers (a hit that was taken back no longer is)
        offer: () => offersOfMessage(message).some((o) => o.key === offer.key),
        resist: async () => {
            const target = Number(actor.system.characteristics?.toughness?.total);
            const check = await actor.rollCheck(target);
            return { success: check.success, dof: check.ruleDof ?? 0, roll: check.roll.total, target };
        },
        fatigue: async (n) => (await import('../combat/conditions.mjs')).applyFatigue(actor, n),
        stun: async (rounds, source) => {
            const { addCondition } = await import('../combat/conditions.mjs');
            const made = await addCondition(actor, { id: 'stunned', source, end: { type: 'fixed', unit: 'turns', amount: rounds } });
            if (!made.ok) throw new Error(`stun: ${made.error}`);
        },
        fatigueBy: async (delta) => {
            if (delta > 0) return (await import('../combat/conditions.mjs')).applyFatigue(actor, delta);
            return actor.update({ 'system.fatigue.value': Math.max(0, (Number(actor.system.fatigue.value) || 0) + delta) });
        },
        replaceStun: async (rounds, source) => {
            const { conditionsOf } = await import('../combat/condition-list.mjs');
            const { addCondition } = await import('../combat/conditions.mjs');
            const old = conditionsOf(actor).filter((c) => c.id === 'stunned' && c.flag?.source?.ref === opId).map((c) => c.effectId);
            if (old.length) await actor.deleteEmbeddedDocuments('ActiveEffect', old);
            if (rounds > 0) await addCondition(actor, { id: 'stunned', source, end: { type: 'fixed', unit: 'turns', amount: rounds } });
        },
        tell: (lines) => chat(actor, lines),
        warn: (t) => ui.notifications.warn(t),
    };
}

async function run(data) {
    const message = game.messages.get(data.messageId);
    const offer = message && offersOfMessage(message).find((o) => o.key === data.key);
    if (!offer) return { status: 'refused' };
    const actor = await actorOf(offer.targetUuid);
    if (!actor) return { status: 'refused' };
    const user = game.users.get(data.userId);
    if (!user?.isGM && !actor.testUserPermission(user, 'OWNER')) return { status: 'refused' };
    if (data.correct) return shockingCorrectFlow(envFor(message, offer, actor), data.correct);
    return shockingFlow(envFor(message, offer, actor));
}

const shared = (data) => enqueue(() => runOnce({ id: data.opId, kind: 'shocking', label: 'Shocking' }, () => run(data)));

/** Button of a card */
function request(message, key, correct = null) {
    const data = { type: 'shocking', messageId: message.id, key, userId: game.user.id, correct, opId: correct ? `${shockingOpId(message.id, key)}:correct:${foundry.utils.randomID(8)}` : shockingOpId(message.id, key) };
    if (isExecutor()) return shared(data);
    if (!hasGM()) return ui.notifications.warn(tr('DH2.Shocking.NoGM'));
    return sendRequest(data);
}

export function registerShocking() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'shocking' && isExecutor()) shared(data);
    });
}

/** Called for every rendered chat message */
export function bindShockingMessage(message, html) {
    const offers = offersOfMessage(message);
    const card = html.querySelector('.dh-card');
    if (!offers.length || !card) return;
    const results = message.getFlag(SYSTEM_ID, FLAG) ?? {};
    const foot = document.createElement('div');
    foot.className = 'dh-card__foot dh-card__foot--center dh-shocking';
    for (const offer of offers) {
        const result = results[offer.key];
        const row = document.createElement('p');
        if (result) {
            row.className = 'dh-note';
            row.textContent = result.resisted ? tr('DH2.Shocking.ResultResisted', { name: offer.label, roll: result.roll, target: result.target }) : tr('DH2.Shocking.ResultFailed', { name: offer.label, roll: result.roll, target: result.target, rounds: result.rounds });
            if (result.corrected) row.textContent += ` ${tr('DH2.Shocking.CorrectedMark')}`;
            if (game.user.isGM) row.append(' ', button(tr('DH2.Shocking.Correct'), 'fa-pen', () => correctDialog(message, offer, result)));
        } else {
            const actor = (() => { try { const d = fromUuidSync(offer.targetUuid); return d?.actor ?? d; } catch { return null; } })();
            if (!game.user.isGM && !actor?.isOwner) continue;
            row.append(button(tr('DH2.Shocking.Resolve', { name: offer.label }), 'fa-bolt', (b) => { b.disabled = true; request(message, offer.key); }));
        }
        foot.append(row);
    }
    card.append(foot);
}

function button(text, icon, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dh-btn';
    b.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i><span>${esc(text)}</span>`;
    b.addEventListener('click', (ev) => { ev.preventDefault(); onClick(b); });
    return b;
}

async function correctDialog(message, offer, result) {
    const { DialogV2 } = foundry.applications.api;
    const data = await DialogV2.prompt({
        window: { title: tr('DH2.Shocking.CorrectTitle', { name: offer.label }) },
        content: `<div class="form-group"><label>${esc(tr('DH2.Shocking.CorrectFatigue'))}</label><select name="fatigue"><option value="0" ${result.fatigue ? '' : 'selected'}>0</option><option value="1" ${result.fatigue ? 'selected' : ''}>1</option></select></div>
            <div class="form-group"><label>${esc(tr('DH2.Shocking.CorrectRounds'))}</label><input type="number" name="rounds" min="0" max="99" step="1" value="${result.rounds}" /></div>`,
        ok: { label: tr('DH2.Shocking.CorrectApply'), callback: (event, b) => Object.fromEntries(new FormData(b.form).entries()) },
        rejectClose: false,
    });
    if (!data) return;
    request(message, offer.key, { fatigue: Number(data.fatigue), rounds: Number(data.rounds) });
}
