/**
 * The Fear request (rules/fear-request.mjs): the GM names a creature with Fear (X) as the source (entry of its action list), a chat card
 * asks for the test, every player rolls for their characters, the GM for all player characters. The result is written to the card (GM client).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { immuneToMind } from '../rules/rule-gaps.mjs';
import { toRuleDegrees } from '../rules/degrees.mjs';
import { JADED_SKIP, JADED_TEST, JADED_TEXT, fearModifier, fearTableBonus, strongestFear } from '../rules/probe-offers.mjs';
import { bulwarkDamage, fearRow, rowText, stillToRoll } from '../rules/fear-request.mjs';
import { isExecutor } from '../actions/gm-executor.mjs';
import { applyDirectDamage } from './conditions.mjs';
import { chat, notify } from '../tactical/texts.mjs';

const FLAG = 'fearRequest';
const SOCKET = `system.${SYSTEM_ID}`;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const traitsOf = (actor) => [...(actor?.items ?? [])].filter((i) => i.type === 'trait');

/** Has the creature a Fear (X) trait? (the entry of the GM list) */
export const fearLevelOf = (actor) => strongestFear([{ name: actor?.name, traits: traitsOf(actor).map((i) => ({ name: i.name, level: i.system?.level })) }])?.level ?? 0;

const view = (data) => {
    const rows = Object.entries(data.rows ?? {}).map(([uuid, r]) => `<li><b>${esc(r.name)}</b> ${esc(rowText(r))}${r.bulwark ? (r.bulwark.applied ? ` <em>Bulwark of Faith: ${r.bulwark.damage} Energy damage done.</em>` : ` <button type="button" class="dh-btn" data-fear="bulwark" data-actor="${esc(uuid)}">Bulwark of Faith: ${r.bulwark.damage} Energy damage to ${esc(data.sourceName)}</button>`) : ''}</li>`).join('');
    return `<div class="dh-ui dh-card"><h3>Fear (${data.level}): ${esc(data.sourceName)}</h3><p>Willpower test, ${data.modifier >= 0 ? '+' : ''}${data.modifier}. A failure rolls on the Fear table.</p><ul class="dh-fear-rows">${rows || '<li><em>Nobody has rolled yet.</em></li>'}</ul><div class="dh-card__foot dh-card__foot--center"><button type="button" class="dh-btn" data-fear="roll">Roll Fear test (my characters)</button>${game.user.isGM ? '<button type="button" class="dh-btn" data-fear="all">GM: roll for all player characters</button>' : ''}</div></div>`;
};

/** GM: asks everybody for the Fear test of this creature */
export async function requestFearTest(actor) {
    const level = fearLevelOf(actor);
    if (!level) return notify.warn('Fear request: this creature has no Fear (X).'), false;
    const daemonic = traitsOf(actor).some((i) => /^daemonic$/i.test(i.name));
    const data = { sourceUuid: actor.uuid, sourceName: actor.name, level, modifier: fearModifier(level), daemonic, rows: {} };
    await ChatMessage.create({ author: game.user.id, content: view(data), style: CONST.CHAT_MESSAGE_STYLES.OTHER, flags: { [SYSTEM_ID]: { [FLAG]: data } } });
    return true;
}

async function tableText(ruleDof) {
    const table = game.tables?.getName?.('Fear') ?? (await (async () => { const pack = game.packs.get('dark-heresy-2nd.tables'); const e = pack?.index.find((x) => x.name === 'Fear') ?? (await pack?.getIndex())?.find((x) => x.name === 'Fear'); return e ? pack.getDocument(e._id) : null; })());
    const bonus = fearTableBonus(ruleDof);
    const roll = await new Roll(`1d100 + ${bonus}`).evaluate();
    const total = Math.min(roll.total, 100);
    const result = table ? [...table.results].find((r) => total >= r.range[0] && total <= r.range[1]) : null;
    return `Fear table d100 + ${bonus} = ${roll.total}: ${result?.text ?? result?.description ?? 'the table could not be found, the GM decides'}`;
}

/** The rows from one character (immune, Jaded, the test); `dialog` = the player's usual dialog (Fate and ticks), otherwise a plain roll */
async function rollFor(actor, data, { dialog }) {
    const base = { name: actor.name };
    if (immuneToMind([...actor.items].filter((i) => i.type === 'trait'), 'fear')) return fearRow({ ...base, status: 'immune' });
    if (hasTalent(talentsOf(actor.items), 'Jaded')) {
        const answer = await foundry.applications.api.DialogV2.wait({
            classes: ['dh-ui', 'dh-dialog'], window: { title: `Jaded: ${actor.name}` }, rejectClose: false, modal: false,
            content: `<p class="dh-note"><b>${esc(JADED_TEXT)}</b></p>`,
            buttons: [{ action: 'skip', label: JADED_SKIP, callback: () => 'skip' }, { action: 'test', label: JADED_TEST, default: true, callback: () => 'test' }],
        });
        if (!answer) return null;
        if (answer === 'skip') return fearRow({ ...base, status: 'skipped' });
    }
    const talents = talentsOf(actor.items);
    const finish = async ({ success, roll, target, degrees, ruleDof }) => success
        ? fearRow({ ...base, status: 'passed', roll, target, degrees, bulwark: bulwarkDamage({ talents, daemonic: data.daemonic, passed: true, degrees }) })
        : fearRow({ ...base, status: 'failed', roll, target, failedBy: ruleDof, table: await tableText(ruleDof) });
    if (dialog) {
        return new Promise((resolve) => {
            actor.rollCharacteristic('willpower', `Fear (${data.level})`, {
                presetModifier: data.modifier,
                onResult: async ({ success, dos, ruleDof, roll }) => resolve(await finish({ success, roll, target: null, degrees: toRuleDegrees(dos), ruleDof })),
            }).then((started) => { if (started === false) resolve(null); }).catch(() => resolve(null));
        });
    }
    const target = Math.max(1, (Number(actor.characteristics?.willpower?.total) || 0) + data.modifier);
    const check = await actor.rollCheck(target, { unnaturalKey: 'willpower' });
    return finish({ success: check.success, roll: check.roll.total, target, degrees: check.ruleDos, ruleDof: check.ruleDof });
}

/** The GM client writes a row to the card */
async function writeRow({ messageId, actorUuid, row, bulwarkApplied = false }) {
    const message = game.messages.get(messageId);
    const data = message?.getFlag(SYSTEM_ID, FLAG);
    if (!data) return;
    if (bulwarkApplied) {
        const r = data.rows[actorUuid];
        if (!r?.bulwark || r.bulwark.applied) return;
        r.bulwark.applied = true;
        const source = await fromUuid(data.sourceUuid);
        if (source) await applyDirectDamage(source, { damage: r.bulwark.damage, location: 'Body', damageType: 'Energy' });
    } else if (!data.rows[actorUuid]) data.rows[actorUuid] = row;
    await message.update({ content: view(data), [`flags.${SYSTEM_ID}.${FLAG}`]: data });
}

const report = (payload) => {
    if (isExecutor()) return writeRow(payload);
    if (!game.users.activeGM) return notify.warn('No GM is here to note the result on the card.');
    game.socket.emit(SOCKET, { type: 'fear-row', ...payload });
};

async function rollForMine(message, { all }) {
    const data = message.getFlag(SYSTEM_ID, FLAG);
    if (!data) return;
    const candidates = (canvas?.tokens?.placeables ?? []).filter((t) => t.actor && t.actor.uuid !== data.sourceUuid && (all ? t.actor.hasPlayerOwner : t.actor.testUserPermission(game.user, 'OWNER')));
    const actors = [...new Map(candidates.map((t) => [t.actor.uuid, t.actor])).values()];
    const todo = stillToRoll(actors.map((a) => a.uuid), data.rows ?? {}, data.sourceUuid);
    if (!todo.length) return notify.info('Fear request: nobody left to roll for on this scene.');
    for (const actor of actors.filter((a) => todo.includes(a.uuid))) {
        const row = await rollFor(actor, data, { dialog: !all });
        if (row) await report({ messageId: message.id, actorUuid: actor.uuid, row });
    }
}

export function registerFearRequest() {
    Hooks.on('renderChatMessageHTML', (message, html) => {
        if (!message.getFlag(SYSTEM_ID, FLAG)) return;
        html.querySelectorAll('button[data-fear]').forEach((b) => b.addEventListener('click', async (ev) => {
            ev.preventDefault();
            const kind = b.dataset.fear;
            if (kind === 'roll') await rollForMine(message, { all: false });
            else if (kind === 'all' && game.user.isGM) await rollForMine(message, { all: true });
            else if (kind === 'bulwark') {
                const actor = await fromUuid(b.dataset.actor);
                if (actor && (game.user.isGM || actor.isOwner)) await report({ messageId: message.id, actorUuid: b.dataset.actor, bulwarkApplied: true });
            }
        }));
    });
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'fear-row' && isExecutor()) writeRow(data).catch((e) => console.error('Dark Heresy 2e | fear request', e));
    });
}
