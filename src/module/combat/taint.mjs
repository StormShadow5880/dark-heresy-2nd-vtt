/**
 * Corruption and Insanity gains in the game (rules/taint.mjs): the GM dialog "Insanity & Corruption" for the selected tokens, the booking with the
 * personal log of the character (visible to the player, undo for the GM), and the log window of the sheet.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { REACH, book, emptyLog, logLine, reducersFor, resistBonus, resolveGain, takeBack } from '../rules/taint.mjs';

const FLAG = 'taintLog';
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const Dialog = () => foundry.applications.api.DialogV2;
let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | taint', e)));

export const logOf = (actor) => actor?.getFlag(SYSTEM_ID, FLAG) ?? emptyLog();
const current = (actor) => ({ corruption: Number(actor.system.corruption) || 0, insanity: Number(actor.system.insanity) || 0 });

/** Books a gain (or a signed correction) on the character and writes the log entry. Returns the entry or null (a repeated operation). */
export const awardTaint = (actor, { corruption = 0, insanity = 0, cause = '', notes = [], opId = null } = {}) =>
    enqueue(async () => {
        const res = book(logOf(actor), { corruption, insanity, current: current(actor), cause, notes, by: game.user.name, opId: opId ?? `taint:${foundry.utils.randomID(10)}`, now: Date.now(), id: foundry.utils.randomID(8) });
        if (res.duplicate) return null;
        await actor.update({ 'system.corruption': res.after.corruption, 'system.insanity': res.after.insanity, [`flags.${SYSTEM_ID}.${FLAG}`]: res.log });
        // the Corruption Track: open Malignancy and Mutation tests, the traits that follow the Corruption Bonus
        if (res.after.corruption !== res.entry.before.corruption) await (await import('./corruption.mjs')).onCorruptionChange(actor, res.entry.before.corruption, res.after.corruption);
        return res.entry;
    });

/** The GM takes a log entry back (relative to the values as they are now) */
export const undoTaint = (actor, entryId) =>
    enqueue(async () => {
        const res = takeBack(logOf(actor), entryId, current(actor));
        if (!res.entry) return null;
        await actor.update({ 'system.corruption': res.after.corruption, 'system.insanity': res.after.insanity, [`flags.${SYSTEM_ID}.${FLAG}`]: res.log });
        return res.entry;
    });

/** Own talents and the talents of the other player characters within 10 m (the target as a token; without a token only the own talents) */
function reducersOf(actor) {
    const token = actor.getActiveTokens?.()[0];
    const near = [];
    if (token && canvas?.tokens) {
        for (const t of canvas.tokens.placeables) {
            if (!t.actor || t.actor === actor || !t.actor.hasPlayerOwner) continue;
            const d = canvas.grid.measurePath([token.center, t.center]).distance;
            if (d <= REACH) near.push(talentsOf(t.actor.items));
        }
    }
    return reducersFor({ own: talentsOf(actor.items), near });
}

const numberOf = async (text) => {
    const s = String(text ?? '').trim();
    if (!s) return { total: 0, text: '0' };
    if (/^\d+$/.test(s)) return { total: Number(s), text: s };
    const roll = await new Roll(s).evaluate();
    return { total: roll.total, text: `${s} = ${roll.total}`, roll };
};

/** The GM dialog for the selected (or targeted) tokens */
export async function openTaintDialog() {
    if (!game.user.isGM) return;
    const tokens = [...(canvas?.tokens?.controlled?.length ? canvas.tokens.controlled : [...game.user.targets])].filter((t) => t.actor);
    if (!tokens.length) return ui.notifications.warn('Insanity & Corruption: select or target the tokens first.');
    const actors = [...new Map(tokens.map((t) => [t.actor.uuid, t.actor])).values()];
    const chars = Object.entries(actors[0].characteristics ?? {}).map(([k, c]) => `<option value="${esc(k)}" ${k === 'willpower' ? 'selected' : ''}>${esc(c.label ?? k)}</option>`).join('');
    const harden = actors.filter((a) => hasTalent(talentsOf(a.items), 'Harden Soul')).map((a) => `<label><input type="checkbox" name="hs-${esc(a.uuid)}"> ${esc(a.name)} uses Harden Soul</label>`).join('');
    const data = await Dialog().prompt({
        classes: ['dh-ui', 'dh-dialog'], window: { title: 'Insanity & Corruption' }, rejectClose: false, modal: false,
        content: `<p>${actors.map((a) => esc(a.name)).join(', ')}</p>
            <label>Cause <input type="text" name="cause" placeholder="Warp Shock, ritual, artefact ..."></label>
            <label>Corruption (number or dice, e.g. 1d5) <input type="text" name="corruption" value="0"></label>
            <label>Insanity (number or dice) <input type="text" name="insanity" value="0"></label>
            <label>Resistance test <select name="resist"><option value="">none</option>${chars}</select></label>
            <label>Difficulty modifier <input type="number" name="difficulty" value="0" step="10"></label>
            <label>On a passed test <select name="onSuccess"><option value="none">nothing is gained</option><option value="half">half (rounded up)</option><option value="value">a fixed value</option></select></label>
            <label>Fixed value <input type="number" name="successValue" value="0" min="0"></label>
            <label>Visibility <select name="visibility"><option value="public">public</option><option value="private">the character and the GM</option><option value="gm">GM only</option></select></label>
            ${harden}`,
        ok: { label: 'Apply', callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
    });
    if (!data) return;
    const corruption = await numberOf(data.corruption);
    const insanity = await numberOf(data.insanity);
    if (!corruption.total && !insanity.total) return ui.notifications.info('Insanity & Corruption: nothing to give.');
    const lines = [];
    for (const actor of actors) {
        let success = null;
        let testText = '';
        if (data.resist) {
            const c = actor.characteristics?.[data.resist];
            const flagellant = (await import('./flagellant.mjs')).flagellantOn(actor);
            const bonus = data.resist === 'willpower' ? resistBonus({ flagellant, corruption: corruption.total }) : 0;
            const target = Math.max(1, (Number(c?.total) || 0) + (Number(data.difficulty) || 0) + bonus);
            const check = await actor.rollCheck(target, { unnaturalKey: data.resist });
            success = check.success;
            testText = ` ${c?.label ?? data.resist} ${check.roll.total} against ${target}${bonus ? ` (Flagellant +${bonus})` : ''}: ${success ? 'passed' : 'failed'}.`;
        }
        const reducers = reducersOf(actor);
        const result = resolveGain({ corruption: corruption.total, insanity: insanity.total, success, onSuccess: data.onSuccess, successValue: data.successValue, aegis: reducers.aegis, conviction: reducers.conviction, hardenSoul: data[`hs-${actor.uuid}`] === 'on' });
        const entry = await awardTaint(actor, { corruption: result.corruption, insanity: result.insanity, cause: data.cause || 'unnamed', notes: [...(testText ? [testText.trim()] : []), ...result.notes] });
        lines.push(`<li><b>${esc(actor.name)}</b>:${esc(testText)} ${esc(entry ? logLine(entry) : 'already booked')}${result.notes.length ? ` <em>(${esc(result.notes.join('; '))})</em>` : ''}</li>`);
    }
    const content = `<div class="dh-ui dh-card"><h3>${esc(data.cause || 'Insanity & Corruption')}</h3><p>Rolled: Corruption ${esc(corruption.text)}, Insanity ${esc(insanity.text)}.</p><ul>${lines.join('')}</ul></div>`;
    const gms = game.users.filter((u) => u.isGM).map((u) => u.id);
    const owners = game.users.filter((u) => actors.some((a) => a.testUserPermission(u, 'OWNER'))).map((u) => u.id);
    await ChatMessage.create({ content, ...(data.visibility === 'gm' ? { whisper: gms } : data.visibility === 'private' ? { whisper: [...new Set([...gms, ...owners])] } : {}) });
}

/** The log window of a character (the player sees his own; the GM may take an entry back) */
export async function showTaintLog(actor) {
    const entries = logOf(actor).entries;
    const rows = entries.length ? entries.map((e) => `<li>${esc(new Date(e.at).toLocaleString())}: <b>${esc(logLine(e))}</b> (${e.before.corruption}/${e.before.insanity} → ${e.after.corruption}/${e.after.insanity}) ${esc(e.cause)}${e.notes?.length ? ` <em>${esc(e.notes.join('; '))}</em>` : ''}${e.undone ? ' <em>(taken back)</em>' : game.user.isGM ? ` <button type="button" data-undo="${esc(e.id)}">Take back</button>` : ''}</li>`).join('') : '<li><em>Nothing has been booked yet.</em></li>';
    await Dialog().wait({
        classes: ['dh-ui', 'dh-dialog'], window: { title: `Corruption and Insanity: ${actor.name}` }, rejectClose: false, modal: false,
        content: `<ul>${rows}</ul>`,
        render: (event, dialog) => dialog.element.querySelectorAll('button[data-undo]').forEach((b) => b.addEventListener('click', async () => { await undoTaint(actor, b.dataset.undo); dialog.close(); showTaintLog(actor); })),
        buttons: [{ action: 'close', label: 'Close', default: true }],
    });
}

/** The +/- button of the sheet: a gain asks about Harden Soul, every change is logged */
export async function sheetChange(actor, kind, delta, cause = 'Manual (sheet)') {
    if (delta < 0) return awardTaint(actor, { [kind]: delta, cause: 'Manual correction (sheet)' });
    if (kind === 'corruption' && hasTalent(talentsOf(actor.items), 'Harden Soul')) {
        const plain = resolveGain({ corruption: delta });
        const hard = resolveGain({ corruption: delta, hardenSoul: true });
        const pick = await Dialog().wait({
            classes: ['dh-ui', 'dh-dialog'], window: { title: 'Harden Soul' }, rejectClose: false, modal: false,
            content: `<p>${esc(actor.name)} would gain <b>${delta} Corruption</b>. With Harden Soul: <b>${hard.corruption} Corruption</b> and <b>${hard.insanity} Insanity</b> instead.</p>`,
            buttons: [{ action: 'plain', label: `Gain ${plain.corruption} Corruption`, default: true, callback: () => 'plain' }, { action: 'hard', label: `Harden Soul: ${hard.corruption} Corruption + ${hard.insanity} Insanity`, callback: () => 'hard' }],
        });
        if (!pick) return null;
        const r = pick === 'hard' ? hard : plain;
        return awardTaint(actor, { corruption: r.corruption, insanity: r.insanity, cause, notes: r.notes });
    }
    return awardTaint(actor, { [kind]: delta, cause });
}
