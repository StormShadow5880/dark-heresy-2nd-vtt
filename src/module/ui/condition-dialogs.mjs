/** Dialogs for conditions: add, correct (GM), end, treat Bleeding, put out Burning. Everything that changes the combat goes through combat/conditions.mjs. */
import { SYSTEM_ID } from '../system-id.mjs';
import { CONDITION_IDS, SOURCE_KINDS, newCondition } from '../rules/conditions.mjs';
import { addCondition, conditionsOf, requestTry } from '../combat/conditions.mjs';
import { tr } from '../i18n.mjs';

const { DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const options = (list, labelOf, selected) => list.map((v) => `<option value="${esc(v)}"${v === selected ? ' selected' : ''}>${esc(labelOf(v))}</option>`).join('');
const field = (label, input) => `<div class="form-group"><label>${esc(label)}</label><div class="form-fields">${input}</div></div>`;
const endChoices = ['default', 'turns', 'minutes', 'manual'];
const endLabel = (v) => tr(`DH2.Conditions.Add.${{ default: 'Default', turns: 'Turns', minutes: 'Minutes', manual: 'Manual' }[v]}`);

const endOf = (data) => {
    if (data.ending === 'turns') return { type: 'fixed', unit: 'turns', amount: data.amount };
    if (data.ending === 'minutes') return { type: 'fixed', unit: 'minutes', amount: data.amount };
    if (data.ending === 'manual') return { type: 'manual' };
    return null;
};

export async function openAddCondition(actor) {
    const data = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: tr('DH2.Conditions.Add.Title') },
        content: [
            field(tr('DH2.Conditions.Add.Condition'), `<select name="id">${options(CONDITION_IDS, (v) => tr(`DH2.Conditions.Label.${v}`))}</select>`),
            field(tr('DH2.Conditions.Add.Kind'), `<select name="kind">${options(SOURCE_KINDS, (v) => tr(`DH2.Conditions.Source.${v}`), 'manual')}</select>`),
            field(tr('DH2.Conditions.Add.SourceLabel'), '<input type="text" name="label" />'),
            field(tr('DH2.Conditions.Add.Ending'), `<select name="ending">${options(endChoices, endLabel)}</select>`),
            field(tr('DH2.Conditions.Add.Amount'), '<input type="number" name="amount" min="1" step="1" />'),
        ].join(''),
        ok: { label: tr('DH2.Conditions.Panel.Add'), callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
        rejectClose: false,
    });
    if (!data) return;
    const result = await addCondition(actor, { id: data.id, source: { kind: data.kind, label: data.label }, end: endOf(data) });
    if (result.ok) return ui.notifications.info(tr('DH2.Conditions.Add.Created', { label: tr(`DH2.Conditions.Label.${data.id}`), name: actor.name }));
    ui.notifications.warn(result.error === 'duration' ? tr('DH2.Conditions.Add.NeedDuration') : result.error === 'stacks' ? tr('DH2.Conditions.Add.Stacks', { name: actor.name }) : tr('DH2.Conditions.Add.Unknown'));
}

/** GM: correct the source and the ending of a condition at any time */
export async function openCorrectCondition(actor, effectId) {
    if (!game.user.isGM) return;
    const c = conditionsOf(actor).find((x) => x.effectId === effectId);
    if (!c) return;
    const fixedEnd = c.id === 'burning' || c.id === 'bleeding';
    const end = c.flag.end ?? {};
    const current = end.type === 'fixed' ? (end.unit === 'minutes' ? 'minutes' : 'turns') : end.type === 'manual' ? 'manual' : 'default';
    const amount = end.unit === 'turns' ? end.remaining : end.amount;
    const data = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: tr('DH2.Conditions.Correct.Title', { label: tr(`DH2.Conditions.Label.${c.id}`) }) },
        content: [
            field(tr('DH2.Conditions.Add.Kind'), `<select name="kind">${options(SOURCE_KINDS, (v) => tr(`DH2.Conditions.Source.${v}`), c.flag.source?.kind)}</select>`),
            field(tr('DH2.Conditions.Add.SourceLabel'), `<input type="text" name="label" value="${esc(c.flag.source?.label)}" />`),
            fixedEnd ? '' : field(tr('DH2.Conditions.Add.Ending'), `<select name="ending">${options(['turns', 'minutes', 'manual'], endLabel, current === 'default' ? 'manual' : current)}</select>`),
            fixedEnd ? '' : field(tr('DH2.Conditions.Add.Amount'), `<input type="number" name="amount" min="1" step="1" value="${esc(amount ?? '')}" />`),
        ].join(''),
        ok: { label: tr('DH2.Conditions.Panel.Correct'), callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
        rejectClose: false,
    });
    if (!data) return;
    let flag = { ...c.flag, source: { ...c.flag.source, kind: data.kind, label: String(data.label ?? '').trim() } };
    if (!fixedEnd) {
        const made = newCondition({ id: c.id, source: flag.source, end: endOf(data), now: { worldTime: game.time?.worldTime } });
        if (!made.ok) return ui.notifications.warn(tr('DH2.Conditions.Add.NeedDuration'));
        flag = made.flag;
    }
    await actor.effects.get(effectId)?.update({ [`flags.${SYSTEM_ID}.condition`]: flag });
    ui.notifications.info(tr('DH2.Conditions.Correct.Saved', { label: tr(`DH2.Conditions.Label.${c.id}`) }));
}

export async function confirmEndCondition(actor, effectId) {
    const c = conditionsOf(actor).find((x) => x.effectId === effectId);
    if (!c) return;
    const label = tr(`DH2.Conditions.Label.${c.id}`);
    const ok = await DialogV2.confirm({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: tr('DH2.Conditions.Panel.End') },
        content: `<p>${esc(tr('DH2.Conditions.Panel.EndConfirm', { label, name: actor.name }))}</p>`,
        rejectClose: false,
        modal: false,
    });
    if (ok === true) await actor.effects.get(effectId)?.delete();
}

/** Bleeding: who tries (the character itself or another one of the combat), then the GM rolls the Medicae test */
export async function openTreat(actor) {
    const others = (game.combat?.combatants?.contents ?? []).map((c) => c.actor).filter((a) => a && a.uuid !== actor.uuid);
    let treater = null;
    if (others.length) {
        const pick = await DialogV2.prompt({
            classes: ['dh-ui', 'dh-dialog'],
            window: { title: tr('DH2.Conditions.Panel.Treat') },
            content: field(tr('DH2.Conditions.Panel.Treat'), `<select name="who"><option value="">${esc(actor.name)}</option>${others.map((a) => `<option value="${esc(a.uuid)}">${esc(a.name)}</option>`).join('')}</select>`),
            ok: { label: tr('DH2.Conditions.Panel.Treat'), callback: (event, button) => new FormData(button.form).get('who') },
            rejectClose: false,
        });
        if (pick === null || pick === undefined) return;
        treater = pick ? others.find((a) => a.uuid === pick) : null;
    }
    requestTry('treat', actor, treater);
}

/** Burning: a full action, so the question comes first (opening and cancelling costs nothing) */
export async function confirmExtinguish(actor) {
    const ok = await DialogV2.confirm({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: tr('DH2.Conditions.Panel.Extinguish') },
        content: `<p>${esc(tr('DH2.Conditions.End.Extinguish'))}</p>`,
        rejectClose: false,
        modal: false,
    });
    if (ok === true) requestTry('extinguish', actor);
}
