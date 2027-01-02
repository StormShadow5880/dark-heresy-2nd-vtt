/**
 * Healing in the chat. Every healing is ONE "healing card" (chat message with flags.dark-heresy-2nd.healing). The card is resolved by
 * the GM client (socket), exactly once: players may not change another character, and a card whose entries are done cannot be applied
 * again (no double application, also not by a double click or a second GM client).
 *
 *   First Aid           Medicae test on the patient (Target, or yourself) -> card
 *   Fate: Heal 1d5      the GM client spends the point, rolls 1d5, heals normal damage only
 *   Endurance           after a successful manifestation: allies within 3 m x PR -> card
 *   Invigourate         after a successful manifestation: fatigue levels for allies within 1 m -> card
 *   Seal Wounds         after a successful manifestation: touch, critical damage first (no Blood Loss effect) -> card
 *   Shape Flesh         after a successful manifestation: optional restoring of a body part (Toughness test, pain faint)
 *   24 h rest           GM dialog (finishRest); it is the long rest that frees First Aid / Seal Wounds again
 *
 * The rules (amounts, order, states, timers) are pure functions in rules/healing.mjs. docs/healing.md lists the readings.
 */
import { chirurgeonFirstAid } from '../rules/rule-gaps.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { isExecutor } from './gm-executor.mjs';
import { conditionsOf } from '../combat/condition-list.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { healingLines, playFloatingNumbers } from '../vfx/vfx.mjs';
import {
    ATTEMPT_KINDS,
    HARDY_NOTE,
    HOURS,
    INVIGOURATE_RADIUS,
    RECOVERY_HOURS,
    STATE_LABELS,
    computeFatigueRemoval,
    computeHealing,
    enduranceHealing,
    enduranceRadius,
    enduranceTargets,
    firstAidHealing,
    firstAidModifiers,
    firstAidRangeProblem,
    attemptStatus,
    healingCardView,
    healingPowerKind,
    injuryState,
    invigourateBudget,
    newAttempt,
    nextRestEpoch,
    sealWoundsHealing,
    timerStatus,
    validateInvigourate,
} from '../rules/healing.mjs';

const HEALING = 'healing';
const SOCKET = `system.${SYSTEM_ID}`;
const CARD = 'systems/dark-heresy-2nd/templates/chat/healing-card-chat.hbs';
const { DialogV2 } = foundry.applications.api;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));

/* -------------------------------------------------------------------------- */
/*  Settings and helpers                                                      */
/* -------------------------------------------------------------------------- */

const worldTime = () => Number(game.time?.worldTime ?? 0);
const actorOf = async (uuid) => {
    const doc = await fromUuid(uuid);
    return doc?.actor ?? doc ?? null;
};

/** Injury state of an actor (from the stored wounds, critical damage and the toughness bonus) */
export function actorInjury(actor) {
    const s = actor.system;
    return injuryState({
        value: s.wounds?.value,
        max: s.wounds?.max,
        critical: s.wounds?.critical,
        toughnessBonus: s.characteristics?.toughness?.bonus,
    });
}

/** Timers of an actor: { key: world time (s) of the last start } */
export const timersOf = (actor) => actor.getFlag(SYSTEM_ID, 'healingTimers') ?? {};
export const timerOf = (actor, key, hours) => timerStatus({ lastTime: timersOf(actor)[key], now: worldTime(), hours });

async function startTimer(actor, key) {
    await actor.setFlag(SYSTEM_ID, 'healingTimers', { ...timersOf(actor), [key]: worldTime() });
}

/* ---------------- one attempt per patient until the next long rest ---------------- */

/** The long rest counter (world setting, raised by the GM's "24 h rest" dialog) */
export const restEpoch = () => {
    try {
        return Math.max(0, Math.floor(Number(game.settings.get(SYSTEM_ID, 'rest-epoch')) || 0));
    } catch {
        return 0;
    }
};
export const attemptsOf = (actor) => actor.getFlag(SYSTEM_ID, 'healingAttempts') ?? {};

/** Notes the attempt on the patient (GM client) */
async function storeAttempt(actor, key, data) {
    if (!ATTEMPT_KINDS[key]) return;
    await actor.setFlag(SYSTEM_ID, 'healingAttempts', { ...attemptsOf(actor), [key]: newAttempt({ epoch: restEpoch(), at: worldTime(), ...data }) });
}

/** Any client: the attempt is noted on the patient (by the GM client, through the socket if this is a player) */
export async function recordAttempt(patient, key, data) {
    if (game.user.isGM) return storeAttempt(patient, key, data);
    game.socket.emit(SOCKET, { type: 'attempt', uuid: patient.uuid, key, data, userId: game.user.id });
}

/** Is the attempt free? If not, only the GM can lift it (dialog). Returns true if the treatment may go on. */
async function attemptAllows(actor, key) {
    const what = ATTEMPT_KINDS[key];
    if (attemptStatus(attemptsOf(actor)[key], restEpoch()).ready) return true;
    if (!game.user.isGM) {
        ui.notifications.warn(`${actor.name} has already been tended with ${what} since the last long rest. The GM can lift this.`);
        return false;
    }
    return DialogV2.confirm({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'One attempt per rest' },
        content: `<p>${esc(actor.name)} has already been tended with ${esc(what)} since the last long rest.</p><p>Do it anyway?</p>`,
        rejectClose: false,
        modal: false,
    }).then((r) => r === true);
}

/* -------------------------------------------------------------------------- */
/*  The card                                                                  */
/* -------------------------------------------------------------------------- */

const render = (card) => foundry.applications.handlebars.renderTemplate(CARD, healingCardView(card));

/**
 * Creates a healing card.
 * entry: { uuid, name, op: { type: 'heal'|'fatigue', amount, allowCritical, consumeFate, die, pinning, timer: {key, hours} } }
 */
async function createHealingCard(card) {
    const full = {
        eyebrow: 'Healing',
        info: [],
        skipped: [],
        state: 'pending',
        requestedBy: game.user.id,
        ...card,
        entries: card.entries.map((e) => ({ state: 'pending', result: null, ...e })),
    };
    // a card without anything to apply is complete at once
    if (!full.entries.length) full.state = card.state ?? 'done';
    const message = await ChatMessage.create({
        author: game.user.id,
        content: await render(full),
        style: CONST.CHAT_MESSAGE_STYLES.OTHER,
        flags: { [SYSTEM_ID]: { [HEALING]: full } },
    });
    return message;
}

let queue = Promise.resolve();
const enqueue = (job) => {
    queue = queue.then(job).catch((error) => console.error('Dark Heresy 2e | healing failed', error));
    return queue;
};

/** Ask the GM client to apply the card (this client if it is the GM) */
export async function requestApply(message) {
    if (game.user.isGM) return enqueue(() => resolveCard(message.id, game.user.id));
    if (!game.users.activeGM) {
        ui.notifications.warn('No GM is here to tend the wounds.');
        return false;
    }
    game.socket.emit(SOCKET, { type: 'healing', messageId: message.id, userId: game.user.id });
    return true;
}

export function registerHealingSocket() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type !== 'healing' || !isExecutor()) return;
        enqueue(() => resolveCard(data.messageId, data.userId));
    });
}

/** GM client: apply every pending entry once, write the results into the card */
async function resolveCard(messageId, userId) {
    const message = game.messages.get(messageId);
    const card = foundry.utils.deepClone(message?.getFlag(SYSTEM_ID, HEALING));
    if (!card || card.state !== 'pending') return;
    const user = game.users.get(userId);
    const healer = card.healerUuid ? await actorOf(card.healerUuid) : null;
    if (!user?.isGM && !(healer?.testUserPermission(user, 'OWNER') || card.requestedBy === userId)) {
        return ui.notifications.warn(`${user?.name ?? 'This user'} may not tend these wounds.`);
    }
    // the card is marked first: a second request meanwhile finds it taken
    card.state = 'working';
    await message.update({ [`flags.${SYSTEM_ID}.${HEALING}.state`]: 'working' });

    for (const entry of card.entries) {
        if (entry.state !== 'pending') continue;
        const actor = await actorOf(entry.uuid);
        if (!actor) {
            Object.assign(entry, { state: 'skipped', reason: 'This soul is no longer among the living records.' });
            continue;
        }
        if (!user?.isGM && !actor.testUserPermission(user, 'OWNER') && card.kind !== 'firstAid' && !healer?.isOwner) {
            // players may heal others only through their own (First Aid / power) card
            Object.assign(entry, { state: 'skipped', reason: 'The Administratum denies your request: no permission.' });
            continue;
        }
        const op = entry.op;
        if (op.consumeFate) {
            const fate = Number(actor.system.fate?.value ?? 0);
            if (fate < 1) {
                Object.assign(entry, { state: 'skipped', reason: 'The Emperor\'s favour is spent: no Fate Point left.' });
                continue;
            }
            // the Point is spent first (Shrine World may not pay for it); a repeated request spends once
            const spent = await actor.spendFate({ label: 'Fate: Heal', requestId: `${messageId}:${entry.uuid}` });
            if (!spent.ok) {
                Object.assign(entry, { state: 'skipped', reason: spent.reason });
                continue;
            }
            const roll = await new Roll(op.die ?? '1d5').evaluate();
            await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: 'Fate: Heal' });
            op.amount = roll.total;
            entry.fateSpent = spent.cost;
        }
        if (op.type === 'fatigue') {
            const r = computeFatigueRemoval(actor.system.fatigue?.value, op.amount);
            await actor.update({ 'system.fatigue.value': r.after });
            entry.result = { ...r, removed: r.removed };
        } else if (op.type !== 'bleeding') {
            const w = actor.system.wounds;
            const before = actorInjury(actor);
            const r = computeHealing({ value: w.value, max: w.max, critical: w.critical }, op.amount, { allowCritical: op.allowCritical !== false });
            await actor.update({ 'system.wounds.value': r.after.value, 'system.wounds.critical': r.after.critical });
            const after = actorInjury(actor);
            entry.result = { ...r, max: w.max, stateBefore: before.state, stateAfter: after.state, pinning: !!op.pinning };
        }
        if (op.stopBleeding || op.type === 'bleeding') {
            const bleeding = conditionsOf(actor).filter((c) => c.id === 'bleeding');
            if (bleeding.length) await actor.deleteEmbeddedDocuments('ActiveEffect', bleeding.map((c) => c.effectId));
            entry.result = { ...entry.result, bleedingStopped: bleeding.length > 0 };
        }
        if (op.timer) await startTimer(actor, op.timer.key);
        entry.state = 'done';
        playFloatingNumbers(entry.uuid, healingLines(entry.result)).catch(() => {});
    }
    card.state = card.entries.some((e) => e.state === 'done') || !card.entries.length ? 'done' : 'rejected';
    if (card.state === 'rejected') card.reason = card.entries.map((e) => e.reason).filter(Boolean).join(' ');
    await message.update({ content: await render(card), [`flags.${SYSTEM_ID}.${HEALING}`]: card });
}

/** Chat: cards that are still pending get their button (visible to everyone who may press it) */
export function bindHealingMessage(message, html) {
    const card = message.getFlag?.(SYSTEM_ID, HEALING);
    if (!card) return;
    const button = html.querySelector('.dh-healing__apply');
    if (!button) return;
    const allowed = game.user.isGM || card.requestedBy === game.user.id;
    if (!allowed) {
        html.querySelector('.dh-healing__buttons')?.remove();
        return;
    }
    // the card is applied automatically when it is created, the button is the fallback if the GM client was not there
    button.addEventListener('click', async (ev) => {
        ev.preventDefault();
        button.disabled = true;
        const ok = await requestApply(message);
        if (ok === false) button.disabled = false;
    });
}

/** The client that created a card asks for the application at once */
export async function createAndApply(card) {
    const message = await createHealingCard(card);
    if (message && message.getFlag(SYSTEM_ID, HEALING)?.state === 'pending') await requestApply(message);
    return message;
}

/* -------------------------------------------------------------------------- */
/*  First Aid                                                                 */
/* -------------------------------------------------------------------------- */

function targetedActor() {
    const targets = [...(game.user.targets ?? [])];
    if (targets.length > 1) {
        ui.notifications.warn('First Aid: choose one patient.');
        return { error: true };
    }
    return { actor: targets[0]?.actor ?? null };
}

/** First Aid by `healer` on the targeted token (or on the healer, if the healer chooses so) */
export async function startFirstAid(healer, { self = false } = {}) {
    if (!healer) return;
    const { actor: targeted, error } = targetedActor();
    if (error) return;
    const patient = self ? healer : targeted;
    if (!patient) return ui.notifications.warn('Who needs help? Target a token first (or treat yourself). Nothing was rolled.');
    if (!['acolyte', 'npc'].includes(patient.type) || !patient.system?.wounds) return ui.notifications.warn(`${patient.name} cannot be treated.`);
    const medicae = healer.system.skills?.medicae;
    if (!medicae || !(Number(medicae.advance) >= 1)) return ui.notifications.warn(`${healer.name} has no training in Medicae.`);

    // in an active combat the healer has to be next to the patient (1.5 m); outside of combat there is no limit
    const inCombat = !!game.combat?.started;
    if (inCombat && patient !== healer) {
        const a = tokenOf(healer);
        const b = tokenOf(patient);
        const distance = a && b && canvas?.grid ? canvas.grid.measurePath([a.center, b.center]).distance : NaN;
        const problem = firstAidRangeProblem({ inCombat, self: false, distance, patientName: patient.name });
        if (problem) return ui.notifications.warn(`${problem} Nothing was rolled.`);
    }

    const injury = actorInjury(patient);
    if (injury.state === 'none') return ui.notifications.info(`${patient.name} is unharmed.`);
    if (!(await attemptAllows(patient, 'firstAid'))) return;

    // Superior Chirurgeon: +20 Medicae, no penalty for a Heavily Damaged patient, only -10 for a Critically Damaged one
    const mods = chirurgeonFirstAid(injury, { superior: hasTalent(talentsOf(healer.items), 'Superior Chirurgeon') }) ?? firstAidModifiers(injury);
    const base = Number(medicae.current ?? 0);
    const dialog = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'First Aid' },
        content: `<p><b>${esc(healer.name)}</b> treats <b>${esc(patient.name)}</b> (${esc(STATE_LABELS[injury.state])}${injury.critical ? `, ${injury.critical} critical` : ''}).</p>
            <details><summary>The numbers</summary><p>Medicae ${base}, modifier ${mods.total >= 0 ? '+' : ''}${mods.total}.</p></details>
            <div class="form-group"><label>Other modifier</label><input type="number" name="extra" value="0" step="10" /></div>
            <p class="notes">Long care over days is the GM\'s business, in the "24 h rest" dialog. ${esc(HARDY_NOTE)}</p>`,
        ok: { label: 'Roll', callback: (ev, button) => Number(new foundry.applications.ux.FormDataExtended(button.form).object.extra) || 0 },
        rejectClose: false,
        modal: false,
    });
    if (dialog === null || dialog === undefined) return;
    const extra = Number(dialog) || 0;
    const target = base + mods.total + extra;
    const check = await healer.rollCheck(target);
    const intelligenceBonus = Number(healer.system.characteristics?.intelligence?.bonus ?? 0);
    const amount = check.success ? firstAidHealing({ intelligenceBonus, ruleDegrees: check.ruleDos }).amount : 0;
    const roll = {
        skill: 'Medicae',
        base,
        roll: check.roll.total,
        target: Math.max(0, target),
        success: check.success,
        shown: check.dos,
        ruleDegrees: check.ruleDos,
        modifiers: [{ name: 'Challenging', value: 0 }, ...mods.parts, ...(extra ? [{ name: 'Other', value: extra }] : [])],
    };
    const info = [`${STATE_LABELS[injury.state]}${injury.critical ? ` (${injury.critical} critical)` : ''} before treatment.`];
    if (check.success) info.push(`The wounds close: ${amount} healed, the worst first.`);
    else info.push('The treatment fails. The wounds stay open.');
    info.push('One attempt per patient until the next long rest: First Aid cannot be tried on this patient again before then.');
    info.push(HARDY_NOTE);
    await createAndApply({
        kind: 'firstAid',
        title: 'First Aid',
        healerName: healer.name,
        healerUuid: healer.uuid,
        subtitle: `Patient: ${patient.name}`,
        roll,
        info,
        entries: check.success && amount > 0 ? [{ uuid: patient.uuid, name: patient.name, op: { type: 'heal', amount, allowCritical: true } }] : [],
        state: check.success && amount > 0 ? 'pending' : 'done',
    });
    // every attempt counts, whether it worked or not
    await recordAttempt(patient, 'firstAid', { success: check.success, amount, healer: healer.name, self: patient === healer });
}

/* -------------------------------------------------------------------------- */
/*  Fate: Heal 1d5                                                            */
/* -------------------------------------------------------------------------- */

export async function startFateHeal(actor) {
    if (!actor) return;
    const fate = Number(actor.system.fate?.value ?? 0);
    if (fate < 1) return ui.notifications.warn(`${actor.name} has no Fate Point left to burn.`);
    const w = actor.system.wounds;
    if (!(w.max - w.value > 0)) return ui.notifications.info(`${actor.name} has no wounds that Fate could mend.`);
    const ok = await DialogV2.confirm({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'Fate: Heal' },
        content: `<p>Burn <b>one</b> Fate Point of ${esc(actor.name)} (${fate} left) to mend 1d5 wounds?</p><p class="notes">Fate mends ordinary wounds only, never the deep ones.</p>`,
        rejectClose: false,
        modal: false,
    });
    if (ok !== true) return;
    await createAndApply({
        kind: 'fate',
        title: 'Fate: Heal 1d5',
        healerName: actor.name,
        healerUuid: actor.uuid,
        info: ['One Fate Point is spent, 1d5 wounds are healed. Critical damage stays.'],
        entries: [{ uuid: actor.uuid, name: actor.name, op: { type: 'heal', die: '1d5', consumeFate: true, allowCritical: false } }],
    });
}

/* -------------------------------------------------------------------------- */
/*  Biomancy: Endurance / Invigourate                                         */
/* -------------------------------------------------------------------------- */

const tokenOf = (actor) => actor?.token?.object ?? actor?.getActiveTokens?.()[0] ?? null;

/**
 * Called after a successful manifestation of a focus power (PsychicActionData). Returns true if the power is a healing power.
 */
export async function requestHealingPower(actionData) {
    const rd = actionData.rollData;
    const kind = healingPowerKind(rd?.power);
    if (!kind) return false;
    const psyker = rd.sourceActor;
    // the effective Psy Rating: the rating put into this manifestation
    const pr = Math.max(0, Math.floor(Number(rd.pr ?? 0)));
    if (!psyker) return false;
    if (!rd.success) {
        // a failed Seal Wounds on a chosen target still uses up that target's attempt
        if (kind === 'sealWounds' && rd.targetActor?.system?.wounds && rd.targetActor !== psyker) {
            await recordAttempt(rd.targetActor, 'sealWounds', { success: false, healer: psyker.name });
        }
        return false;
    }
    // Cauterise needs no Psy Rating of its own: the manifestation is enough
    if (kind === 'cauterise') return cauteriseCard(psyker);
    if (pr < 1) return false;
    if (kind === 'endurance') return enduranceCard(psyker, pr);
    if (kind === 'invigourate') return invigourateCard(psyker, pr);
    if (kind === 'sealWounds') return sealWoundsCard(psyker, pr, rd);
    return shapeFleshRestore(psyker);
}

/** Who is treated: the targeted token or the psyker (a choice if both are possible). Returns an actor or null. */
async function choosePatient(psyker, what) {
    const { actor: targeted, error } = targetedActor();
    if (error) return null;
    if (!targeted || targeted === psyker) return psyker;
    const choice = await DialogV2.wait({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: what },
        content: `<p>Whom does ${esc(psyker.name)} touch?</p>`,
        buttons: [
            { action: 'target', label: targeted.name, default: true },
            { action: 'self', label: 'Myself' },
        ],
        rejectClose: false,
        modal: false,
    }).catch(() => null);
    if (choice === 'target') return targeted;
    if (choice === 'self') return psyker;
    return null;
}

/** Touch range: in an active combat the patient must be within 1.5 m (as First Aid); outside of combat there is no limit */
function touchProblem(psyker, patient) {
    if (patient === psyker || !game.combat?.started) return null;
    const a = tokenOf(psyker);
    const b = tokenOf(patient);
    const distance = a && b && canvas?.grid ? canvas.grid.measurePath([a.center, b.center]).distance : NaN;
    return firstAidRangeProblem({ inCombat: true, self: false, distance, patientName: patient.name });
}

/**
 * Seal Wounds: the effective Psy Rating + degrees of success heal critical damage first, then wounds; it does NOT stop Blood Loss (that is Cauterise). Maiming injuries and
 * lost body parts are not touched. One attempt per patient until the next long rest; no fatigue.
 */
async function sealWoundsCard(psyker, pr, rd) {
    const patient = await choosePatient(psyker, 'Seal Wounds');
    if (!patient) return true;
    if (!patient.system?.wounds) {
        ui.notifications.warn(`${patient.name} cannot be treated.`);
        return true;
    }
    const problem = touchProblem(psyker, patient);
    if (problem) {
        ui.notifications.warn(`${problem} The Warp finds no way to the wounds.`);
        return true;
    }
    const injury = actorInjury(patient);
    // Blood Loss alone is no reason: Seal Wounds does not stop it
    if (injury.state === 'none') {
        ui.notifications.info(`${patient.name} is unharmed.`);
        return true;
    }
    if (!(await attemptAllows(patient, 'sealWounds'))) return true;
    const { amount, degrees } = sealWoundsHealing({ pr, ruleDegrees: rd.ruleDos });
    await createAndApply({
        kind: 'sealWounds',
        title: 'Seal Wounds',
        healerName: psyker.name,
        healerUuid: psyker.uuid,
        subtitle: `Patient: ${patient.name} · Psy Rating ${pr}`,
        info: [
            `${amount} healed (Psy Rating ${pr} + ${degrees} degree${degrees === 1 ? '' : 's'} of success), critical damage first. Blood Loss is not stopped by this power.`,
            'Maiming injuries and lost body parts are not touched. No fatigue.',
            'One attempt per patient until the next long rest.',
        ],
        entries: [{ uuid: patient.uuid, name: patient.name, op: { type: 'heal', amount, allowCritical: true } }],
    });
    await recordAttempt(patient, 'sealWounds', { success: true, amount, healer: psyker.name, self: patient === psyker });
    return true;
}

/**
 * Cauterise (Pyromancy, Half Action, touch): the target, the psyker himself or a character he can touch, loses Blood Loss. Nothing else is
 * healed. No attempt limit and no fatigue.
 */
async function cauteriseCard(psyker) {
    const patient = await choosePatient(psyker, 'Cauterise');
    if (!patient) return true;
    const problem = touchProblem(psyker, patient);
    if (problem) {
        ui.notifications.warn(`${problem} The flames find no way to the wound.`);
        return true;
    }
    if (!conditionsOf(patient).some((c) => c.id === 'bleeding')) {
        ui.notifications.info(`${patient.name} is not suffering from Blood Loss.`);
        return true;
    }
    await createAndApply({
        kind: 'cauterise',
        title: 'Cauterise',
        healerName: psyker.name,
        healerUuid: psyker.uuid,
        subtitle: `Patient: ${patient.name}`,
        info: ['The wound is seared shut: Blood Loss ends. Nothing else is healed.'],
        entries: [{ uuid: patient.uuid, name: patient.name, op: { type: 'bleeding' } }],
    });
    return true;
}

/**
 * Shape Flesh: after a successful manifestation the psyker may use it to regrow a lost body part. The patient must pass a Toughness
 * test (+0); on a failure the pain knocks him out, the body part is restored all the same. Waking up works as after exhaustion;
 * afterwards the fatigue is the Fatigue Threshold minus the Toughness Bonus. The body part itself is for the GM to note (no data model).
 */
async function shapeFleshRestore(psyker) {
    const restore = await DialogV2.confirm({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'Shape Flesh' },
        content: '<p>Restore a <b>lost body part</b>?</p><p class="notes">The patient must pass a Toughness test (+0). If he fails, the pain knocks him unconscious, but the body part returns all the same. No: the power only reshapes appearance.</p>',
        yes: { label: 'Restore a body part' },
        no: { label: 'Appearance only' },
        rejectClose: false,
        modal: false,
    });
    if (restore !== true) return true;
    const patient = await choosePatient(psyker, 'Shape Flesh');
    if (!patient) return true;
    if (!patient.system?.fatigue || !patient.rollCharacteristicCheck) {
        ui.notifications.warn(`${patient.name} cannot be treated this way.`);
        return true;
    }
    const problem = touchProblem(psyker, patient);
    if (problem) {
        ui.notifications.warn(`${problem} The flesh cannot be reached.`);
        return true;
    }
    const check = await patient.rollCharacteristicCheck('toughness');
    const passed = !!check?.success;
    await createHealingCard({
        kind: 'shapeFlesh',
        title: 'Shape Flesh: body part restored',
        healerName: psyker.name,
        healerUuid: psyker.uuid,
        subtitle: `Patient: ${patient.name}`,
        info: [
            `Toughness test (+0): ${check?.roll?.total ?? '?'} vs ${check?.target ?? '?'} – ${passed ? 'passed. The new flesh settles without a sound.' : 'failed. The pain is too much: the patient collapses, but the body part is restored all the same.'}`,
            ...(passed ? [] : ['Waking up works as after exhaustion; afterwards the fatigue is the Fatigue Threshold minus the Toughness Bonus.']),
            'The GM notes which body part is back (the character sheet keeps no limb data).',
        ],
        entries: [],
        state: passed ? 'done' : 'rejected',
        reason: passed ? '' : `${patient.name} loses consciousness.`,
    });
    if (!passed) {
        if (game.user.isGM) await (await import('./fatigue-manager.mjs')).faintFromPain(patient);
        else game.socket.emit(SOCKET, { type: 'pain-faint', uuid: patient.uuid, userId: game.user.id });
    }
    return true;
}

async function pickAllies({ psyker, pr, count, radius, title }) {
    const { DHTargetedActionManager } = await import('./targeted-action-manager.mjs');
    const { pickTokensOnCanvas } = await import('../ui/canvas-pick.mjs');
    const psykerToken = tokenOf(psyker);
    if (!psykerToken) {
        ui.notifications.warn(`${psyker.name} needs a token on the scene to reach out.`);
        return { picked: [], skipped: [] };
    }
    const skipped = [];
    const tokens = await pickTokensOnCanvas({
        count,
        minCount: 0,
        title,
        label: (i) => `Ally ${i + 1}`,
        accept: (token) => {
            if (token.actor?.uuid === psyker.uuid) return 'The psyker is always included.';
            if (!token.actor?.system?.wounds) return `${token.name} cannot be healed.`;
            const d = DHTargetedActionManager.tokenDistance(psykerToken, token);
            if (d > radius) return `${token.name} is ${d} m away, the limit is ${radius} m.`;
            return true;
        },
        onRefuse: (reason, token) => skipped.push({ name: token?.name ?? '?', reason }),
    });
    return { picked: tokens ?? null, skipped };
}

async function enduranceCard(psyker, pr) {
    const radius = enduranceRadius(pr);
    const amount = enduranceHealing(pr);
    const { picked, skipped } = await pickAllies({ psyker, pr, count: enduranceTargets(pr), radius, title: `Endurance: up to ${pr} allies within ${radius} m` });
    if (!picked) return true;
    const targets = [psyker, ...picked.map((t) => t.actor)];
    const entries = [];
    for (const actor of targets) {
        if (entries.some((e) => e.uuid === actor.uuid)) continue;
        const t = timerOf(actor, 'endurance', RECOVERY_HOURS);
        if (!t.ready) {
            skipped.push({ name: actor.name, reason: `still recovering from Endurance (${t.text} left).` });
            continue;
        }
        entries.push({ uuid: actor.uuid, name: actor.name, op: { type: 'heal', amount, allowCritical: true, pinning: true, timer: { key: 'endurance', hours: RECOVERY_HOURS } } });
    }
    await createAndApply({
        kind: 'endurance',
        title: 'Endurance',
        healerName: psyker.name,
        healerUuid: psyker.uuid,
        subtitle: `Psy Rating ${pr}`,
        info: [`${amount} wounds each (Psy Rating ${pr} ÷ 2, rounded up), critical damage first. Pinning is overcome. Range ${radius} m (3 m × Psy Rating), up to ${pr} allies.`, `Each healed character recovers for ${RECOVERY_HOURS} hours before it can benefit again.`],
        skipped,
        entries,
        state: entries.length ? 'pending' : 'rejected',
        reason: entries.length ? '' : 'Nobody could be healed.',
    });
    return true;
}

async function invigourateCard(psyker, pr) {
    const budget = invigourateBudget(pr);
    const { picked, skipped } = await pickAllies({ psyker, pr, count: budget, radius: INVIGOURATE_RADIUS, title: `Invigourate: allies within ${INVIGOURATE_RADIUS} m` });
    if (!picked) return true;
    const all = [psyker, ...picked.map((t) => t.actor)].filter((a, i, arr) => arr.findIndex((x) => x.uuid === a.uuid) === i);
    const rows = all
        .map((a) => `<div class="form-group"><label>${esc(a.name)} <small>(fatigue ${a.system.fatigue?.value ?? 0})</small></label><input type="number" min="0" step="1" name="n-${esc(a.uuid)}" value="0" /></div>`)
        .join('');
    const dist = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'Invigourate' },
        content: `<p>Lift up to <b>${budget}</b> level${budget > 1 ? 's' : ''} of fatigue <b>in total</b> from your allies. No wounds are mended.</p>${rows}`,
        ok: {
            label: 'Apply',
            callback: (ev, button) => {
                const data = new foundry.applications.ux.FormDataExtended(button.form).object;
                return Object.fromEntries(all.map((a) => [a.uuid, Math.floor(Number(data[`n-${a.uuid}`]) || 0)]));
            },
        },
        rejectClose: false,
        modal: false,
    });
    if (!dist) return true;
    const check = validateInvigourate(dist, pr);
    if (!check.ok) {
        ui.notifications.warn(check.error);
        return true;
    }
    const entries = [];
    for (const actor of all) {
        const n = dist[actor.uuid] ?? 0;
        if (n < 1) continue;
        const t = timerOf(actor, 'invigourate', RECOVERY_HOURS);
        if (!t.ready) {
            skipped.push({ name: actor.name, reason: `recovering (${t.text} left).` });
            continue;
        }
        entries.push({ uuid: actor.uuid, name: actor.name, op: { type: 'fatigue', amount: n, timer: { key: 'invigourate', hours: RECOVERY_HOURS } } });
    }
    await createAndApply({
        kind: 'invigourate',
        title: 'Invigourate',
        healerName: psyker.name,
        healerUuid: psyker.uuid,
        subtitle: `Psy Rating ${pr}`,
        info: [`Up to ${budget} fatigue levels in total within ${INVIGOURATE_RADIUS} m. No wounds are healed.`, `Each character recovers for ${RECOVERY_HOURS} hours before it can benefit again.`],
        skipped,
        entries,
        state: entries.length ? 'pending' : 'rejected',
        reason: entries.length ? '' : 'No fatigue was removed.',
    });
    return true;
}

/* -------------------------------------------------------------------------- */
/*  24 hours of rest (GM)                                                     */
/* -------------------------------------------------------------------------- */

/**
 * GM dialog: finish 24 hours of rest for characters. Nothing heals because time passed: the GM confirms the rest type per
 * character. The amounts come from the GM (page 244 / 109 values are not in the system data, see docs/healing.md).
 */
export async function finishRest() {
    if (!game.user.isGM) return ui.notifications.warn('Only the GM calls the end of a rest.');
    const epoch = restEpoch();
    const tended = (a) => Object.values(attemptsOf(a)).some((att) => !attemptStatus(att, epoch).ready);
    const actors = game.actors.filter((a) => a.type === 'acolyte' && a.system.wounds && (a.system.wounds.max - a.system.wounds.value > 0 || a.system.wounds.critical > 0 || a.system.fatigue?.value > 0 || tended(a)));
    if (!actors.length) {
        const ok = await DialogV2.confirm({
            classes: ['dh-ui', 'dh-dialog'],
            window: { title: 'Long rest' },
            content: '<p>Everyone is hale and rested.</p><p>Count it as a long rest anyway? First Aid and Seal Wounds can then be tried on everybody again.</p>',
            rejectClose: false,
            modal: false,
        });
        if (ok !== true) return;
        await game.settings.set(SYSTEM_ID, 'rest-epoch', nextRestEpoch(epoch));
        return ui.notifications.info('A long rest is counted: First Aid and Seal Wounds are free again.');
    }
    const rows = actors
        .map((a) => {
            const inj = actorInjury(a);
            return `<tr data-uuid="${esc(a.uuid)}"><td><input type="checkbox" name="on-${esc(a.id)}" /></td>
                <td><b>${esc(a.name)}</b><br><small>${esc(inj.label)} · ${a.system.wounds.value}/${a.system.wounds.max}${inj.critical ? ` · ${inj.critical} crit.` : ''}${a.system.fatigue?.value > 0 ? ` · fatigue ${a.system.fatigue.value}` : ''}</small></td>
                <td><select name="rest-${esc(a.id)}"><option value="none">no rest</option><option value="rest">full rest</option><option value="bed">bed rest</option></select></td>
                <td><input type="number" min="0" step="1" name="nat-${esc(a.id)}" value="0" title="natural healing (page 244)" /></td>
                <td><input type="number" min="0" step="1" name="ext-${esc(a.id)}" value="0" title="Extended Care (page 109)" /></td>
                <td>${inj.state === 'critical' ? `<label><input type="checkbox" name="tgh-${esc(a.id)}" checked /> Toughness test</label>` : '—'}</td></tr>`;
        })
        .join('');
    const data = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: '24 hours of rest', resizable: true },
        position: { width: 760 },
        content: `<p>Who lay down to rest for a full day? Without true rest nothing heals; with it, all fatigue is gone.</p>
            <table class="wtable wtable--full"><thead><tr><th></th><th>Character</th><th>Rest</th><th>Natural healing</th><th>Extended Care</th><th>Critical</th></tr></thead><tbody>${rows}</tbody></table>
            <p class="notes">The GM enters how much each body mends: the system does not decide that. ${esc(HARDY_NOTE)}</p>
            <p class="notes"><b>Long rest:</b> if anyone rests (full or bed rest), this counts as a long rest for the whole group: First Aid and Seal Wounds can be tried on everybody again.</p>
            <div class="form-group"><label><input type="checkbox" name="reset" /> also reset the Endurance / Invigourate recovery of the chosen characters</label></div>`,
        ok: { label: 'Finish the rest', callback: (ev, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
        rejectClose: false,
        modal: false,
    });
    if (!data) return;
    const entries = [];
    const info = [];
    const longRest = actors.some((a) => data[`on-${a.id}`] && data[`rest-${a.id}`] !== 'none');
    if (longRest) {
        await game.settings.set(SYSTEM_ID, 'rest-epoch', nextRestEpoch(epoch));
        info.push('A long rest is over: First Aid and Seal Wounds can be tried on everybody again.');
    }
    for (const a of actors) {
        if (!data[`on-${a.id}`]) continue;
        const rest = data[`rest-${a.id}`];
        if (rest === 'none') {
            info.push(`${a.name}: no true rest, no healing.`);
            continue;
        }
        let nat = Math.max(0, Math.floor(Number(data[`nat-${a.id}`]) || 0));
        const ext = Math.max(0, Math.floor(Number(data[`ext-${a.id}`]) || 0));
        const inj = actorInjury(a);
        if (inj.state === 'critical' && data[`tgh-${a.id}`]) {
            const check = await a.rollCharacteristicCheck('toughness');
            if (!check?.success) {
                info.push(`${a.name}: the body refuses to knit (Toughness ${check?.roll?.total}). The deep wounds remain.`);
                nat = 0;
            } else info.push(`${a.name}: the body endures (Toughness ${check.roll.total}).`);
        }
        if (data.reset) await a.setFlag(SYSTEM_ID, 'healingTimers', {});
        // 24 hours of rest: all fatigue is gone (6 hours of complete rest are enough)
        if (a.system.fatigue?.value > 0) await (await import('./fatigue-manager.mjs')).applyRestRecovery(a, 24);
        const amount = nat + ext;
        if (amount < 1) continue;
        entries.push({ uuid: a.uuid, name: a.name, op: { type: 'heal', amount, allowCritical: true } });
    }
    await createAndApply({
        kind: 'rest',
        title: '24 hours of rest',
        healerName: game.user.name,
        eyebrow: 'Rest',
        info: info.length ? info : ['Natural healing and Extended Care as entered by the GM.'],
        entries,
        state: entries.length ? 'pending' : 'done',
    });
}

/** Socket: a player's treatment is noted on the patient / a Shape Flesh collapse is carried out (GM client) */
export function registerHealingLockSocket() {
    game.socket.on(SOCKET, async (data) => {
        if (!isExecutor()) return;
        if (data?.type === 'attempt') {
            const actor = await actorOf(data.uuid);
            if (actor) await storeAttempt(actor, data.key, data.data ?? {});
        } else if (data?.type === 'pain-faint') {
            const actor = await actorOf(data.uuid);
            if (actor?.system?.fatigue) await (await import('./fatigue-manager.mjs')).faintFromPain(actor);
        }
    });
}
