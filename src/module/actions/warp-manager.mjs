/**
 * Psychic Phenomena and Perils of the Warp in the chat (rules/warp-tables.mjs). A card per table result in the style of the other cards; a Phenomena result of
 * "Perils of the Warp" is followed at once by the Perils card (no second click). The tests the text demands are buttons that roll for the chosen character
 * (the selected token, else the one of the card) with the modifier of the book. The consequence itself (damage, stun, possession) stays with the GM:
 * the card shows the text with the dice as inline rolls.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { PERILS, PHENOMENA, TABLES, detectTests, isPerils, parseResult, pickResult, tableTotal, withInlineRolls } from '../rules/warp-tables.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const FLAG = 'warp';

async function tableResults(name) {
    const pack = game.packs.get(`${SYSTEM_ID}.tables`);
    const entry = pack?.index.find((e) => e.name === name) ?? (await pack?.getIndex())?.find((e) => e.name === name);
    if (!entry) return null;
    const table = await pack.getDocument(entry._id);
    return [...table.results].map((r) => ({ range: r.range, text: r.text ?? r.description ?? '' }));
}

function card({ kind, title, body, roll, total, modifier, tests }) {
    const label = kind === 'perils' ? PERILS : PHENOMENA;
    const rollText = modifier ? `${roll} ${modifier > 0 ? '+' : '−'} ${Math.abs(modifier)} = ${total}` : String(total);
    const buttons = tests.map((t, i) => `<button type="button" class="dh-btn" data-warp-test="${i}"><i class="fa-solid fa-dice-d20"></i><span>${esc(t.label)}</span></button>`).join('');
    return `<div class="dh-ui dh-card dh-card--ornate">
        <div class="dh-card__eyebrow">${esc(label)}</div>
        <h2 class="dh-card__name">${esc(title || label)}</h2>
        <div class="dh-card__sub">d100: ${esc(rollText)}</div>
        <div class="dh-rule"></div>
        <div class="dh-prose dh-prose--center">${withInlineRolls(esc(body))}</div>
        ${buttons ? `<div class="dh-rule"></div><footer class="dh-card__foot dh-card__foot--center">${buttons}</footer>` : ''}
    </div>`;
}

/** Draws a result and posts the card. A Perils result of the Phenomena table rolls the Perils table at once. */
export async function rollWarpTable(kind, { actor = null, modifier = 0 } = {}) {
    const results = await tableResults(TABLES[kind]);
    if (!results) return ui.notifications.warn(`Table "${TABLES[kind]}" could not be found.`);
    const roll = await new Roll('1d100').evaluate();
    const total = tableTotal(roll.total, modifier);
    const picked = pickResult(results, total);
    if (!picked) return;
    const { title, body } = parseResult(picked.text);
    const tests = detectTests(body);
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        rolls: [roll],
        content: card({ kind, title, body, roll: roll.total, total, modifier, tests }),
        flags: { [SYSTEM_ID]: { [FLAG]: { kind, tests, actorUuid: actor?.uuid ?? null } } },
    });
    if (kind === 'phenomena' && isPerils(picked.text)) await rollWarpTable('perils', { actor });
}

/** The character a test button rolls for: the selected token of the clicker, else the actor of the card */
function testActor(message, data) {
    const controlled = canvas?.tokens?.controlled?.map((t) => t.actor).filter(Boolean) ?? [];
    if (controlled.length === 1) return controlled[0];
    const fromUuid = data.actorUuid ? fromUuidSync(data.actorUuid) : null;
    return fromUuid ?? ChatMessage.getSpeakerActor(message.speaker);
}

export function bindWarpMessage(message, html) {
    const data = message.getFlag?.(SYSTEM_ID, FLAG);
    if (!data?.tests?.length) return;
    html.querySelectorAll('[data-warp-test]').forEach((button) => button.addEventListener('click', async (ev) => {
        ev.preventDefault();
        const test = data.tests[Number(button.dataset.warpTest)];
        const actor = testActor(message, data);
        if (!test || !actor) return ui.notifications.warn('Select a token or open the card of a character first.');
        if (!actor.isOwner && !game.user.isGM) return ui.notifications.warn('The Administratum denies your request: no permission.');
        await actor.rollCharacteristic(test.key, undefined, { presetModifier: test.modifier });
    }));
}
