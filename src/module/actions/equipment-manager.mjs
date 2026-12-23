/** Equipment tests, Auspex scan request, mag boots and the function of a servo-skull on the sheet (rules/equipment-tests.mjs). Results are reported, never invented. */
import { SYSTEM_ID } from '../system-id.mjs';
import { SKULL_FUNCTIONS, chooseSkullFunction, leechReport, testSpec } from '../rules/equipment-tests.mjs';

const { DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const allowed = (actor) => game.user.isGM || actor?.isOwner;
const say = (actor, text) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${esc(text)}</p>` });
const busy = new Set();
const guard = async (key, fn) => { if (busy.has(key)) return; busy.add(key); try { return await fn(); } finally { busy.delete(key); } };

export async function runTest(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const spec = testSpec(item.name);
    if (!spec) return;
    await actor.rollSkill(spec.skill, undefined, {
        presetModifier: spec.modifier,
        onResult: async (r) => {
            if (spec.report === 'leech') {
                // the result goes to the GM only: the player learns it from the GM
                await ChatMessage.create({ whisper: ChatMessage.getWhisperRecipients('GM').map((u) => u.id), speaker: ChatMessage.getSpeaker({ actor }), content: `<p><b>${esc(actor.name)}</b> (${esc(item.name)}): ${esc(leechReport(r))}</p>` });
            }
        },
    });
}

/** The scan goes to the GM, nothing is revealed automatically */
export async function requestScan(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const note = await DialogV2.prompt({
        window: { title: `${item.name}: scan request` },
        content: '<div class="form-group"><label>What do you scan for? (life signs, movement, energy)</label><input type="text" name="n" /></div><p class="notes">Up to medium range. The GM may ask for a Tech test by distance and signal strength. Hidden tokens are never revealed automatically.</p>',
        ok: { label: 'Send to the GM', callback: (e, b) => b.form.elements.n.value },
        rejectClose: false,
        modal: false,
    });
    if (note == null) return;
    await guard(`scan:${item.uuid}`, () => ChatMessage.create({ whisper: [...ChatMessage.getWhisperRecipients('GM').map((u) => u.id), game.user.id], speaker: ChatMessage.getSpeaker({ actor }), content: `<p><b>${esc(actor.name)}</b> scans with the ${esc(item.name)}: ${esc(note || 'the surroundings')}.</p>` }));
}

export async function toggleBoots(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    await guard(`boots:${item.uuid}`, async () => {
        const on = !item.getFlag(SYSTEM_ID, 'engaged');
        await item.setFlag(SYSTEM_ID, 'engaged', on);
        await say(actor, on ? `${actor.name} engages the mag boots (one action): zero or low gravity is ignored, movement is slow.` : `${actor.name} releases the mag boots: speed is back to normal.`);
    });
}

export async function chooseSkull(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const current = item.getFlag(SYSTEM_ID, 'function') ?? null;
    const id = await DialogV2.prompt({
        window: { title: item.name },
        content: `<div class="form-group"><label>Function (exactly one)</label><select name="f">${SKULL_FUNCTIONS.map((f) => `<option value="${f.id}" ${f.id === current ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}</select></div><p class="notes">Ranges are measured from the skull. The quality of the skull may change the functions: the GM decides.</p>`,
        ok: { label: 'Set', callback: (e, b) => b.form.elements.f.value },
        rejectClose: false,
        modal: false,
    });
    const r = chooseSkullFunction(current, id);
    if (!r.ok || r.value === current) return;
    await item.setFlag(SYSTEM_ID, 'function', r.value);
    await say(actor, `${actor.name} sets the ${item.name} to: ${SKULL_FUNCTIONS.find((f) => f.id === r.value).label}.`);
}
