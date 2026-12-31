/**
 * The Fear request (rules/fear-request.mjs): the GM names a creature with Fear (X) as the source (entry of its action list), a chat card
 * asks for the test, every player rolls for their characters, the GM for all player characters. The result is written to the card (GM client).
 */
import { socialReach } from '../rules/halo-of-command.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { immuneToMind } from '../rules/rule-gaps.mjs';
import { toRuleDegrees } from '../rules/degrees.mjs';
import { JADED_SKIP, JADED_TEST, JADED_TEXT, fearModifier, fearTableBonus, strongestFear } from '../rules/probe-offers.mjs';
import { bulwarkDamage, fearRow, rowText, stillToRoll } from '../rules/fear-request.mjs';
import { shieldHolds, terrifyModifiers, terrifyOutcome, terrifyReach, withShield } from '../rules/command-uses.mjs';
import { useReactionFor } from './action-account.mjs';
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
    const rows = Object.entries(data.rows ?? {}).map(([uuid, r]) => `<li><b>${esc(r.name)}</b> ${esc(rowText(r))}${r.bulwark ? (r.bulwark.applied ? ` <em>Bulwark of Faith: ${r.bulwark.damage} Energy damage done.</em>` : ` <button type="button" class="dh-btn" data-fear="bulwark" data-actor="${esc(uuid)}">Bulwark of Faith: ${r.bulwark.damage} Energy damage to ${esc(data.sourceName)}</button>`) : ''}${r.pending ? ` <button type="button" class="dh-btn" data-fear="table" data-actor="${esc(uuid)}">Roll the Fear table</button>` : ''}</li>`).join('');
    const waiting = Object.values(data.rows ?? {}).some((r) => r.pending);
    return `<div class="dh-ui dh-card"><h3>Fear (${data.level}): ${esc(data.sourceName)}</h3><p>Willpower test, ${data.modifier >= 0 ? '+' : ''}${data.modifier}. A failure rolls on the Fear table.</p><ul class="dh-fear-rows">${rows || '<li><em>Nobody has rolled yet.</em></li>'}</ul><div class="dh-card__foot dh-card__foot--center"><button type="button" class="dh-btn" data-fear="roll">Roll Fear test (my characters)</button>${waiting ? '<button type="button" class="dh-btn" data-fear="terrify">Terrify: rally the allies (Reaction)</button>' : ''}${game.user.isGM ? '<button type="button" class="dh-btn" data-fear="all">GM: roll for all player characters</button>' : ''}</div></div>`;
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
    if (shieldHolds(actor.getFlag(SYSTEM_ID, 'fearShield'), data.sourceUuid, game.combat?.id ?? null)) return fearRow({ ...base, status: 'shielded' });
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
        : fearRow({ ...base, status: 'failed', roll, target, failedBy: ruleDof, pending: true });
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
async function writeRow({ messageId, actorUuid, row, bulwarkApplied = false, patch = null, shield = null }) {
    const message = game.messages.get(messageId);
    const data = message?.getFlag(SYSTEM_ID, FLAG);
    if (!data) return;
    if (bulwarkApplied) {
        const r = data.rows[actorUuid];
        if (!r?.bulwark || r.bulwark.applied) return;
        r.bulwark.applied = true;
        const source = await fromUuid(data.sourceUuid);
        if (source) await applyDirectDamage(source, { damage: r.bulwark.damage, location: 'Body', damageType: 'Energy' });
    } else if (patch) {
        // a pending row is resolved once: the shock table or the Terrify result (a repeat finds it done)
        const r = data.rows[actorUuid];
        if (!r?.pending) return;
        Object.assign(r, patch, { pending: false });
        if (shield) {
            const actor = await fromUuid(actorUuid);
            if (actor) await actor.setFlag(SYSTEM_ID, 'fearShield', withShield(actor.getFlag(SYSTEM_ID, 'fearShield'), data.sourceUuid, shield.combatId));
        }
    } else if (!data.rows[actorUuid]) data.rows[actorUuid] = row;
    await message.update({ content: view(data), [`flags.${SYSTEM_ID}.${FLAG}`]: data });
}

const report = (payload) => {
    if (isExecutor()) return writeRow(payload);
    if (!game.users.activeGM) return notify.warn('No GM is here to note the result on the card.');
    game.socket.emit(SOCKET, { type: 'fear-row', ...payload });
};

/** The shock table of a failed row, rolled once the Terrify chance is over */
async function rollTable(message, actorUuid) {
    const row = message.getFlag(SYSTEM_ID, FLAG)?.rows?.[actorUuid];
    if (!row?.pending) return;
    await report({ messageId: message.id, actorUuid, patch: { table: await tableText(row.failedBy) } });
}

/** Terrify (Command, Reaction): one test for all the allies whose Fear test failed, opposed by the Willpower of the creature */
async function terrify(message) {
    const data = message.getFlag(SYSTEM_ID, FLAG);
    const open = Object.entries(data?.rows ?? {}).filter(([, r]) => r.pending);
    if (!open.length) return notify.info('Terrify: no failed Fear test is waiting.');
    const tokens = (canvas?.tokens?.placeables ?? []).filter((t) => t.actor && t.actor.uuid !== data.sourceUuid && (game.user.isGM || t.actor.testUserPermission(game.user, 'OWNER')));
    const leaders = [...new Map(tokens.map((t) => [t.actor.uuid, t.actor])).values()];
    if (!leaders.length) return notify.warn('Terrify: you have no character on this scene to give the command.');
    const answer = await foundry.applications.api.DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'], window: { title: 'Terrify' }, rejectClose: false, modal: false,
        content: `<p>Reaction: a Command test opposed by the Willpower of ${esc(data.sourceName)}. Both add +10 for each level of Fear they have. With a success the chosen allies ignore the Fear of this creature until the end of the encounter.</p>
            <label>Who commands <select name="leader">${leaders.map((a) => `<option value="${esc(a.uuid)}">${esc(a.name)} (reach ${socialReach(talentsOf(a.items), a.characteristics?.fellowship?.bonus)} m)</option>`).join('')}</select></label>
            <p class="dh-note">Without Inspiring Aura only the leader's followers count: the GM confirms who they are. With the talent, allies of any kind.</p>
            ${open.map(([uuid, r]) => `<label><input type="checkbox" name="rows" value="${esc(uuid)}" checked> ${esc(r.name)}</label>`).join('')}`,
        ok: { label: 'Terrify', callback: (event, button) => ({ leader: button.form.elements.leader.value, rows: [...button.form.querySelectorAll('input[name="rows"]:checked')].map((e) => e.value) }) },
    });
    const leader = answer ? await fromUuid(answer.leader) : null;
    const rows = (answer?.rows ?? []).filter((u) => u !== leader?.uuid);
    if (!leader || !rows.length) return;
    const reach = terrifyReach(talentsOf(leader.items));
    if (!(await useReactionFor(leader, `terrify:${message.id}`, 'Terrify'))) return;
    const source = await fromUuid(data.sourceUuid);
    const mods = terrifyModifiers({ leaderFear: fearLevelOf(leader), creatureFear: data.level });
    const mine = await new Promise((resolve) => {
        leader.rollSkill('command', null, { presetModifier: mods.leader, onResult: async (r) => resolve(r) }).then(() => {}).catch(() => resolve(null));
    });
    if (!mine) return;
    const target = Math.max(1, (Number(source?.characteristics?.willpower?.total) || 0) + mods.creature);
    const theirs = await leader.rollCheck(target, { unnaturalKey: null });
    const { outcome } = terrifyOutcome({
        leader: { success: mine.success, ruleDos: toRuleDegrees(mine.dos), bonus: Number(leader.characteristics?.fellowship?.bonus) || 0, roll: mine.roll },
        creature: { success: theirs.success, ruleDos: theirs.ruleDos, bonus: Number(source?.characteristics?.willpower?.bonus) || 0, roll: theirs.roll.total },
    });
    let won = outcome === 'success';
    if (outcome === 'gm') won = (await foundry.applications.api.DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Terrify: the GM decides' }, content: '<p>The test is a draw or both failed. Does the Terrify count as a success?</p>', rejectClose: false, modal: false })) === true;
    const names = rows.map((u) => data.rows[u]?.name).join(', ');
    await chat({ speaker: ChatMessage.getSpeaker({ actor: leader }), content: `<div class="dh-ui dh-card"><h3>Terrify</h3><p>${esc(`${leader.name}: Command ${mine.roll} (${mine.success ? 'passed' : 'failed'}${mods.leader ? `, +${mods.leader}` : ''}) against ${data.sourceName}: Willpower ${theirs.roll.total} against ${target} (${theirs.success ? 'passed' : 'failed'}${mods.creature ? `, +${mods.creature}` : ''}). ${won ? `${names} ignore the Fear of this creature until the end of the encounter.` : 'The allies stay afraid, the Fear table waits.'}${reach === 'followers' && won ? ' (followers only: the GM confirmed them)' : ''}`)}</p></div>` });
    if (!won) return;
    for (const uuid of rows) await report({ messageId: message.id, actorUuid: uuid, patch: { status: 'terrified', note: `Terrify (${leader.name})`, table: null }, shield: { combatId: game.combat?.id ?? null } });
}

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
            else if (kind === 'terrify') await terrify(message);
            else if (kind === 'table') {
                const actor = await fromUuid(b.dataset.actor);
                if (actor && (game.user.isGM || actor.isOwner)) await rollTable(message, b.dataset.actor);
            } else if (kind === 'bulwark') {
                const actor = await fromUuid(b.dataset.actor);
                if (actor && (game.user.isGM || actor.isOwner)) await report({ messageId: message.id, actorUuid: b.dataset.actor, bulwarkApplied: true });
            }
        }));
    });
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'fear-row' && isExecutor()) writeRow(data).catch((e) => console.error('Dark Heresy 2e | fear request', e));
    });
}
