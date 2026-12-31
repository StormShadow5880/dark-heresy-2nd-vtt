/**
 * The Subtlety of the warband in the imperial clock (GM only): value and level, raise, lower, set, secret test, history, star system change.
 * The level shows the text of Table 8-3 and changes nothing mechanically. The data is in actions/subtlety-store.mjs (GM-owned document).
 */
import { tierKeyOf } from '../rules/subtlety-tiers.mjs';
import { tr } from '../i18n.mjs';
import { lossResult, starSystemChange, subtletyTest, tierOf } from '../rules/subtlety.mjs';
import { changeSubtlety, subtletyState, undoSubtlety } from '../actions/subtlety-store.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const Dialog = () => foundry.applications.api.DialogV2;
const gms = () => game.users.filter((u) => u.isGM).map((u) => u.id);
const whisper = (html) => ChatMessage.create({ whisper: gms(), content: `<div class="dh-ui dh-card">${html}</div>` });

/** The name and the text of the level of a value (language files) */
export const tierTexts = (value) => {
    const tier = tierOf(value);
    return { tier, name: tr(`${tierKeyOf(tier.key)}.Name`), text: tr(`${tierKeyOf(tier.key)}.Text`) };
};

/** The label of the button in the clock: "Subtlety 50 · level" (the level text is its tooltip) */
export function clockLabel() {
    const s = subtletyState();
    return { label: `Subtlety ${s?.value ?? 50} · ${tierTexts(s?.value ?? 50).name}`, tip: tierTexts(s?.value ?? 50).text };
}

const ask = async (title, fields, okLabel = 'OK') =>
    Dialog().prompt({
        classes: ['dh-ui', 'dh-dialog'], window: { title }, rejectClose: false, modal: false,
        content: fields,
        ok: { label: okLabel, callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
    });

async function setTo(to, reason, kind = 'set') {
    return changeSubtlety({ to, reason, kind, opId: `${kind}:${foundry.utils.randomID(8)}` });
}

const actions = {
    async raise() {
        const r = await ask('Raise Subtlety', '<label>Amount <input type="number" name="n" min="1" value="5"></label><label>Reason <input type="text" name="why"></label>');
        if (r) await setTo(subtletyState().value + (Number(r.n) || 0), r.why, 'raise');
    },
    async lower() {
        const r = await ask('Lower Subtlety', '<label>Amount <input type="number" name="n" min="1" value="5"></label><label>Reason <input type="text" name="why"></label><label><input type="checkbox" name="q"> The warband has a Quarantine origin (Secretive by Nature: 2 less)</label><label><input type="checkbox" name="d"> An Interrogation by a character with Delicate Interrogation (1d5 less)</label>');
        if (!r) return;
        const delicateRoll = r.d ? (await new Roll('1d5').evaluate()).total : 0;
        const res = lossResult({ amount: r.n, quarantine: !!r.q, delicate: !!r.d, delicateRoll });
        await setTo(subtletyState().value + res.delta, `${r.why || 'loss'}${res.notes.length ? ` (${res.notes.join('; ')})` : ''}`, 'lower');
    },
    async set() {
        const r = await ask('Set Subtlety', `<label>Value (0-100) <input type="number" name="n" min="0" max="100" value="${subtletyState().value}"></label><label>Reason <input type="text" name="why"></label>`);
        if (r) await setTo(Number(r.n), r.why, 'set');
    },
    async test() {
        const r = await ask('Secret Subtlety test', '<label>Modifier <input type="number" name="m" value="0" step="10"></label>', 'Roll');
        if (!r) return;
        const roll = await new Roll('1d100').evaluate();
        const res = subtletyTest({ value: subtletyState().value, roll: roll.total, modifier: Number(r.m) });
        await whisper(`<h3>Subtlety test</h3><p>${esc(`Rolled ${roll.total} against ${res.target}: ${res.passed ? 'passed' : 'failed'}.`)}</p>`);
    },
    async star() {
        const roll = await new Roll('2d10').evaluate();
        const s = subtletyState();
        const res = starSystemChange(s.value, roll.total);
        const ok = await Dialog().confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Star system change' }, content: `<p>${esc(`2d10 = ${roll.total}: Subtlety ${s.value} → ${res.to} (towards 50).`)}</p>`, rejectClose: false, modal: false });
        if (ok === true) await setTo(res.to, `Star system change (2d10 = ${roll.total})`, 'star-system');
    },
    async history() {
        const s = subtletyState();
        const rows = s.log.length ? s.log.map((e) => `<li>${esc(new Date(e.at).toLocaleString())}: ${e.before} → ${e.after} (${e.delta >= 0 ? '+' : ''}${e.delta}) ${esc(e.reason || e.kind)}${e.undone ? ' <em>(undone)</em>' : e.kind === 'undo' ? '' : ` <button type="button" data-undo="${esc(e.id)}">Undo</button>`}</li>`).join('') : '<li><em>No changes yet.</em></li>';
        await Dialog().wait({
            classes: ['dh-ui', 'dh-dialog'], window: { title: 'Subtlety history' }, rejectClose: false, modal: false,
            content: `<ul>${rows}</ul>`,
            render: (event, dialog) => dialog.element.querySelectorAll('button[data-undo]').forEach((b) => b.addEventListener('click', async () => { await undoSubtlety(b.dataset.undo); dialog.close(); })),
            buttons: [{ action: 'close', label: 'Close', default: true }],
        });
    },
};

/** The panel; it opens again after every action until it is closed */
export async function openSubtletyPanel() {
    if (!game.user.isGM) return;
    for (;;) {
        const s = subtletyState();
        const { tier, name, text } = tierTexts(s.value);
        const body = `<h3>${esc(name)}</h3><p>${esc(text)}</p>`;
        const pick = await Dialog().wait({
            classes: ['dh-ui', 'dh-dialog'], window: { title: 'Subtlety of the warband' }, rejectClose: false, modal: false,
            content: `<p><b>${s.value}</b> / 100 (${tier.from === tier.to ? `level ${tier.from}` : `level ${tier.from}-${tier.to}`})</p>${body}`,
            buttons: ['raise', 'lower', 'set', 'test', 'history', 'star'].map((a) => ({ action: a, label: { raise: 'Raise', lower: 'Lower', set: 'Set', test: 'Secret test', history: 'History', star: 'Star system change' }[a], callback: () => a })).concat([{ action: 'close', label: 'Close', default: true, callback: () => null }]),
        });
        if (!pick) return;
        await actions[pick]();
    }
}

/** A real star system change: offered by the explicit travel of the market (never by a scene or location change) */
export function registerSubtlety() {
    Hooks.on('dhStarSystemTravel', async () => {
        if (game.user !== game.users.activeGM) return;
        const ok = await Dialog().confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Star system change' }, content: '<p>The warband travelled. Is it a change of the star system? Subtlety moves 2d10 towards 50.</p>', rejectClose: false, modal: false });
        if (ok === true) await actions.star();
    });
}
