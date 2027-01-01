/**
 * Using drugs from the character sheet (rules/drug-use.mjs): load a drug into an Inhaler/Injector, use it (Half Action from the inhaler, else Full Action),
 * the timed effect on the character, the few immediate effects the text states, and a chat card with the text for everything else.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { administration, afterUse, effectDuration, immediateEffects, isInhaler, parseDuration } from '../rules/drug-use.mjs';

const FLAG = 'loadedIn';
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const plain = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const dialogs = () => foundry.applications.api.DialogV2;

export const inhalersOf = (actor) => [...(actor?.items ?? [])].filter(isInhaler);

/** The inhaler/injector the drug sits in (null when none, or when that item is gone) */
export function loadedInhaler(actor, drug) {
    const id = drug?.getFlag?.(SYSTEM_ID, FLAG);
    return id ? (inhalersOf(actor).find((i) => i.id === id) ?? null) : null;
}

/** For the sheet row */
export function drugView(actor, item) {
    if (!['drug', 'consumable'].includes(item.type)) return null;
    const owner = !!actor.isOwner;
    const loaded = item.type === 'drug' ? loadedInhaler(actor, item) : null;
    return { canUse: owner, canLoad: owner && item.type === 'drug' && !loaded && inhalersOf(actor).length > 0, canUnload: owner && !!loaded, loadedIn: loaded?.name ?? '' };
}

const pick = (actor, inhalers) => {
    if (inhalers.length === 1) return inhalers[0];
    const options = inhalers.map((i) => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('');
    return dialogs().wait({
        window: { title: 'Load into which Inhaler/Injector?' },
        content: `<label>Inhaler/Injector <select name="inhaler">${options}</select></label>`,
        buttons: [
            { action: 'ok', label: 'Load', default: true, callback: (event, button) => inhalers.find((i) => i.id === button.form.elements.inhaler.value) },
            { action: 'cancel', label: 'Cancel', callback: () => null },
        ],
        rejectClose: false,
    });
};

export async function loadDrug(actor, drug) {
    const inhalers = inhalersOf(actor);
    if (!inhalers.length) return ui.notifications.warn('You need an Inhaler/Injector (a tool) to load a drug.');
    const target = await pick(actor, inhalers);
    if (!target) return;
    await drug.setFlag(SYSTEM_ID, FLAG, target.id);
    ui.notifications.info(`${drug.name} is loaded in ${target.name}: using it takes a Half Action.`);
}

export async function unloadDrug(actor, drug) {
    if (drug.getFlag(SYSTEM_ID, FLAG)) await drug.unsetFlag(SYSTEM_ID, FLAG);
}

async function applyImmediate(actor, effects) {
    const { conditionsOf } = await import('./condition-list.mjs');
    const { applyFatigue } = await import('./conditions.mjs');
    const done = [];
    for (const e of effects) {
        if (e.type === 'fatigue') {
            if (e.value < 0) await actor.update({ 'system.fatigue.value': Math.max(0, (Number(actor.system?.fatigue?.value) || 0) + e.value) });
            else await applyFatigue(actor, e.value);
            done.push(e.text);
        } else if (e.type === 'remove') {
            const found = conditionsOf(actor).find((c) => c.id === e.condition);
            if (found?.effect) { await found.effect.delete(); done.push(e.text); }
            else done.push(`${e.text} (no such condition on the character)`);
        }
    }
    return done;
}

export async function useDrug(actor, item) {
    if (!['drug', 'consumable'].includes(item.type)) return;
    const loaded = item.type === 'drug' ? loadedInhaler(actor, item) : null;
    const how = administration({ type: item.type, loadedIn: loaded?.name ?? '' });
    const text = plain(item.system?.description);
    const duration = parseDuration(text);
    const immediate = immediateEffects(item.name);
    const lines = [`<p><b>${esc(how.label)}</b></p>`];
    if (duration) lines.push(`<p>Duration: ${esc(duration.formula)} ${esc(duration.unit)} (rolled now)</p>`);
    if (immediate.length) lines.push(`<p>Applied at once: ${immediate.map((e) => esc(e.text)).join('; ')}.</p>`);
    lines.push(`<p class="hint">${esc(text)}</p>`, '<p class="hint">Everything else in the text is applied by hand.</p>');
    const { guardAction } = await import('./action-account.mjs');
    const ok = await dialogs().confirm({ window: { title: `Use ${item.name}` }, content: lines.join(''), yes: { label: 'Use' }, no: { label: 'Cancel' }, rejectClose: false });
    if (!ok) return;
    // the action is booked first: when the action account refuses, nothing is used up
    if (how.cost !== null && !(await guardAction(actor, { name: `Use ${item.name}`, cost: how.cost }))) return;
    const used = afterUse(item.system?.quantity);
    if (used.gone) await item.delete(); else await item.update({ 'system.quantity': used.left });
    let rolled = null;
    if (duration) {
        const roll = await new Roll(duration.formula).evaluate();
        rolled = { total: roll.total, unit: duration.unit };
        await actor.createEmbeddedDocuments('ActiveEffect', [{
            name: item.name,
            img: item.img,
            description: text,
            origin: actor.uuid,
            duration: effectDuration(roll.total, duration.unit),
            flags: { [SYSTEM_ID]: { drug: { name: item.name, rolled: roll.total, unit: duration.unit } } },
        }]);
    }
    const done = await applyImmediate(actor, immediate);
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(actor.name)} uses ${esc(item.name)}</div>`
            + `<p class="dh-note">${esc(how.label)}</p>`
            + (rolled ? `<p class="dh-note">Lasts ${rolled.total} ${esc(rolled.unit)}.</p>` : '')
            + done.map((d) => `<p class="dh-note">${esc(d)}.</p>`).join('')
            + `<p class="dh-note">${esc(text)}</p></div>`,
    });
}
