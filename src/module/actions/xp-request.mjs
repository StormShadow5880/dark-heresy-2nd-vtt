/** The Award EP button for a player: a request to the GM (rules/xp-request.mjs). The GM approves (optionally with another amount) or rejects on the chat card. */
import { SYSTEM_ID } from '../system-id.mjs';
import { awardExperience } from '../rules/experience.mjs';
import { decide, logNote, newRequest } from '../rules/xp-request.mjs';

const { DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const FLAG = 'xpRequest';
const gms = () => game.users.filter((u) => u.isGM).map((u) => u.id);

function cardHtml(r) {
    const head = `<div class="dh-card__eyebrow">Experience request</div><h2 class="dh-card__name">${esc(r.actorName)}: ${esc(r.amount)} EP</h2><div class="dh-card__sub">${esc(r.userName)}</div><div class="dh-rule"></div><p class="dh-note">${esc(r.note)}</p>`;
    if (r.status === 'approved') return `<div class="dh-ui dh-card dh-card--ornate">${head}<p class="dh-note"><b>Approved</b> by ${esc(r.decidedBy)}: ${esc(r.granted)} EP awarded.</p></div>`;
    if (r.status === 'rejected') return `<div class="dh-ui dh-card dh-card--ornate">${head}<p class="dh-note"><b>Rejected</b> by ${esc(r.decidedBy)}.</p></div>`;
    return `<div class="dh-ui dh-card dh-card--ornate">${head}<div class="dh-rule"></div>
        <div class="form-group"><label>EP to award (GM)</label><input type="number" min="1" step="1" value="${esc(r.amount)}" data-xp-amount /></div>
        <footer class="dh-card__foot dh-card__foot--center">
            <button type="button" class="dh-btn dh-btn--primary" data-xp-decision="approve"><i class="fa-solid fa-check"></i><span>Approve</span></button>
            <button type="button" class="dh-btn" data-xp-decision="reject"><i class="fa-solid fa-xmark"></i><span>Reject</span></button>
        </footer></div>`;
}

/** The player files the request */
export async function requestExperience(actor) {
    if (!actor?.isOwner) return ui.notifications.warn('The Administratum denies your request: no permission.');
    if (!game.users.some((u) => u.isGM && u.active)) ui.notifications.info('No GM is online: the request waits on the chat card until a GM approves it.');
    const input = await DialogV2.prompt({
        window: { title: 'Request Experience' },
        content: '<div class="dossier-dialog"><div class="form-group"><label>Amount (EP)</label><input type="number" name="amount" min="1" step="1" /></div><div class="form-group"><label>What for?</label><input type="text" name="note" /></div><p class="notes">The request goes to the GM. The EP are only added when the GM approves.</p></div>',
        ok: { label: 'Send to the GM', callback: (e, b) => ({ amount: b.form.elements.amount.value, note: b.form.elements.note.value }) },
        rejectClose: false,
        modal: false,
    });
    if (!input) return;
    const made = newRequest({ ...input, actorUuid: actor.uuid, actorName: actor.name, userId: game.user.id, userName: game.user.name });
    if (!made.ok) return ui.notifications.warn(made.reason);
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        whisper: [...new Set([...gms(), game.user.id])],
        content: cardHtml(made.request),
        flags: { [SYSTEM_ID]: { [FLAG]: made.request } },
    });
    ui.notifications.info('Your EP request was sent to the GM.');
}

/** The GM decides on the card (once) */
export function bindXpRequestMessage(message, html) {
    const request = message.getFlag?.(SYSTEM_ID, FLAG);
    if (!request || request.status !== 'open') return;
    html.querySelectorAll('[data-xp-decision]').forEach((button) => {
        if (!game.user.isGM) { button.closest('footer')?.remove(); html.querySelector('[data-xp-amount]')?.closest('.form-group')?.remove(); return; }
        button.addEventListener('click', async (ev) => {
            ev.preventDefault();
            html.querySelectorAll('[data-xp-decision]').forEach((b) => { b.disabled = true; });
            await decideXpRequest(message, { approve: button.dataset.xpDecision === 'approve', amount: html.querySelector('[data-xp-amount]')?.value });
        });
    });
}

/** The open EP requests (chat cards that wait for a GM), oldest first: for the GM dashboard */
export function openXpRequests() {
    return game.messages.contents.map((message) => ({ message, request: message.getFlag?.(SYSTEM_ID, FLAG) })).filter((x) => x.request?.status === 'open').sort((a, b) => (a.message.timestamp ?? 0) - (b.message.timestamp ?? 0));
}

/** The GM decides on a request (the card in the chat and the dashboard use this one path): claim first (one decision), then award */
export async function decideXpRequest(message, { approve, amount = null }) {
    if (!game.user.isGM) return { ok: false, reason: 'GM only' };
    const fresh = message.getFlag(SYSTEM_ID, FLAG);
    const d = decide(fresh, { approve, by: game.user.name, amount });
    if (!d.ok) { ui.notifications.warn(d.reason); return d; }
    await message.update({ content: cardHtml(d.request), flags: { [SYSTEM_ID]: { [FLAG]: d.request } } });
    if (!approve) return d;
    const actor = await fromUuid(d.request.actorUuid);
    const ok = actor ? await awardExperience(actor, { amount: d.award, note: logNote(d.request) }) : false;
    if (!ok) {
        await message.update({ content: cardHtml(fresh), flags: { [SYSTEM_ID]: { [FLAG]: fresh } } });
        ui.notifications.error('The EP could not be awarded: the request is open again.');
        return { ok: false, reason: 'award failed' };
    }
    return d;
}
