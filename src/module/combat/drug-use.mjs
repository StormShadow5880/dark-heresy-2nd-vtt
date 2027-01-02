/**
 * Drugs in the game (rules/drug-data.mjs, rules/drug-rules.mjs): load into an Inhaler/Injector, use (action, excessive use, effect), the running effects,
 * what happens when an effect ends (aftermath, addiction test), withdrawal. Everything that is rolled for others or triggered by the clock is done by the
 * active GM client, one job at a time; every effect is claimed (flag `processed`) before its follow-ups run, so two clients or a reload never act twice.
 * Effects are Active Effects with a flag `drug`; they carry NO changes: the derived data of the character reads them (documents/acolyte.mjs).
 * The base values of the characteristics are never changed. Other modules are loaded on use (this file is also read by the sheet builder).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { DRUGS } from '../rules/drug-data.mjs';
import * as R from '../rules/drug-rules.mjs';

const FLAG = 'loadedIn';
const STATE = 'drugState';
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const plain = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const dialogs = () => foundry.applications.api.DialogV2;
const now = () => (Number.isFinite(game.time?.worldTime) ? game.time.worldTime : 0);
const T = (key, data) => tr(`DH2.Drugs.${key}`, data);
const drugName = (id) => DRUGS[id]?.names[0] ?? id;
const signed = (n) => (n > 0 ? `+${n}` : String(n));

// two lines: the jobs of the GM clock, and the writes to the state of a character (a job may wait for a write, never the other way round)
const line = () => { let q = Promise.resolve(); return (fn) => (q = q.then(fn).catch((e) => console.error('Dark Heresy 2e | drugs', e))); };
const enqueue = line();
const enqueueState = line();
const busy = new Set();

export const inhalersOf = (actor) => [...(actor?.items ?? [])].filter(R.isInhaler);
/** An Inhaler/Injector holds ONE dose (Core p. 176): the ones that do not hold a drug yet */
export const freeInhalers = (actor) => {
    const taken = new Set([...(actor?.items ?? [])].map((i) => i.getFlag?.(SYSTEM_ID, FLAG)).filter(Boolean));
    return inhalersOf(actor).filter((i) => !taken.has(i.id));
};
export const drugIdOfItem = (item) => R.drugIdOf({ name: item?.name, flagId: item?.getFlag?.(SYSTEM_ID, 'drugId') });

/** The inhaler/injector the drug sits in (null when none, or when that item is gone) */
export function loadedInhaler(actor, drug) {
    const id = drug?.getFlag?.(SYSTEM_ID, FLAG);
    return id ? (inhalersOf(actor).find((i) => i.id === id) ?? null) : null;
}

/* ------------------------------ state of the character ------------------------------ */

const readState = (actor, t = now()) => R.prune(actor.getFlag(SYSTEM_ID, STATE), t);
/** one change to the state at a time (read, change, write) */
const changeState = (actor, fn) => enqueueState(async () => {
    const next = fn(readState(actor));
    await actor.setFlag(SYSTEM_ID, STATE, next);
    return next;
});

const effectsOf = (actor) => [...(actor?.effects ?? [])].filter((e) => e.flags?.[SYSTEM_ID]?.drug && !e.flags[SYSTEM_ID].drug.processed);
const flagOf = (effect) => effect.flags?.[SYSTEM_ID]?.drug;

const chat = (actor, title, lines) => ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(title)}</div>${lines.filter(Boolean).map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>`,
});

async function amount(dice) {
    const d = R.parseDice(dice);
    if (!d) return 0;
    if (d.flat !== undefined) return d.flat;
    return (await new Roll(`${d.count}d${d.sides}`).evaluate()).total;
}

function combatContext() {
    const c = game.combat;
    return { now: now(), round: c?.started ? c.round : null, combatId: c?.started ? c.id : null, combatRunning: !!c?.started };
}
const endContext = (end) => {
    const c = end?.combatId ? game.combats?.get(end.combatId) : null;
    return { now: now(), round: c?.round ?? null, combatId: c?.id ?? null, combatRunning: !!c?.started };
};

async function createEffect(actor, { id, name, img, description, kind, label, mods, duration, cancelledByDose = false }) {
    const ctx = combatContext();
    const n = await amount(duration.dice);
    const end = R.makeEnd({ amount: n, unit: duration.unit, now: ctx.now, round: ctx.round, combatId: ctx.combatId });
    const flag = { drugId: id, kind, label: label ?? null, name, mods, end, started: ctx.now, processed: false, cancelledByDose, rolled: { amount: n, unit: duration.unit } };
    const [effect] = await actor.createEmbeddedDocuments('ActiveEffect', [{
        name, img: img ?? 'icons/svg/aura.svg', description: description ?? '', origin: actor.uuid, flags: { [SYSTEM_ID]: { drug: flag } },
    }]);
    return { effect, rolled: flag.rolled };
}

/* ------------------------------ sheet ------------------------------ */

/** For the gear row */
export function drugView(actor, item) {
    if (!['drug', 'consumable'].includes(item.type)) return null;
    const owner = !!actor.isOwner;
    const loaded = item.type === 'drug' ? loadedInhaler(actor, item) : null;
    return { canUse: owner, canLoad: owner && item.type === 'drug' && !loaded && freeInhalers(actor).length > 0, canUnload: owner && !!loaded, loadedIn: loaded?.name ?? '' };
}

const remainingText = (flag) => {
    const r = R.remaining(flag.end, endContext(flag.end));
    if (!r) return '–';
    return r.unit === 'rounds' ? T('Rounds', { n: r.value }) : R.formatSeconds(r.value);
};

/**
 * The substances for the HUD (Argon): every drug and consumable the actor carries, with what the HUD may offer, plus the dependencies whose
 * daily withdrawal attempt is due. The actions themselves are the ones of the sheet (useDrug, loadDrug, unloadDrug, attemptWithdrawal).
 */
export function hudSubstances(actor) {
    const items = [...(actor?.items ?? [])].filter((i) => ['drug', 'consumable'].includes(i.type) && (Number(i.system?.quantity) || 0) > 0);
    const drugs = items.map((item) => {
        const v = drugView(actor, item);
        const adm = item.type === 'drug' ? R.administration({ id: drugIdOfItem(item), type: 'drug', loadedIn: v.loadedIn, inCombat: true }) : { ok: true, key: 'none' };
        return { id: item.id, name: item.name, img: item.img, quantity: Number(item.system.quantity) || 0, loadedIn: v.loadedIn, canUse: v.canUse && adm.ok, canLoad: v.canLoad, canUnload: v.canUnload, cost: adm.key };
    });
    const withdrawals = drugPanel(actor).addictions.filter((a) => a.canAttempt).map((a) => ({ id: a.id, name: a.name }));
    return { drugs, withdrawals };
}

/** The panel "Active substances / Dependencies" of the sheet */
export function drugPanel(actor) {
    const t = now();
    const state = readState(actor, t);
    const active = effectsOf(actor).map((e) => ({ effect: e, flag: flagOf(e) }));
    const ids = new Set([...active.map((a) => a.flag.drugId), ...state.log.filter((d) => d.t > t - R.DAY).map((d) => d.id)]);
    const rows = [];
    for (const { effect, flag } of active) {
        const drug = DRUGS[flag.drugId];
        rows.push({
            key: effect.id, effectId: effect.id, name: flag.name, remaining: remainingText(flag), doses: R.dosesWithin(state, flag.drugId, t, R.DAY),
            test: drug?.addictive && flag.kind === 'main' ? `${T('WP')} ${signed(R.addictionCheck({ id: flag.drugId, state, now: t }).modifier)}` : '–',
            canInvert: !!flag.mods?.inversion && !flag.inversionUsed && !!actor.isOwner,
        });
    }
    for (const id of ids) {
        if (active.some((a) => a.flag.drugId === id && a.flag.kind === 'main')) continue;
        if (!R.dosesWithin(state, id, t, R.DAY)) continue;
        rows.push({ key: id, name: drugName(id), remaining: '–', doses: R.dosesWithin(state, id, t, R.DAY), test: DRUGS[id]?.addictive ? `${T('WP')} ${signed(R.addictionCheck({ id, state, now: t }).modifier)}` : '–' });
    }
    const addictions = state.addictions.map((a) => {
        const w = R.withdrawal(a, t);
        return {
            id: a.id, name: drugName(a.id),
            status: w.canAttempt ? T('AttemptAvailable') : T('AttemptedToday'),
            next: w.canAttempt ? (w.fatigueDue ? T('FatigueDue') : R.formatSeconds(Math.max(0, a.lastDose + R.WITHDRAWAL_FATIGUE_AFTER - t))) : R.formatSeconds(w.nextAt - t),
            canAttempt: w.canAttempt && !!actor.isOwner,
        };
    });
    return { any: rows.length > 0 || addictions.length > 0, rows, addictions };
}

/* ------------------------------ load / unload ------------------------------ */

const pick = (inhalers) => {
    if (inhalers.length === 1) return inhalers[0];
    const options = inhalers.map((i) => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('');
    return dialogs().wait({
        window: { title: T('LoadWhich') },
        content: `<label>${esc(T('Inhaler'))} <select name="inhaler">${options}</select></label>`,
        buttons: [
            { action: 'ok', label: T('Load'), default: true, callback: (event, button) => inhalers.find((i) => i.id === button.form.elements.inhaler.value) },
            { action: 'cancel', label: T('Cancel'), callback: () => null },
        ],
        rejectClose: false,
    });
};

export async function loadDrug(actor, drug) {
    if (busy.has(drug.id)) return;
    busy.add(drug.id);
    try {
        if (loadedInhaler(actor, drug)) return;
        if (!inhalersOf(actor).length) return ui.notifications.warn(T('NeedInhaler'));
        const free = freeInhalers(actor);
        if (!free.length) return ui.notifications.warn(T('InhalerFull'));
        const target = await pick(free);
        // the choice took time: the inhaler may have been filled meanwhile
        if (!target || !freeInhalers(actor).some((i) => i.id === target.id)) return;
        await drug.setFlag(SYSTEM_ID, FLAG, target.id);
        ui.notifications.info(T('Loaded', { drug: drug.name, inhaler: target.name }));
    } finally {
        busy.delete(drug.id);
    }
}

export async function unloadDrug(actor, drug) {
    if (busy.has(drug.id) || !drug.getFlag(SYSTEM_ID, FLAG)) return;
    busy.add(drug.id);
    try {
        await drug.unsetFlag(SYSTEM_ID, FLAG);
    } finally {
        busy.delete(drug.id);
    }
}

/* ------------------------------ instant operations ------------------------------ */

async function instant(actor, op) {
    const { conditionsOf } = await import('./condition-list.mjs');
    if (op.op === 'fatigue') {
        if (op.value < 0) {
            const had = Number(actor.system?.fatigue?.value) || 0;
            await actor.update({ 'system.fatigue.value': Math.max(0, had + op.value) });
            return T('FatigueDown', { n: -op.value });
        }
        const { applyFatigue } = await import('./conditions.mjs');
        await applyFatigue(actor, op.value);
        return T('FatigueUp', { n: op.value });
    }
    if (op.op === 'remove') {
        const found = conditionsOf(actor).filter((c) => c.id === op.condition);
        if (found.length) await actor.deleteEmbeddedDocuments('ActiveEffect', found.map((c) => c.effectId));
        return found.length ? T(`Removed.${op.condition}`) : T('NothingToRemove', { condition: tr(`DH2.Conditions.Label.${op.condition}`) });
    }
    if (op.op === 'purge') {
        const list = effectsOf(actor);
        for (const e of list) await endEffect(actor, e, 'purged');
        return T('Purged', { n: list.length });
    }
    if (op.op === 'stunTb') {
        const die = await amount('1d10');
        const tb = Number(actor.characteristics?.toughness?.bonus) || 0;
        const rounds = R.stunRounds(die, tb);
        if (!rounds) return T('StunNone', { die, tb });
        const { addCondition } = await import('./conditions.mjs');
        const made = await addCondition(actor, { id: 'stunned', source: { kind: 'other', label: drugName('detox') }, end: { type: 'fixed', unit: 'turns', amount: rounds } });
        return made.ok ? T('Stunned', { die, tb, n: rounds }) : T('StunBlocked');
    }
    return '';
}

/* ------------------------------ ending of effects ------------------------------ */

/**
 * The one way an effect ends. reason: 'expired' (time or rounds are over: aftermath and addiction test follow) | 'purged' (De-Tox) | 'refreshed'
 * (a new dose of the same drug) | 'cancelled'. Only 'expired' starts anything; the effect is claimed first, so nothing runs twice.
 */
export async function endEffect(actor, effect, reason) {
    const flag = flagOf(effect);
    if (!flag) return;
    await effect.update({ [`flags.${SYSTEM_ID}.drug.processed`]: true });
    try {
        if (flag.mods?.frenzy) await (await import('./frenzy.mjs')).dropFrenzy(actor);
        if (reason === 'expired' && flag.kind === 'main') await aftermath(actor, flag);
    } finally {
        await effect.delete();
    }
}

async function aftermath(actor, flag) {
    const drug = DRUGS[flag.drugId];
    if (!drug) return;
    const lines = [];
    const after = drug.after ?? {};
    const stamp = { id: flag.drugId, name: flag.name };
    if (after.fatigue) lines.push(await instant(actor, { op: 'fatigue', value: after.fatigue }));
    if (after.test) {
        const target = R.targetOf(actor.characteristics?.[after.test.characteristic]?.total, after.test.modifier);
        const check = await actor.rollCheck(target);
        lines.push(T('CrashTest', { roll: check.roll.total, target, result: T(check.success ? 'Passed' : 'Failed') }));
        if (!check.success && after.failEffect) await startAftermath(actor, stamp, after.failEffect, lines);
    }
    if (after.effect) await startAftermath(actor, stamp, after.effect, lines);
    if (after.condition) {
        const { addCondition } = await import('./conditions.mjs');
        const made = await addCondition(actor, { id: after.condition, source: { kind: 'other', label: flag.name } });
        lines.push(made.ok ? T('Returned', { condition: tr(`DH2.Conditions.Label.${after.condition}`) }) : T('ReturnedAlready', { condition: tr(`DH2.Conditions.Label.${after.condition}`) }));
    }
    if (drug.addictive) lines.push(await addictionTest(actor, flag));
    await chat(actor, T('Ended', { name: actor.name, drug: flag.name }), lines);
}

async function startAftermath(actor, stamp, spec, lines) {
    const name = T(`Label.${spec.label}`);
    const { rolled } = await createEffect(actor, { id: stamp.id, name, kind: 'aftermath', label: spec.label, mods: spec.mods, duration: spec.duration, cancelledByDose: !!spec.cancelledByDose, description: T(`Note.${spec.label}`) });
    lines.push(T('AftermathStarted', { name, n: rolled.amount, unit: T(`Unit.${rolled.unit}`) }));
}

async function addictionTest(actor, flag) {
    const t = now();
    const state = readState(actor, t);
    if (R.addictionOf(state, flag.drugId)) return T('AlreadyAddicted', { drug: drugName(flag.drugId) });
    const check = R.addictionCheck({ id: flag.drugId, state, now: t });
    const target = R.targetOf(actor.characteristics?.willpower?.total, check.modifier);
    const roll = await actor.rollCheck(target);
    const head = T('AddictionTest', { roll: roll.roll.total, target, mod: signed(check.modifier), doses: check.doses });
    if (roll.success) return `${head} ${T('Passed')}`;
    await changeState(actor, (s) => R.addAddiction(s, flag.drugId, t, Number.isFinite(flag.started) ? flag.started : t));
    return `${head} ${T('Addicted', { drug: drugName(flag.drugId) })}`;
}

/* ------------------------------ using a drug ------------------------------ */

export async function useDrug(actor, item) {
    if (!['drug', 'consumable'].includes(item.type) || busy.has(item.id)) return;
    busy.add(item.id);
    try {
        await use(actor, item);
    } finally {
        busy.delete(item.id);
    }
}

const inCombatOf = (actor) => !!(game.combat?.started && game.combat.combatants.some((c) => c.actorId === actor.id));

async function use(actor, item) {
    const id = drugIdOfItem(item);
    const t = now();
    const loaded = item.type === 'drug' ? loadedInhaler(actor, item) : null;
    const how = R.administration({ id, type: item.type, loadedIn: loaded?.name ?? '', inCombat: inCombatOf(actor) });
    if (!how.ok) return ui.notifications.warn(T('NeedsInjector', { drug: item.name }));
    const state = readState(actor, t);
    const check = id ? R.excessCheck({ id, state, now: t }) : { kind: 'auto' };
    const tough = Number(actor.characteristics?.toughness?.total) || 0;
    const lines = [`<p><b>${esc(T(`Action.${how.key}`, { inhaler: loaded?.name ?? '' }))}</b></p>`];
    if (check.kind === 'test') lines.push(`<p>${esc(T('ExcessPreview', { n: check.n, mod: signed(check.modifier), target: R.targetOf(tough, check.modifier) }))}</p>`);
    if (check.kind === 'locked') lines.push(`<p>${esc(T('LockedPreview', { time: R.formatSeconds(check.until - t) }))}</p>`);
    if (id && DRUGS[id].addictive) lines.push(`<p>${esc(T('AddictivePreview', { mod: signed(R.addictionCheck({ id, state: R.addDose(state, id, t), now: t }).modifier) }))}</p>`);
    lines.push(`<p class="hint">${esc(plain(item.system?.description))}</p>`);
    if (!id) lines.push(`<p class="hint">${esc(T('UnknownDrug'))}</p>`);
    const ok = await dialogs().confirm({ window: { title: T('UseTitle', { drug: item.name }) }, content: lines.join(''), yes: { label: T('Use') }, no: { label: T('Cancel') }, rejectClose: false });
    if (!ok) return;
    // the action first: when the action account refuses, nothing is used up
    if (how.cost !== null) {
        const { guardAction } = await import('./action-account.mjs');
        if (!(await guardAction(actor, { name: T('UseTitle', { drug: item.name }), cost: how.cost }))) return;
    }
    const left = Math.max(0, (Number(item.system?.quantity) || 0) - 1);
    if (left === 0) await item.delete(); else await item.update({ 'system.quantity': left });
    // the loaded dose is gone: the rest of the stack is not loaded (the inhaler holds one dose)
    if (loaded && left > 0) await item.unsetFlag(SYSTEM_ID, FLAG);
    if (!id) return chat(actor, T('Uses', { name: actor.name, drug: item.name }), [T(`Action.${how.key}`, { inhaler: loaded?.name ?? '' }), plain(item.system?.description)]);
    // the dose is consumed now, whatever comes of it
    await changeState(actor, (s) => R.addDose(s, id, t));
    const title = T('Uses', { name: actor.name, drug: item.name });
    const head = T(`Action.${how.key}`, { inhaler: loaded?.name ?? '' });
    if (check.kind === 'locked') return chat(actor, title, [head, T('LockedNoEffect', { time: R.formatSeconds(check.until - t) })]);
    if (check.kind === 'test') {
        const target = R.targetOf(tough, check.modifier);
        const roll = await actor.rollCheck(target);
        const line = T('ExcessTest', { roll: roll.roll.total, target, n: check.n, mod: signed(check.modifier) });
        if (!roll.success) {
            await changeState(actor, (s) => R.addLock(s, id, t + R.DAY));
            return chat(actor, title, [head, `${line} ${T('Failed')}`, T('ExcessFailed')]);
        }
        return effective(actor, item, id, title, [head, `${line} ${T('Passed')}`]);
    }
    return effective(actor, item, id, title, [head]);
}

async function effective(actor, item, id, title, lines) {
    const drug = DRUGS[id];
    const t = now();
    let duration = drug.duration;
    let mods = { ...(drug.mods ?? {}) };
    if (drug.special === 'spook') {
        const psyker = (Number(actor.system?.psy?.rating) || 0) >= 1;
        const target = R.targetOf(actor.characteristics?.willpower?.total, 0);
        const roll = await actor.rollCheck(target);
        const head = T('SpookTest', { roll: roll.roll.total, target });
        if (!roll.success) {
            const points = psyker ? 1 : await amount('1d5');
            await actor.update({ 'system.insanity': (Number(actor.system?.insanity) || 0) + points });
            return chat(actor, title, [...lines, `${head} ${T('Failed')}`, T('SpookFailed', { n: points })]);
        }
        lines.push(`${head} ${T('Passed')}`);
        duration = psyker ? { dice: '1', unit: 'hours' } : { dice: '1d5', unit: 'hours' };
        mods = psyker ? { psyRating: 1, psychicPhenomena: 25 } : { psyRating: 1 };
        lines.push(T(psyker ? 'SpookPsyker' : 'SpookNovice'));
    }
    // a new dose replaces the running effect of the same drug (no second effect on top) and cancels the aftermath that a dose would prevent
    for (const e of effectsOf(actor)) {
        const f = flagOf(e);
        if (f.drugId !== id) continue;
        if (f.kind === 'main') await endEffect(actor, e, 'refreshed');
        else if (f.cancelledByDose) await endEffect(actor, e, 'cancelled');
    }
    for (const op of drug.instant ?? []) lines.push(await instant(actor, op));
    if (duration) {
        const { rolled } = await createEffect(actor, { id, name: item.name, img: item.img, kind: 'main', mods, duration, description: plain(item.system?.description) });
        lines.push(T('Lasts', { n: rolled.amount, unit: T(`Unit.${rolled.unit}`) }));
    }
    if (mods.frenzy) {
        const started = await (await import('./frenzy.mjs')).activateFrenzy(actor);
        lines.push(T(started ? 'FrenzyStarted' : 'FrenzyAlready'));
    }
    const note = T(`Note.${id}`);
    if (!note.startsWith('DH2.')) lines.push(note);
    // an effective dose postpones the withdrawal
    await changeState(actor, (s) => (R.addictionOf(s, id) ? R.patchAddiction(s, id, { lastDose: t }) : s));
    await chat(actor, title, lines);
}

/* ------------------------------ Desoleum Fungus: invert a d100 ------------------------------ */

export async function invertRoll(actor, effectId) {
    const effect = actor.effects.get(effectId);
    const flag = effect && flagOf(effect);
    if (!flag?.mods?.inversion || flag.inversionUsed) return;
    const value = await dialogs().prompt({
        window: { title: T('InvertTitle') },
        content: `<p>${esc(T('InvertHint'))}</p><label>${esc(T('InvertLabel'))} <input type="number" name="value" min="1" max="100" autofocus></label>`,
        ok: { label: T('Invert'), callback: (event, button) => Number(button.form.elements.value.value) },
        rejectClose: false,
    });
    const inverted = R.invertD100(value);
    if (inverted === null) return ui.notifications.warn(T('InvertBad'));
    await effect.update({ [`flags.${SYSTEM_ID}.drug.inversionUsed`]: true });
    await chat(actor, T('InvertCard', { name: actor.name }), [T('InvertResult', { from: value, to: inverted }), T('InvertUsed')]);
}

/* ------------------------------ withdrawal attempt ------------------------------ */

export async function attemptWithdrawal(actor, id) {
    const t = now();
    const add = R.addictionOf(readState(actor, t), id);
    const w = R.withdrawal(add, t);
    if (!w.canAttempt) return ui.notifications.warn(T('AttemptedToday'));
    const ok = await dialogs().confirm({ window: { title: T('WithdrawalTitle', { drug: drugName(id) }) }, content: `<p>${esc(T('WithdrawalHint'))}</p>`, yes: { label: T('Try') }, no: { label: T('Cancel') }, rejectClose: false });
    if (!ok) return;
    // the try is booked first: a second click or a second client finds it used
    let claimed = false;
    await changeState(actor, (s) => {
        const a = R.addictionOf(s, id);
        if (!R.withdrawal(a, t).canAttempt) return s;
        claimed = true;
        return R.patchAddiction(s, id, { lastAttempt: t });
    });
    if (!claimed) return ui.notifications.warn(T('AttemptedToday'));
    const wp = R.targetOf(actor.characteristics?.willpower?.total, R.WITHDRAWAL_MODIFIER);
    const to = R.targetOf(actor.characteristics?.toughness?.total, R.WITHDRAWAL_MODIFIER);
    const first = await actor.rollCheck(wp);
    const second = await actor.rollCheck(to);
    const lines = [T('WithdrawalWP', { roll: first.roll.total, target: wp, result: T(first.success ? 'Passed' : 'Failed') }), T('WithdrawalT', { roll: second.roll.total, target: to, result: T(second.success ? 'Passed' : 'Failed') })];
    if (first.success && second.success) {
        await changeState(actor, (s) => R.dropAddiction(s, id));
        lines.push(T('WithdrawalDone', { drug: drugName(id) }));
    } else lines.push(T('WithdrawalFailed', { drug: drugName(id) }));
    await chat(actor, T('WithdrawalTitle', { drug: drugName(id) }), lines);
}

/* ------------------------------ the clock (GM client) ------------------------------ */

const holders = () => [...game.actors.contents, ...game.scenes.contents.flatMap((s) => s.tokens.filter((t) => !t.actorLink && t.actor).map((t) => t.actor))];

/** Effects that are over end; the withdrawal Fatigue comes due; old doses are cleared. Safe to call at any time and from any hook. */
export function processDrugs() {
    return enqueueGM(async () => {
        const t = now();
        for (const actor of holders()) {
            for (const effect of effectsOf(actor)) {
                const flag = flagOf(effect);
                if (R.isOver(flag.end, endContext(flag.end))) await endEffect(actor, effect, 'expired');
            }
            const raw = actor.getFlag(SYSTEM_ID, STATE);
            if (!raw) continue;
            const state = R.prune(raw, t);
            for (const a of state.addictions) {
                if (!R.withdrawal(a, t).fatigueDue) continue;
                let claimed = false;
                await changeState(actor, (s) => {
                    const cur = R.addictionOf(s, a.id);
                    if (!R.withdrawal(cur, t).fatigueDue) return s;
                    claimed = true;
                    return R.patchAddiction(s, a.id, { fatigueFor: cur.lastDose });
                });
                if (claimed) await chat(actor, T('WithdrawalSymptoms', { name: actor.name, drug: drugName(a.id) }), [await instant(actor, { op: 'fatigue', value: 1 })]);
            }
            if (state.log.length !== (raw.log ?? []).length || state.locks.length !== (raw.locks ?? []).length) await changeState(actor, (s) => s);
        }
    });
}

async function enqueueGM(fn) {
    const { isExecutor } = await import('../actions/gm-executor.mjs');
    if (!isExecutor()) return;
    return enqueue(fn);
}

/** The combat is over: the rounds that are left of an effect become clock time */
async function rebaseFor(combat) {
    const { isExecutor } = await import('../actions/gm-executor.mjs');
    if (!isExecutor()) return;
    await enqueue(async () => {
        for (const actor of holders()) {
            for (const effect of effectsOf(actor)) {
                const flag = flagOf(effect);
                if (flag.end?.kind === 'rounds' && flag.end.combatId === combat.id) await effect.update({ [`flags.${SYSTEM_ID}.drug.end`]: R.rebase(flag.end, { now: now(), round: combat.round }) });
            }
        }
    });
}

export function registerDrugs() {
    Hooks.on('updateWorldTime', () => processDrugs());
    Hooks.on('updateCombat', (combat, changed) => { if ('round' in changed || 'turn' in changed) processDrugs(); });
    Hooks.on('deleteCombat', async (combat) => { await rebaseFor(combat); processDrugs(); });
    processDrugs();
}
