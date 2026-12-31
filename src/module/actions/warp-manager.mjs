/**
 * Psychic Phenomena and Perils of the Warp in the chat (rules/warp-tables.mjs). A card per table result in the style of the other cards; a Phenomena result of
 * "Perils of the Warp" is followed at once by the Perils card (no second click). The tests the text demands are buttons that roll for the chosen character
 * (the selected token, else the one of the card) with the modifier of the book. The consequence itself (damage, stun, possession) stays with the GM:
 * the card shows the text with the dice as inline rolls.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { purityApplies, PURITY_NOTE } from '../rules/sanctic-purity.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { hasSoulBound, soulBoundOptions } from '../rules/probe-offers.mjs';
import { evaluate, planFor } from '../rules/perils-eval.mjs';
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

function card({ kind, title, body, roll, total, modifier, tests, purity = null }) {
    const label = kind === 'perils' ? PERILS : PHENOMENA;
    const rollText = modifier ? `${roll} ${modifier > 0 ? '+' : '−'} ${Math.abs(modifier)} = ${total}` : String(total);
    const purityButtons = purity ? `<button type="button" class="dh-btn dh-btn--primary" data-warp-purity="negate"><i class="fa-solid fa-hand-sparkles"></i><span>Sanctic Purity: spend a Fate point to negate</span></button>${purity.perils ? '<button type="button" class="dh-btn" data-warp-purity="perils"><span>Let it stand: roll Perils of the Warp</span></button>' : ''}` : '';
    const buttons = purityButtons + tests.map((t, i) => `<button type="button" class="dh-btn" data-warp-test="${i}"><i class="fa-solid fa-dice-d20"></i><span>${esc(t.label)}</span></button>`).join('');
    return `<div class="dh-ui dh-card dh-card--ornate">
        <div class="dh-card__eyebrow">${esc(label)}</div>
        <h2 class="dh-card__name">${esc(title || label)}</h2>
        <div class="dh-card__sub">d100: ${esc(rollText)}</div>
        <div class="dh-rule"></div>
        <div class="dh-prose dh-prose--center">${kind === 'perils' ? esc(body) : withInlineRolls(esc(body))}</div>
        ${buttons ? `<div class="dh-rule"></div><footer class="dh-card__foot dh-card__foot--center">${buttons}</footer>` : ''}
    </div>`;
}

/** Posts the card of one chosen result; a Perils result of the Phenomena table rolls the Perils table at once. */
async function postResult(kind, { actor, roll, total, modifier, text, rolls, discipline = null }) {
    const { title, body } = parseResult(text);
    const tests = detectTests(body);
    // Sanctic Purity: the player decides after seeing the result, so a Perils result waits for his answer
    const purityOn = !!actor && purityApplies({ talents: talentsOf([...actor.items]), discipline, kind });
    const purity = purityOn ? { perils: isPerils(text) } : null;
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        rolls,
        content: card({ kind, title, body, roll, total, modifier, tests, purity }),
        flags: { [SYSTEM_ID]: { [FLAG]: { kind, tests, actorUuid: actor?.uuid ?? null, purity } } },
    });
    if (kind === 'phenomena' && isPerils(text) && !purity) await rollWarpTable('perils', { actor });
    if (kind === 'perils') await evaluatePerils(actor, text);
}

/* ---------- automatic evaluation of the Perils result (rules/perils-eval.mjs) ---------- */

async function applyDirectHit(actor, action) {
    const { AssignDamageData } = await import('../rolls/assign-damage-data.mjs');
    const { Hit } = await import('../rolls/damage-data.mjs');
    const data = new AssignDamageData();
    data.actor = actor;
    data.ignoreArmour = !!action.ignoreArmour;
    const h = new Hit();
    Object.assign(h, {
        location: 'Body',
        totalDamage: action.direct ? 0 : action.amount,
        directDamage: action.direct ? action.amount : 0,
        totalPenetration: action.penetration ?? 0,
        totalFatigue: 0,
        damageType: action.damageType,
    });
    data.hit = h;
    await data.update();
    await data.finalize();
    await data.performActionAndSendToChat();
}

/** Rolls and applies what the Perils result does to the psyker; everything else is reported on the card. Once per Perils card. */
export async function evaluatePerils(actor, text) {
    const plan = planFor(text);
    if (!plan || !actor) return;
    const io = {
        roll: async (dice) => { const r = await new Roll(dice).evaluate(); return r.total; },
        test: async (char, mod) => {
            const c = actor.characteristics?.[char];
            const target = (Number(c?.total) || 0) + Number(mod || 0);
            const check = await actor.rollCheck(target);
            return { success: !!check.success, total: check.roll.total, target };
        },
        toughnessBonus: Number(actor.characteristics?.toughness?.bonus) || 0,
        willpower: Number(actor.characteristics?.willpower?.total) || 0,
    };
    const { lines, actions } = await evaluate(plan, io);
    const done = [];
    for (const a of actions) {
        try {
            if (a.kind === 'condition') {
                const { addCondition } = await import('../combat/conditions.mjs');
                const r = await addCondition(actor, { id: a.id, source: { kind: 'power', label: PERILS }, end: { type: 'fixed', unit: 'turns', amount: a.rounds } });
                done.push(r.ok ? `${a.id} applied` : `${a.id} NOT applied (${r.error}): the GM sets it by hand`);
            } else if (a.kind === 'damage') {
                await applyDirectHit(actor, a);
                done.push('damage booked (damage card with Undo)');
            } else if (a.kind === 'corruption') {
                await actor.update({ 'system.corruption': (Number(actor.system.corruption) || 0) + a.amount });
                done.push(`${a.amount} Corruption booked`);
            } else if (a.kind === 'destroy') {
                const { recordDeath, tokenOf } = await import('../combat/death-service.mjs');
                const token = tokenOf(actor);
                if (token) await recordDeath({ tokenUuid: token.uuid, eventId: `perils:${foundry.utils.randomID(8)}`, deathTrigger: 'effect', resolution: 'manual', force: true });
                done.push(token ? 'death recorded' : 'no single token found: mark the death by hand');
            }
        } catch (e) {
            console.error('Dark Heresy 2e | perils evaluation', e);
            done.push(`${a.kind} could not be applied: the GM does it by hand`);
        }
    }
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(PERILS)}</div><h2 class="dh-card__name">Evaluation</h2><div class="dh-rule"></div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}${done.length ? `<div class="dh-rule"></div><p class="dh-note"><b>Applied:</b> ${esc(done.join(' · '))}</p>` : ''}</div>`,
    });
}

const dieCard = (o, i) => { const { title, body } = parseResult(o.text); return `<div class="dh-prose dh-prose--center"><b>${esc(title || PHENOMENA)}</b> ${o.label ? `<i>${esc(o.label)}</i> ` : ''}<small>(d100 ${esc(o.roll)}${o.total !== o.roll ? ` → ${esc(o.total)}` : ''})</small><br>${esc(body.length > 160 ? `${body.slice(0, 160)}…` : body)}${isPerils(o.text) ? ' <b>→ Perils of the Warp</b>' : ''}</div><footer class="dh-card__foot dh-card__foot--center"><button type="button" class="dh-btn dh-btn--primary" data-warp-choice="${i}"><i class="fa-solid fa-hand-pointer"></i><span>Take this result</span></button></footer>`; };

/** Draws a result and posts the card. With Favored by the Warp the Phenomena are rolled twice and the player chooses. */
export async function rollWarpTable(kind, { actor = null, modifier = 0, discipline = null } = {}) {
    const results = await tableResults(TABLES[kind]);
    if (!results) return ui.notifications.warn(`Table "${TABLES[kind]}" could not be found.`);
    const favored = kind === 'phenomena' && actor && hasFavoredByTheWarp([...actor.items.map((i) => i.name), ...(actor.baseActor?.items?.map((i) => i.name) ?? [])]);
    const rolls = [await new Roll('1d100').evaluate()];
    // Soul Bound: an extra d10 may replace the tens or the units digit of the Perils roll (rules/probe-offers.mjs)
    if (kind === 'perils' && actor && hasSoulBound([...actor.items, ...(actor.baseActor?.items ?? [])])) {
        const extra = await new Roll('1d10').evaluate();
        const alt = soulBoundOptions(rolls[0].total, extra.total);
        const options = alt.map((o) => ({ roll: o.roll, total: tableTotal(o.roll, modifier), text: pickResult(results, tableTotal(o.roll, modifier))?.text ?? '', label: o.label }));
        if (options.some((o) => !o.text)) return;
        if (options.length === 1) return postResult(kind, { actor, ...options[0], modifier, rolls: [rolls[0], extra] });
        return ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            rolls: [rolls[0], extra],
            content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(PERILS)}</div><h2 class="dh-card__name">Soul Bound</h2><div class="dh-card__sub">d100 ${esc(rolls[0].total)}, extra d10 ${esc(extra.total)}: the extra die may replace one digit</div><div class="dh-rule"></div>${options.map(dieCard).join('<div class="dh-rule"></div>')}</div>`,
            flags: { [SYSTEM_ID]: { [FLAG]: { kind: 'choice', tableKind: 'perils', options, modifier, tests: [], actorUuid: actor.uuid } } },
        });
    }
    if (favored) rolls.push(await new Roll('1d100').evaluate());
    const options = rolls.map((r) => {
        const total = tableTotal(r.total, modifier);
        return { roll: r.total, total, text: pickResult(results, total)?.text ?? '' };
    });
    if (options.some((o) => !o.text)) return;
    if (!favored) return postResult(kind, { actor, ...options[0], modifier, rolls, discipline });
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        rolls,
        content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(PHENOMENA)}</div><h2 class="dh-card__name">Favored by the Warp</h2><div class="dh-card__sub">Two rolls: choose one result</div><div class="dh-rule"></div>${options.map(dieCard).join('<div class="dh-rule"></div>')}</div>`,
        flags: { [SYSTEM_ID]: { [FLAG]: { kind: 'choice', options, modifier, tests: [], actorUuid: actor.uuid, discipline } } },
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
        await postResult(data.tableKind ?? 'phenomena', { actor, ...picked, modifier: data.modifier ?? 0, rolls: [], discipline: data.discipline ?? null });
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

/** Sanctic Purity: the buttons of a result card; once, the Fate point is spent only here */
export function bindSanctic(message, html) {
    const data = message.getFlag?.(SYSTEM_ID, FLAG);
    if (!data?.purity) return;
    const buttons = [...html.querySelectorAll('[data-warp-purity]')];
    if (message.getFlag(SYSTEM_ID, 'purityDone')) return buttons.forEach((b) => { b.disabled = true; });
    buttons.forEach((button) => button.addEventListener('click', async (ev) => {
        ev.preventDefault();
        const actor = data.actorUuid ? await fromUuid(data.actorUuid) : ChatMessage.getSpeakerActor(message.speaker);
        if (!actor || (!actor.isOwner && !game.user.isGM)) return ui.notifications.warn('The Administratum denies your request: no permission.');
        if (message.getFlag(SYSTEM_ID, 'purityDone')) return;
        if (button.dataset.warpPurity === 'negate' && Number(actor.system.fate?.value ?? 0) < 1) return ui.notifications.warn('Sanctic Purity: no Fate point left.');
        // marked first: a double click or a second window cannot answer twice
        await message.setFlag(SYSTEM_ID, 'purityDone', button.dataset.warpPurity);
        buttons.forEach((b) => { b.disabled = true; });
        if (button.dataset.warpPurity === 'negate') {
            const spent = await actor.spendFate({ label: 'Sanctic Purity', requestId: `purity:${message.id}` });
            await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Sanctic Purity</h3><p>${esc(PURITY_NOTE)}</p>${spent ? '' : '<p><em>The Fate point could not be booked: check the sheet.</em></p>'}</div>` });
        } else if (data.purity.perils) await rollWarpTable('perils', { actor });
    }));
}
