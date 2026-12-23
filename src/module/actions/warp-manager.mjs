/**
 * Psychic Phenomena and Perils of the Warp in the chat (rules/warp-tables.mjs). A card per table result in the style of the other cards; a Phenomena result of
 * "Perils of the Warp" is followed at once by the Perils card (no second click). The tests the text demands are buttons that roll for the chosen character
 * (the selected token, else the one of the card) with the modifier of the book. The consequence itself (damage, stun, possession) stays with the GM:
 * the card shows the text with the dice as inline rolls.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { PERILS, PHENOMENA, TABLES, chooseOne, detectTests, hasFavoredByTheWarp, isPerils, parseResult, pickResult, tableTotal, withInlineRolls } from '../rules/warp-tables.mjs';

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

/** Posts the card of one chosen result; a Perils result of the Phenomena table rolls the Perils table at once. */
async function postResult(kind, { actor, roll, total, modifier, text, rolls }) {
    const { title, body } = parseResult(text);
    const tests = detectTests(body);
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        rolls,
        content: card({ kind, title, body, roll, total, modifier, tests }),
        flags: { [SYSTEM_ID]: { [FLAG]: { kind, tests, actorUuid: actor?.uuid ?? null } } },
    });
    if (kind === 'phenomena' && isPerils(text)) await rollWarpTable('perils', { actor });
}

const dieCard = (o, i) => { const { title, body } = parseResult(o.text); return `<div class="dh-prose dh-prose--center"><b>${esc(title || PHENOMENA)}</b> <small>(d100 ${esc(o.roll)}${o.total !== o.roll ? ` → ${esc(o.total)}` : ''})</small><br>${esc(body.length > 160 ? `${body.slice(0, 160)}…` : body)}${isPerils(o.text) ? ' <b>→ Perils of the Warp</b>' : ''}</div><footer class="dh-card__foot dh-card__foot--center"><button type="button" class="dh-btn dh-btn--primary" data-warp-choice="${i}"><i class="fa-solid fa-hand-pointer"></i><span>Take this result</span></button></footer>`; };

/** Draws a result and posts the card. With Favored by the Warp the Phenomena are rolled twice and the player chooses. */
export async function rollWarpTable(kind, { actor = null, modifier = 0 } = {}) {
    const results = await tableResults(TABLES[kind]);
    if (!results) return ui.notifications.warn(`Table "${TABLES[kind]}" could not be found.`);
    const favored = kind === 'phenomena' && actor && hasFavoredByTheWarp(actor.items.map((i) => i.name));
    const rolls = [await new Roll('1d100').evaluate()];
    if (favored) rolls.push(await new Roll('1d100').evaluate());
    const options = rolls.map((r) => {
        const total = tableTotal(r.total, modifier);
        return { roll: r.total, total, text: pickResult(results, total)?.text ?? '' };
    });
    if (options.some((o) => !o.text)) return;
    if (!favored) return postResult(kind, { actor, ...options[0], modifier, rolls });
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        rolls,
        content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(PHENOMENA)}</div><h2 class="dh-card__name">Favored by the Warp</h2><div class="dh-card__sub">Two rolls: choose one result</div><div class="dh-rule"></div>${options.map(dieCard).join('<div class="dh-rule"></div>')}</div>`,
        flags: { [SYSTEM_ID]: { [FLAG]: { kind: 'choice', options, modifier, tests: [], actorUuid: actor.uuid } } },
    });
}

/** The player takes one of the two results: once, then the effect goes on (Perils: at once) */
export function bindWarpChoice(message, html) {
    const data = message.getFlag?.(SYSTEM_ID, FLAG);
    if (data?.kind !== 'choice') return;
    const buttons = [...html.querySelectorAll('[data-warp-choice]')];
    if (message.getFlag(SYSTEM_ID, 'warpChosen') != null) return buttons.forEach((b) => { b.disabled = true; });
    buttons.forEach((button) => button.addEventListener('click', async (ev) => {
        ev.preventDefault();
        const actor = data.actorUuid ? fromUuidSync(data.actorUuid) : ChatMessage.getSpeakerActor(message.speaker);
        if (actor && !actor.isOwner && !game.user.isGM) return ui.notifications.warn('The Administratum denies your request: no permission.');
        if (message.getFlag(SYSTEM_ID, 'warpChosen') != null) return;
        const picked = chooseOne(data.options, button.dataset.warpChoice);
        if (!picked) return;
        buttons.forEach((b) => { b.disabled = true; });
        await message.setFlag(SYSTEM_ID, 'warpChosen', Number(button.dataset.warpChoice));
        await postResult('phenomena', { actor, ...picked, modifier: data.modifier ?? 0, rolls: [] });
    }));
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
