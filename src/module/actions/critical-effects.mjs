/**
 * Critical effects on the chat cards: the button "Apply effects" on a card whose critical entry has structured consequences (Fatigue, Stunned,
 * Bleeding, rules/critical-effects.mjs). The preview shows condition, duration and the rest of the entry before anything is applied; the
 * consequences go through the existing functions (applyFatigue, addCondition) and run once on the GM executor (actions/gm-executor.mjs).
 * The process itself is critical-effects-flow.mjs. Everything else the entry says stays text on the card.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { ASSIGN } from './damage-undo.mjs';
import { criticalOffersOf, criticalOpId, effectKey, effectsOf, planOf } from '../rules/critical-effects.mjs';
import { criticalTextById } from '../rules/critical-damage.mjs';
import { criticalEffectsFlow } from './critical-effects-flow.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from './gm-executor.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
const FLAG = 'criticalEffects';
const ATTACK = 'attack';
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | critical effects', e)));

const actorOf = async (uuid) => {
    const doc = await fromUuid(uuid);
    return doc?.actor ?? doc ?? null;
};
const offersOfMessage = (message) => criticalOffersOf({ assign: message.getFlag(SYSTEM_ID, ASSIGN), attack: message.getFlag(SYSTEM_ID, ATTACK) });
const chat = (actor, lines) =>
    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(tr('DH2.CriticalEffects.Title'))}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>`,
    });

function envFor(message, offer, actor) {
    const opId = criticalOpId(message.id, offer.key);
    return {
        opId,
        entryId: offer.entryId,
        label: tr('DH2.CriticalEffects.SourceLabel', { id: offer.entryId }),
        targetName: actor.name,
        stored: () => message.getFlag(SYSTEM_ID, FLAG)?.[offer.key] ?? null,
        store: (state) => message.update({ [`flags.${SYSTEM_ID}.${FLAG}.${offer.key}`]: state }),
        offer: () => offersOfMessage(message).some((o) => o.key === offer.key && o.entryId === offer.entryId),
        fatigue: async (n) => (await import('../combat/conditions.mjs')).applyFatigue(actor, n),
        stun: async (rounds, source) => {
            const { addCondition } = await import('../combat/conditions.mjs');
            const made = await addCondition(actor, { id: 'stunned', source, end: { type: 'fixed', unit: 'turns', amount: rounds } });
            if (!made.ok) throw new Error(`stunned: ${made.error}`);
        },
        bleed: async (source) => {
            const { addCondition } = await import('../combat/conditions.mjs');
            const made = await addCondition(actor, { id: 'bleeding', source, end: null });
            if (!made.ok && made.error !== 'stacks') throw new Error(`bleeding: ${made.error}`);
            return made;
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
    return criticalEffectsFlow(envFor(message, offer, actor), { amounts: data.amounts });
}

const shared = (data) => enqueue(() => runOnce({ id: data.opId, kind: 'critical-effects', label: 'Critical effects' }, () => run(data)));

function request(message, key, amounts) {
    const data = { type: 'criticalEffects', messageId: message.id, key, userId: game.user.id, amounts, opId: criticalOpId(message.id, key) };
    if (isExecutor()) return shared(data);
    if (!hasGM()) return ui.notifications.warn(tr('DH2.CriticalEffects.NoGM'));
    return sendRequest(data);
}

export function registerCriticalEffects() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'criticalEffects' && isExecutor()) shared(data);
    });
}

const describe = (step) =>
    step.kind === 'fatigue' ? tr('DH2.CriticalEffects.LineFatigue', { n: step.amount ?? step.dice })
    : step.kind === 'stunned' ? tr('DH2.CriticalEffects.LineStunned', { n: step.amount ?? step.dice })
    : tr('DH2.CriticalEffects.LineBleeding');

/** The preview: condition, duration, the rest of the entry; amounts that are only a die are entered here */
async function previewDialog(offer, state) {
    const plan = planOf(offer.entryId, state ?? {});
    const rows = plan.map((s) => {
        const input = s.needsInput ? `<input type="number" name="${esc(s.key)}" min="1" max="99" step="1" required placeholder="${esc(s.dice)}" style="width:5em" />` : '';
        return `<li>${esc(describe(s))} ${input ? `<span class="dh-note">${esc(tr('DH2.CriticalEffects.EnterAmount', { dice: s.dice }))}</span> ${input}` : ''}${s.applied ? ` <em>${esc(tr('DH2.CriticalEffects.AlreadyApplied'))}</em>` : ''}</li>`;
    });
    const { DialogV2 } = foundry.applications.api;
    const data = await DialogV2.prompt({
        window: { title: tr('DH2.CriticalEffects.PreviewTitle', { name: offer.label }) },
        content: `<p>${esc(tr('DH2.CriticalEffects.PreviewIntro'))}</p><ul>${rows.join('')}</ul>
            <p class="dh-note"><b>${esc(tr('DH2.CriticalEffects.RestOfEntry'))}</b><br>${esc(criticalTextById(offer.entryId) ?? '')}</p>
            <p class="dh-note">${esc(tr('DH2.CriticalEffects.TextStaysText'))}</p>`,
        ok: { label: tr('DH2.CriticalEffects.Apply'), callback: (event, b) => Object.fromEntries(new FormData(b.form).entries()) },
        rejectClose: false,
    });
    return data ?? null;
}

/** Called for every rendered chat message */
export function bindCriticalEffectsMessage(message, html) {
    const offers = offersOfMessage(message);
    const card = html.querySelector('.dh-card');
    if (!offers.length || !card) return;
    const results = message.getFlag(SYSTEM_ID, FLAG) ?? {};
    const foot = document.createElement('div');
    foot.className = 'dh-card__foot dh-card__foot--center dh-critical-effects';
    for (const offer of offers) {
        const state = results[offer.key];
        const open = planOf(offer.entryId, state ?? {}).some((s) => !s.applied);
        const row = document.createElement('p');
        if (state && !open) {
            row.className = 'dh-note';
            row.textContent = tr('DH2.CriticalEffects.AppliedMark', { name: offer.label });
        } else {
            const actor = (() => { try { const d = fromUuidSync(offer.targetUuid); return d?.actor ?? d; } catch { return null; } })();
            if (!game.user.isGM && !actor?.isOwner) continue;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'dh-btn';
            b.innerHTML = `<i class="fa-solid fa-skull" aria-hidden="true"></i><span>${esc(tr('DH2.CriticalEffects.Button', { name: offer.label }))}</span>`;
            b.addEventListener('click', async (ev) => {
                ev.preventDefault();
                b.disabled = true;
                const entered = await previewDialog(offer, state);
                if (!entered) { b.disabled = false; return; }
                const amounts = state?.amounts ?? Object.fromEntries(effectsOf(offer.entryId).map((e, i) => [effectKey(e, i), entered[effectKey(e, i)]]).filter(([, v]) => v !== undefined));
                request(message, offer.key, amounts);
            });
            row.append(b);
        }
        foot.append(row);
    }
    card.append(foot);
}
