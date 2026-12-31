/**
 * Corruption tests, Malignancies and Mutations in the game (rules/corruption-track.mjs, rules/corruption-effects.mjs).
 *  - The tables 8-15 and 8-16 are private (rules/private-tables.mjs): the GM imports them as JSON into a GM-only journal entry. Without them every
 *    test stays open and says so; nothing is invented.
 *  - An open test is a flag on the actor (it survives a reload). It is claimed and resolved by the GM client only, one at a time.
 *  - Malignancy and Mutation are embedded items with their source; the characteristic changes are one Active Effect with the dice rolled once.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { PRIVATE_TABLES, tableEntries } from '../rules/private-tables.mjs';
import { MUTATION_CHARACTERISTICS, advance, checkChoice, corruptionBonus, darkSoulAvailable, drawNew, emptyTrack, freeCharacteristics, mutationHappens, nextThresholds, trackOf } from '../rules/corruption-track.mjs';
import { entryPlan, traitLevel } from '../rules/corruption-effects.mjs';
import { isExecutor } from '../actions/gm-executor.mjs';
import { chat, notify } from '../tactical/texts.mjs';

const FLAG = 'corruptionTrack';
const TABLES_FLAG = 'privateTables';
const SOCKET = `system.${SYSTEM_ID}`;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const ITEM_TYPE = { '8-15': 'malignancy', '8-16': 'mutation' };
let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | corruption', e)));

export const trackStateOf = (actor) => actor?.getFlag(SYSTEM_ID, FLAG) ?? null;
const gmIds = () => game.users.filter((u) => u.isGM).map((u) => u.id);
const ownerIds = (actor) => game.users.filter((u) => !u.isGM && actor.testUserPermission(u, 'OWNER')).map((u) => u.id);

/* ------------------------------ the private tables ------------------------------ */

const tablesDoc = () => game.journal?.find((j) => j.getFlag(SYSTEM_ID, TABLES_FLAG) !== undefined);
export const privateTables = () => (game.user.isGM ? (tablesDoc()?.getFlag(SYSTEM_ID, TABLES_FLAG) ?? {}) : {});

/** GM: stores the tables of a JSON text { "8-15": [{name,text,min,max}], "8-16": [...] } */
export async function importTables(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    const clean = {};
    for (const id of Object.keys(PRIVATE_TABLES)) {
        const entries = tableEntries({ privateTables: data }, id);
        if (entries) clean[id] = entries.map((e) => ({ name: String(e.name), text: String(e.text ?? ''), min: Number(e.min), max: Number(e.max) }));
    }
    if (!Object.keys(clean).length) throw new Error('No usable table in the file.');
    const doc = tablesDoc() ?? (await JournalEntry.create({ name: 'Private tables (GM only)', ownership: { default: CONST.DOCUMENT_OWNERSHIP_NONE }, flags: { [SYSTEM_ID]: { [TABLES_FLAG]: {} } } }));
    await doc.setFlag(SYSTEM_ID, TABLES_FLAG, { ...(doc.getFlag(SYSTEM_ID, TABLES_FLAG) ?? {}), ...clean });
    return Object.fromEntries(Object.entries(clean).map(([k, v]) => [k, v.length]));
}

/* ------------------------------ the open tests ------------------------------ */

/** Called after Corruption changed (the central booking): new open tests, the cards, the traits that follow the Corruption Bonus */
export async function onCorruptionChange(actor, before, after) {
    const current = trackStateOf(actor) ?? emptyTrack(before);
    const { state, added } = advance(current, after);
    if (state.high !== current.high || added.length || !trackStateOf(actor)) await actor.setFlag(SYSTEM_ID, FLAG, state);
    await syncTraits(actor, after);
    const to = [...gmIds(), ...ownerIds(actor)];
    for (const t of added) {
        if (t.kind === 'damned') {
            await chat({ whisper: gmIds(), speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Damned</h3><p>${esc(`${actor.name} has reached 100 Corruption: Damned. The character is out of play; nothing is removed.`)}</p></div>` });
            continue;
        }
        const text = t.kind === 'malignancy' ? `Malignancy test: Willpower ${t.modifier >= 0 ? '+' : ''}${t.modifier} (Corruption ${t.cp})` : `Mutation test: two characteristics of your choice (Corruption ${t.cp})`;
        await chat({ whisper: to, speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Corruption</h3><p>${esc(`${actor.name}: ${text}.`)}</p><div class="dh-card__foot dh-card__foot--center"><button type="button" class="dh-btn" data-corruption-check="${esc(t.id)}" data-actor="${esc(actor.uuid)}">Resolve the test</button></div></div>` });
    }
}

/** Traits that follow the Corruption Bonus (Multiple Arms, Flyer ...) */
export async function syncTraits(actor, corruption = actor.system.corruption) {
    for (const item of actor.items) {
        const spec = item.getFlag(SYSTEM_ID, 'corruptionTrait')?.spec;
        if (!spec || item.type !== 'trait') continue;
        const level = traitLevel(spec, corruption);
        if (Number(item.system.level) !== level) await item.update({ 'system.level': level });
    }
}

/** The player or GM starts a test (asks the choices on this client, the GM client does the rest) */
export async function startCheck(actorUuid, checkId) {
    const actor = await fromUuid(actorUuid);
    const check = trackStateOf(actor)?.queue.find((q) => q.id === checkId);
    if (!actor || !check) return notify.info('That test is already done.');
    const DialogV2 = foundry.applications.api.DialogV2;
    let request;
    if (check.kind === 'malignancy') {
        const target = (Number(actor.characteristics?.willpower?.total) || 0) + check.modifier;
        const ok = await DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Malignancy test' }, content: `<p>${esc(actor.name)}: Willpower test, ${check.modifier >= 0 ? '+' : ''}${check.modifier} (target ${target}). A failure rolls on the Malignancy table.</p>`, rejectClose: false, modal: false });
        if (ok !== true) return;
        request = { checkId };
    } else {
        const used = trackStateOf(actor).used ?? [];
        const free = freeCharacteristics(used);
        const dark = darkSoulAvailable(talentsOf(actor.items));
        const label = (k) => esc(actor.characteristics?.[k]?.label ?? k);
        const opts = free.map((k) => `<option value="${k}">${label(k)} (${actor.characteristics?.[k]?.total ?? '?'})</option>`).join('');
        const data = await DialogV2.wait({
            classes: ['dh-ui', 'dh-dialog'], window: { title: 'Mutation test' }, rejectClose: false, modal: false,
            content: `<p>Two different characteristics, each tested at +0. Both must pass. A characteristic that was used before is gone for good (even after a success). Used so far: ${used.length ? used.map(label).join(', ') : 'none'}.</p>
                <label>First <select name="a">${opts}</select></label><label>Second <select name="b">${opts}</select></label>`,
            buttons: [
                { action: 'test', label: 'Roll the test', default: true, callback: (event, button) => ({ chars: [button.form.elements.a.value, button.form.elements.b.value] }) },
                ...(dark ? [{ action: 'dark', label: 'Dark Soul: pass automatically (a Malignancy and +1d10 Corruption follow)', callback: () => ({ darkSoul: true }) }] : []),
            ],
        });
        if (!data) return;
        if (data.chars) { const ok = checkChoice(data.chars, used); if (!ok.ok) return notify.warn(`Mutation test: ${ok.reason}`); }
        request = { checkId, ...data };
    }
    const payload = { type: 'corruption-check', actorUuid, ...request, userId: game.user.id };
    if (isExecutor()) return enqueue(() => resolveCheck(payload));
    if (!game.users.activeGM) return notify.warn('No GM is here to resolve the test.');
    game.socket.emit(SOCKET, payload);
}

const rollSync = (f) => new Roll(f).evaluateSync().total;
const dice = async (f) => (await new Roll(f).evaluate()).total;

/** The GM client: claims the test (removes it from the queue first), then rolls and applies */
async function resolveCheck({ actorUuid, checkId, chars, darkSoul }) {
    const actor = await fromUuid(actorUuid);
    const state = trackStateOf(actor);
    const check = state?.queue.find((q) => q.id === checkId);
    if (!check) return;
    const tables = privateTables();
    const tableId = darkSoul || check.kind === 'malignancy' ? '8-15' : '8-16';
    if (!tableEntries({ privateTables: tables }, tableId)) {
        return void (await chat({ whisper: gmIds(), content: `<div class="dh-ui dh-card"><h3>Corruption</h3><p>${esc(`${PRIVATE_TABLES[tableId].title} is not imported. The test of ${actor.name} stays open. Import the tables from the Corruption window of the sheet.`)}</p></div>` }));
    }
    if (check.kind === 'mutation' && !darkSoul && !checkChoice(chars, state.used ?? []).ok) return;
    // the claim: the open test leaves the queue before anything is rolled
    const next = { ...state, queue: state.queue.filter((q) => q.id !== checkId) };
    if (check.kind === 'mutation' && !darkSoul) next.used = [...(state.used ?? []), ...chars];
    await actor.setFlag(SYSTEM_ID, FLAG, next);
    const lines = [];
    let award = null;
    if (check.kind === 'malignancy') {
        const wp = Number(actor.characteristics?.willpower?.total) || 0;
        const target = Math.max(1, wp + check.modifier);
        const r = await actor.rollCheck(target, { unnaturalKey: 'willpower' });
        lines.push(`Willpower ${r.roll.total} against ${target}: ${r.success ? 'passed, nothing happens' : 'failed'}.`);
        if (!r.success) lines.push(await drawAndApply(actor, '8-15', tables['8-15']));
    } else if (darkSoul) {
        lines.push('Dark Soul: the mutation test is passed by choice, no characteristic is used up.');
        lines.push(await drawAndApply(actor, '8-15', tables['8-15']));
        award = await dice('1d10');
        lines.push(`Corruption +1d10 = ${award}.`);
    } else {
        const rs = [];
        for (const k of chars) {
            const total = Number(actor.characteristics?.[k]?.total) || 0;
            const r = await actor.rollCheck(Math.max(1, total), { unnaturalKey: k });
            rs.push(r.success);
            lines.push(`${actor.characteristics?.[k]?.label ?? k} ${r.roll.total} against ${total}: ${r.success ? 'passed' : 'failed'}.`);
        }
        lines.push(mutationHappens(...rs) ? await drawAndApply(actor, '8-16', tables['8-16']) : 'Both passed: no mutation.');
    }
    await chat({ whisper: [...gmIds(), ...ownerIds(actor)], speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>${esc(check.kind === 'malignancy' ? 'Malignancy test' : 'Mutation test')} (${check.cp} Corruption)</h3><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>` });
    if (award) await (await import('./taint.mjs')).awardTaint(actor, { corruption: award, cause: 'Dark Soul', opId: `darksoul:${actor.uuid}:${checkId}` });
}

/** Rolls on the table (an entry the character has is rolled again) and creates the item with its effects */
async function drawAndApply(actor, tableId, entries) {
    const type = ITEM_TYPE[tableId];
    const owned = [...actor.items].filter((i) => i.type === type).map((i) => i.name);
    const picked = drawNew(entries, owned, () => rollSync('1d100'));
    const rolls = picked.rolls;
    if (!picked.entry) return `${PRIVATE_TABLES[tableId].title}: the character has every entry already; the GM decides.`;
    const entry = picked.entry;
    // the dice of a loss ("-1d10") are rolled ONCE here and stored as a plain number
    const plan = entryPlan(entry.name, { corruption: actor.system.corruption, dice: rollSync });
    const [item] = await actor.createEmbeddedDocuments('Item', [{ name: entry.name, type, system: { description: entry.text, source: 'Corruption' }, flags: { [SYSTEM_ID]: { corruptionEntry: { table: tableId, rolls, rolled: plan.stat } } } }]);
    const notes = [];
    if (Object.keys(plan.stat).length) {
        const changes = Object.entries(plan.stat).map(([k, v]) => ({ key: `system.characteristics.${k}.modifier`, mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: String(v) }));
        await actor.createEmbeddedDocuments('ActiveEffect', [{ name: entry.name, img: 'icons/svg/skull.svg', origin: item.uuid, changes, flags: { [SYSTEM_ID]: { corruptionSource: item.id } } }]);
        notes.push(Object.entries(plan.stat).map(([k, v]) => `${actor.characteristics?.[k]?.short ?? k} ${v > 0 ? '+' : ''}${v}`).join(', '));
    }
    for (const t of plan.traits) {
        if ([...actor.items].some((i) => i.type === 'trait' && i.name.toLowerCase() === t.name.toLowerCase())) { notes.push(`${t.name}: the character has it already, nothing added.`); continue; }
        await actor.createEmbeddedDocuments('Item', [{ name: t.name, type: 'trait', system: { level: t.level, source: entry.name }, flags: { [SYSTEM_ID]: { corruptionTrait: { spec: t.spec, from: item.id } } } }]);
        notes.push(`${t.name}${t.level ? ` (${t.level})` : ''}`);
    }
    if (plan.note) notes.push(plan.note);
    if (!plan.auto) notes.push('The effect is in the text of the item: apply it by hand.');
    return `${PRIVATE_TABLES[tableId].title}: ${entry.name} (roll ${rolls.at(-1)}${rolls.length > 1 ? `, earlier rolls ${rolls.slice(0, -1).join(', ')} already owned` : ''}). ${notes.join(' ')}`;
}

/* ------------------------------ windows and hooks ------------------------------ */

export async function showCorruption(actor) {
    const cp = Number(actor.system.corruption) || 0;
    const t = trackOf(cp);
    const st = trackStateOf(actor) ?? emptyTrack(cp);
    const next = nextThresholds(cp);
    const penalty = t.malignancy === null ? '—' : `${t.malignancy >= 0 ? '+' : ''}${t.malignancy}`;
    const items = (type) => [...actor.items].filter((i) => i.type === type).map((i) => `<li><b>${esc(i.name)}</b> ${esc((i.system.description ?? '').slice(0, 220))}</li>`).join('') || '<li><em>none</em></li>';
    const open = st.queue.map((q) => `<li>${esc(q.kind === 'malignancy' ? `Malignancy test at ${q.cp} (Willpower ${q.modifier >= 0 ? '+' : ''}${q.modifier})` : `Mutation test at ${q.cp}`)} <button type="button" data-corruption-check="${esc(q.id)}" data-actor="${esc(actor.uuid)}">Resolve</button></li>`).join('') || '<li><em>no open test</em></li>';
    const gm = game.user.isGM ? '<hr><label>Import the private tables (JSON file): <input type="file" name="tables" accept=".json"></label>' : '';
    await foundry.applications.api.DialogV2.wait({
        classes: ['dh-ui', 'dh-dialog'], window: { title: `Corruption: ${actor.name}` }, rejectClose: false, modal: false,
        content: `<h3 style="color:${t.color}">${esc(t.en.toUpperCase())} · Corruption ${cp}${st.damned ? ' · DAMNED' : ''}</h3>
            <p>Malignancy test modifier ${penalty}. Next Malignancy test at ${next.malignancy}, next Mutation test at ${next.mutation}. Characteristics used against mutation: ${st.used.length ? st.used.map((k) => esc(actor.characteristics?.[k]?.label ?? k)).join(', ') : 'none'}.</p>
            <h4>Open tests</h4><ul>${open}</ul><h4>Malignancies</h4><ul>${items('malignancy')}</ul><h4>Mutations</h4><ul>${items('mutation')}</ul>${gm}`,
        render: (event, dialog) => {
            dialog.element.querySelectorAll('button[data-corruption-check]').forEach((b) => b.addEventListener('click', () => { dialog.close(); startCheck(b.dataset.actor, b.dataset.corruptionCheck); }));
            dialog.element.querySelector('input[name="tables"]')?.addEventListener('change', async (ev) => {
                try {
                    const counts = await importTables(await ev.target.files[0].text());
                    notify.info(`Private tables imported: ${Object.entries(counts).map(([k, v]) => `${k}: ${v} entries`).join(', ')}.`);
                } catch (e) { notify.warn(`Import failed: ${e.message}`); }
            });
        },
        buttons: [{ action: 'close', label: 'Close', default: true }],
    });
}

export function registerCorruption() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'corruption-check' && isExecutor()) enqueue(() => resolveCheck(data));
    });
    Hooks.on('renderChatMessageHTML', (message, html) => {
        html.querySelectorAll('button[data-corruption-check]').forEach((b) => b.addEventListener('click', (ev) => { ev.preventDefault(); startCheck(b.dataset.actor, b.dataset.corruptionCheck); }));
    });
    // an effect or trait made by a Malignancy or Mutation goes with it when the GM deletes that item
    Hooks.on('deleteItem', async (item) => {
        if (!game.user.isGM || !item.parent || !['malignancy', 'mutation'].includes(item.type)) return;
        const actor = item.parent;
        const ids = [...actor.effects].filter((e) => e.getFlag(SYSTEM_ID, 'corruptionSource') === item.id).map((e) => e.id);
        if (ids.length) await actor.deleteEmbeddedDocuments('ActiveEffect', ids);
        const traits = [...actor.items].filter((i) => i.getFlag(SYSTEM_ID, 'corruptionTrait')?.from === item.id).map((i) => i.id);
        if (traits.length) await actor.deleteEmbeddedDocuments('Item', traits);
    });
}
