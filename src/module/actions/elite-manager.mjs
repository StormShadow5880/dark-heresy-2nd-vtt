/**
 * Elite Advances after the character creation: request, GM decision, application (rules/elite-purchase.mjs holds the rules).
 *
 * - The request is stored on the character (flag `eliteRequests`) and survives a reload. Until the GM approves, no XP is spent and nothing changes.
 * - Only the owner of the character (or a GM) may ask; only a GM decides, and the application runs only on the GM's client.
 * - At the approval every prerequisite and the XP are checked again. The corruption of an unsanctioned Psyker is rolled once and stored in the request
 *   before anything is applied, so a repeated attempt never rolls again.
 * - Items are created first; then ONE actor update books the XP, the values, the log and the request status together. If anything fails, the created items are
 *   deleted again and the request stays pending: no half-finished purchase.
 * - Repeated clicks and double messages: a request is claimed (status `applying` with a token) before anything happens, and an owned advance blocks a second purchase.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { ELITE_DEFS, ELITE_FLAG, REQUEST_FLAG, defOf, evaluate, hasPending, mayDecide, mayRequest, newRequest, plan, readChoice, snapshotOf } from '../rules/elite-purchase.mjs';
import { createCompendiumResolver } from '../creator/finalize.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const running = new Set();
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export const requestsOf = (actor) => [...(actor.getFlag(SYSTEM_ID, REQUEST_FLAG) ?? [])];
export const owned = (actor) => [...(actor.getFlag(SYSTEM_ID, ELITE_FLAG) ?? [])];

/** The state of the character for the checks */
export function snapshotFor(actor) {
    const totals = Object.fromEntries(Object.entries(actor.characteristics ?? {}).map(([k, c]) => [k, c.totalBeforeFatigue ?? c.total]));
    const lore = actor.system.skills?.forbiddenLore?.specialities ?? {};
    return snapshotOf({
        totals,
        flagList: owned(actor),
        bioElite: actor.system.bio?.elite,
        traits: actor.items.filter((i) => i.type === 'trait').map((i) => i.name),
        talents: actor.items.filter((i) => i.type === 'talent').map((i) => i.name),
        aptitudes: actor.items.filter((i) => i.type === 'aptitude').map((i) => i.name),
        psyRating: actor.system.psy?.rating,
        xpAvailable: num(actor.system.experience?.total) - num(actor.system.experience?.used),
        background: actor.system.bio?.background,
        forbiddenLore: Object.fromEntries(Object.entries(lore).map(([key, s]) => [key, { label: s.label, taken: !!s.taken, advance: num(s.advance) }])),
    });
}

/** The list for the sheet: every advance with the checks, the plan and the requests */
export function eliteView(actor, user = game.user) {
    const snap = snapshotFor(actor);
    const requests = requestsOf(actor);
    const isGM = !!user?.isGM;
    return ELITE_DEFS.map((def) => {
        const check = def.available ? evaluate(def, snap, {}) : null;
        const pending = requests.find((r) => r.advance === def.id && ['pending', 'applying'].includes(r.status)) ?? null;
        const preview = def.available ? plan(def, snap, {}, null) : null;
        return {
            id: def.id,
            name: def.name,
            source: def.source,
            cost: def.cost,
            available: def.available,
            reason: def.reason ?? '',
            owned: snap.owned.has(def.id),
            lines: check?.lines ?? [],
            canStart: !!check?.canStart,
            grants: preview ? [...preview.items.map((i) => i.label), ...(def.grants.some((g) => g.kind === 'skill') ? ['Forbidden Lore (your choice)'] : []), ...(preview.psy ? [`Psy Rating ${preview.psy.rating}`] : []), ...(preview.corruptionPending ? ['Corruption 1d10+3 (unsanctioned)'] : [])] : [],
            manual: [...(preview?.manual ?? []), ...(preview?.derived ?? []).map((d) => `Calculated automatically: ${d}`)],
            skipped: preview?.skipped ?? [],
            pending,
            canRequest: !pending && !snap.owned.has(def.id) && !!check?.canStart && mayRequest({ isGM, isOwner: actor.isOwner }),
            canGrant: isGM && !pending && !snap.owned.has(def.id) && !!check?.canStart,
            canDecide: isGM && !!pending,
            canCancel: !!pending && (isGM || pending.userId === user?.id),
        };
    });
}

const requestsHistory = (actor) =>
    requestsOf(actor)
        .filter((r) => !['pending', 'applying'].includes(r.status))
        .slice(-6)
        .reverse()
        .map((r) => ({ ...r, date: new Date(r.decidedAt ?? r.requestedAt).toLocaleDateString(), label: `${r.name}: ${r.status}${r.reason ? ` (${r.reason})` : ''}` }));

export const eliteHistory = requestsHistory;

async function saveRequests(actor, list) {
    await actor.setFlag(SYSTEM_ID, REQUEST_FLAG, list);
}

const replace = (list, id, patch) => list.map((r) => (r.id === id ? { ...r, ...patch } : r));

const whisperGMs = (content) => ChatMessage.create({ content, whisper: ChatMessage.getWhisperRecipients('GM').map((u) => u.id) });

/** The player (or a GM) asks for an Elite Advance. Nothing is spent. */
export async function requestElite(actor, advanceId, choice = {}, note = '') {
    const def = defOf(advanceId);
    if (!def?.available) return ui.notifications.warn('This Elite Advance can not be bought here.');
    if (!mayRequest({ isGM: game.user.isGM, isOwner: actor.isOwner })) return ui.notifications.warn('You may not ask for this character.');
    const list = requestsOf(actor);
    if (hasPending(list, def.id)) return ui.notifications.warn('There is already a pending request for this Elite Advance.');
    const check = evaluate(def, snapshotFor(actor), choice);
    if (!check.canRequest) {
        for (const e of check.errors) ui.notifications.warn(e);
        return { ok: false, errors: check.errors };
    }
    const request = newRequest({ id: foundry.utils.randomID(), actorId: actor.id, userId: game.user.id, userName: game.user.name, def, choice, note });
    await saveRequests(actor, [...list, request]);
    await whisperGMs(`<p><strong>${esc(game.user.name)}</strong> asks for the Elite Advance <strong>${esc(def.name)}</strong> (${def.cost} XP) for <strong>${esc(actor.name)}</strong>. Decide in the Development tab of the character.</p>`);
    ui.notifications.info(`${def.name}: your petition is with the GM. Nothing is spent until it is granted.`);
    return { ok: true, request };
}

export async function cancelElite(actor, requestId) {
    const request = requestsOf(actor).find((r) => r.id === requestId);
    if (!request || request.status !== 'pending') return { ok: false };
    if (!(game.user.isGM || request.userId === game.user.id)) return ui.notifications.warn('Only the petitioner or a GM may withdraw this request.');
    await saveRequests(actor, replace(requestsOf(actor), requestId, { status: 'cancelled', decidedAt: Date.now(), decidedBy: game.user.name }));
    return { ok: true };
}

export async function declineElite(actor, requestId, reason = '') {
    if (!mayDecide({ isGM: game.user.isGM })) return ui.notifications.warn('Only a GM decides.');
    const request = requestsOf(actor).find((r) => r.id === requestId);
    if (!request || request.status !== 'pending') return { ok: false };
    await saveRequests(actor, replace(requestsOf(actor), requestId, { status: 'declined', decidedAt: Date.now(), decidedBy: game.user.name, reason }));
    await ChatMessage.create({ content: `<p>The Elite Advance <strong>${esc(request.name)}</strong> of <strong>${esc(actor.name)}</strong> was declined${reason ? `: ${esc(reason)}` : ''}.</p>` });
    return { ok: true };
}

/** A GM buys directly: the same path as an approval (request record, checks, one application) */
export async function grantElite(actor, advanceId, choice = {}, options = {}) {
    if (!mayDecide({ isGM: game.user.isGM })) return ui.notifications.warn('Only a GM can grant an Elite Advance directly.');
    const def = defOf(advanceId);
    if (!def?.available) return ui.notifications.warn('This Elite Advance can not be bought here.');
    const list = requestsOf(actor);
    if (hasPending(list, def.id)) return ui.notifications.warn('There is a pending request: approve or decline it.');
    const check = evaluate(def, snapshotFor(actor), choice);
    if (!check.canRequest) {
        for (const e of check.errors) ui.notifications.warn(e);
        return { ok: false, errors: check.errors };
    }
    const request = newRequest({ id: foundry.utils.randomID(), actorId: actor.id, userId: game.user.id, userName: game.user.name, def, choice, note: 'granted directly by the GM' });
    await saveRequests(actor, [...list, request]);
    return approveElite(actor, request.id, options);
}

const clean = (data) => {
    const copy = JSON.parse(JSON.stringify(data));
    for (const key of ['_id', 'folder', 'sort', 'ownership', '_stats', 'pack']) delete copy[key];
    return copy;
};

async function itemData(resolve, planned) {
    const base = planned.kind === 'aptitude' ? await resolve('aptitude', planned.name) : planned.kind === 'trait' ? await resolve('trait', planned.name) : (await resolve('talent', planned.label)) ?? (await resolve('talent', planned.name));
    const data = base ? clean(base) : { name: planned.label, type: planned.kind, system: {} };
    data.name = planned.label;
    data.flags = { ...(data.flags ?? {}), [SYSTEM_ID]: { ...(data.flags?.[SYSTEM_ID] ?? {}), eliteGranted: true } };
    // a talent that comes with an Elite Advance is not bought with XP: it costs nothing
    if (planned.kind === 'talent') data.system = { ...data.system, cost: 0 };
    return data;
}

/** The GM approves: checks again, then applies exactly once */
export async function approveElite(actor, requestId, { resolve = createCompendiumResolver() } = {}) {
    if (!mayDecide({ isGM: game.user.isGM })) {
        ui.notifications.warn('Only the GM may grant an Elite Advance.');
        return { ok: false, reason: 'forbidden' };
    }
    if (running.has(requestId)) return { ok: false, reason: 'busy' };
    running.add(requestId);
    const created = [];
    try {
        let request = requestsOf(actor).find((r) => r.id === requestId);
        if (!request || request.status !== 'pending') return { ok: false, reason: 'not pending' };
        const def = defOf(request.advance);
        if (!def?.available) return { ok: false, reason: 'unknown advance' };

        // claim the request: a second client that arrives later finds it taken
        const token = foundry.utils.randomID();
        await saveRequests(actor, replace(requestsOf(actor), requestId, { status: 'applying', claim: token }));
        request = requestsOf(actor).find((r) => r.id === requestId);
        if (request?.claim !== token) return { ok: false, reason: 'claimed by another client' };

        const fail = async (errors, keepRoll = null) => {
            for (const e of errors) ui.notifications.warn(e);
            await saveRequests(actor, replace(requestsOf(actor), requestId, { status: 'pending', claim: null, result: keepRoll ? { ...(request.result ?? {}), corruptionRoll: keepRoll } : request.result }));
            return { ok: false, errors };
        };

        // everything is checked again now
        const snap = snapshotFor(actor);
        const check = evaluate(def, snap, request.choice);
        if (!check.canRequest) return fail(check.errors);
        const chosen = readChoice(def, request.choice);
        if (!chosen.ok) return fail([chosen.error]);

        // the corruption of an unsanctioned psyker: rolled once, stored before anything is applied
        let roll = request.result?.corruptionRoll ?? null;
        let planned = plan(def, snap, request.choice, roll);
        if (planned.corruptionPending) {
            const r = await new Roll(def.grants.find((g) => g.kind === 'corruption-unsanctioned').formula).evaluate();
            roll = { formula: r.formula, total: r.total, dice: r.dice.flatMap((d) => d.results.map((x) => x.result)) };
            await saveRequests(actor, replace(requestsOf(actor), requestId, { result: { ...(request.result ?? {}), corruptionRoll: roll } }));
            await r.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${def.name}: Corruption of an unsanctioned psyker` });
            planned = plan(def, snap, request.choice, roll);
        }

        // 1. items (deleted again if anything fails)
        const items = [];
        for (const p of planned.items) items.push(await itemData(resolve, p));
        if (items.length) created.push(...(await actor.createEmbeddedDocuments('Item', items)));

        // 2. one update: XP, values, log, request, owned advances
        const xp = actor.system.experience;
        const now = Date.now();
        const entry = {
            id: foundry.utils.randomID(),
            timestamp: now,
            user: game.user.name,
            gm: game.user.name,
            type: 'spend',
            category: 'Elite Advance',
            label: `Elite Advance: ${def.name}`,
            cost: def.cost,
            note: [`Approved by ${game.user.name}`, planned.skill ? `Forbidden Lore (${planned.skill.label})` : '', roll ? `Corruption ${roll.formula} = ${roll.total}` : ''].filter(Boolean).join('; '),
            elite: def.id,
            choice: request.choice,
            corruptionRoll: roll,
            auto: true,
        };
        const update = {
            'system.experience.used': num(xp.used) + def.cost,
            [`flags.${SYSTEM_ID}.xpLog`]: [...(actor.getFlag(SYSTEM_ID, 'xpLog') ?? []), entry],
            [`flags.${SYSTEM_ID}.${ELITE_FLAG}`]: [...owned(actor), { id: def.id, name: def.name, at: now, gm: game.user.name, cost: def.cost, requestId, choice: request.choice, source: 'purchase' }],
            [`flags.${SYSTEM_ID}.${REQUEST_FLAG}`]: replace(requestsOf(actor), requestId, { status: 'approved', claim: null, decidedAt: now, decidedBy: game.user.name, result: { ...(request.result ?? {}), corruptionRoll: roll, applied: planned.items.map((i) => i.label), skill: planned.skill?.label ?? null } }),
        };
        if (planned.psy) update['system.psy.rating'] = planned.psy.rating;
        if (planned.corruption) update['system.corruption'] = num(actor.system.corruption) + planned.corruption;
        if (planned.skill) {
            const base = `system.skills.${planned.skill.skill}.specialities.${planned.skill.key}`;
            if (planned.skill.isNew) update[base] = { label: planned.skill.label, advance: 1, cost: 0, taken: true, custom: true };
            else {
                update[`${base}.taken`] = true;
                update[`${base}.advance`] = 1;
            }
        }
        await actor.update(update);

        // the purchase is done: a failing chat message must not undo it
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `<p><strong>${esc(actor.name)}</strong> gains the Elite Advance <strong>${esc(def.name)}</strong> for ${def.cost} XP (approved by ${esc(game.user.name)}).</p>${planned.items.length || planned.psy || planned.skill ? `<p>Granted: ${[...planned.items.map((i) => i.label), planned.psy ? `Psy Rating ${planned.psy.rating}` : '', planned.skill ? `Forbidden Lore (${planned.skill.label})` : ''].filter(Boolean).map(esc).join(', ')}.</p>` : ''}${roll ? `<p>Corruption ${esc(roll.formula)} = ${roll.total}.</p>` : ''}${planned.skipped.length ? `<p>Not given twice: ${planned.skipped.map(esc).join('; ')}.</p>` : ''}${planned.manual.length || planned.derived.length ? `<p><em>To handle by hand:</em></p><ul>${[...planned.manual, ...planned.derived.map((d) => `(automatic) ${d}`)].map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}`,
        }).catch((e) => console.warn('Dark Heresy 2e | elite advance chat message', e));
        return { ok: true, planned };
    } catch (error) {
        // nothing half-finished: the created items go, the request stays pending (a stored roll is kept)
        console.error('Dark Heresy 2e | elite advance failed', error);
        if (created.length) await actor.deleteEmbeddedDocuments('Item', created.map((i) => i.id)).catch(() => {});
        const list = requestsOf(actor);
        if (list.some((r) => r.id === requestId && r.status === 'applying')) await saveRequests(actor, replace(list, requestId, { status: 'pending', claim: null })).catch(() => {});
        ui.notifications.error('The Elite Advance failed. Nothing was changed.');
        return { ok: false, reason: 'error' };
    } finally {
        running.delete(requestId);
    }
}
