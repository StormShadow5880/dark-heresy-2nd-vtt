/**
 * Attack automation in the chat (world setting "Automatic attack resolution").
 *
 * ONE chat message per attack ("attack card") with one row per target. The owner of a target (or the GM) answers in the row:
 * Dodge / Parry / Take the hit. The answer is sent to the GM client (socket), which rolls the evasion test, applies the damage
 * and updates the card: players may neither change a chat message of another user nor damage an NPC.
 *
 *   attack hits -> requestDefence() -> attack card (single target)
 *   Psychic Barrage / Storm: request card "Choose x targets" -> click the targets on the map -> attack card with all targets
 *   Blast: request card "Check area" -> list of the tokens in the area -> attack card with all targets
 *
 * The rules (what a defence prevents, armour and toughness, distances) are in rules/combat-resolution.mjs.
 */
import { isExecutor } from './gm-executor.mjs';
import { showDice } from '../rolls/dice-animation.mjs';
import { evasionPenalty } from '../rules/talent-rules.mjs';
import { sturdyDefence } from '../rules/defence-offers.mjs';
import { traitSet } from '../rules/talent-query.mjs';
import { keyOfShort } from '../rolls/roll-data.mjs';
import { tacticalModifier, choiceNote } from '../tactical/tactical-modifiers.mjs';

/** Predict Attack: Dodge and Parry of the target against THIS attacker are better by the level (the attack card knows only a penalty, so it is a negative penalty) */
function tacticalDefence(rd) {
    if (!rd.targetActor || !rd.sourceActor) return { penalty: 0, note: '' };
    const m = tacticalModifier('defence', { actor: rd.targetActor, tokenUuid: rd.targetTokenUuid ?? null }, { actor: rd.sourceActor, tokenUuid: rd.sourceTokenUuid ?? null });
    if (m.needsChoice) return { penalty: 0, note: choiceNote(m) };
    if (!m.applied) return { penalty: 0, note: '' };
    return { penalty: -m.value, note: `Predict Attack (Analysis, level ${m.applied.tier}): Dodge and Parry of this target against this attacker +${m.value}.` };
}
import { STUN_HIT, stunDefence, stunOutcome } from '../rules/stun.mjs';
import { canUndoRow, deltaOf, mayUndo, undoPatch, undoText } from '../rules/damage-undo.mjs';
import { confirmDialog } from '../prompts/dialog-helpers.mjs';
import { undoAssigned } from './damage-undo.mjs';
import { reactionForfeited, useReactionFor } from '../combat/action-account.mjs';
import { meleeRulesMode } from '../melee-mode.mjs';
import { consumeFeint, inStance } from '../combat/feint.mjs';
import { defenceRequired, isLocked, toggleLock } from '../rules/opposed-melee.mjs';
import { fighterOf } from '../rules/unarmed.mjs';
import { parryOptions } from '../rules/opposed-melee.mjs';
import { feintAttack } from '../rules/feint.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { damageLines, effectOfRoll, playBlast, playResolution } from '../vfx/vfx.mjs';
import { toFormula } from '../rules/formula.mjs';
import { furtherTargetCheck, originSnapshot } from '../rules/psychic-targeting.mjs';
import { lineOfSight } from '../combat/psychic-targeting.mjs';
import { rerolledHit } from '../rules/unarmed.mjs';
import { dodgeDestination } from '../rules/blast-dodge.mjs';
import { nowhereToHideNote } from '../rules/rule-gaps.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { SPRAY_ANGLE, coneDirection, inCone, sprayAvoidOutcome } from '../rules/spray.mjs';
import {
    SPREAD_RANGE_M,
    applyHits,
    attackCardView,
    automatedAttack,
    blastDodge,
    distanceProblem,
    evasionOutcome,
    freshChoice,
    resolveRow,
    usesReaction,
    groupHitsByTarget,
    inBlastRadius,
    newTargetEntry,
    serializeHit,
} from '../rules/combat-resolution.mjs';
import { showsImpact } from '../vfx/vfx-config.mjs';
import { causeOfWeapon } from '../rules/loot/damage-table.mjs';
import { causeOfPsychic } from '../rules/death-record.mjs';
import { deathAutoOn, recordDeath, revokeDeath, tokenOf } from '../combat/death-service.mjs';

const ATTACK = 'attack';
const SPREAD = 'spread';
const SPREAD_RESOLVES = 'spreadResolves';
const BLAST = 'blast';
const BLAST_RESOLVES = 'blastResolves';
const SOCKET = `system.${SYSTEM_ID}`;
const CARD = 'systems/dark-heresy-2nd/templates/chat/attack-card-chat.hbs';

export const autoCombatEnabled = () => {
    try {
        return !!game.settings.get(SYSTEM_ID, 'auto-combat');
    } catch {
        return false;
    }
};

async function actorFromUuid(uuid) {
    const doc = await fromUuid(uuid);
    return doc?.actor ?? doc ?? null;
}

const actorOf = (uuid) => {
    try {
        const doc = fromUuidSync(uuid);
        return doc?.actor ?? doc;
    } catch {
        return null;
    }
};

/** The request cards (spread / blast) that have been answered: the card of the attack carries the flag */
const resolutionOf = (messageId) => game.messages.find((m) => [SPREAD_RESOLVES, BLAST_RESOLVES].some((key) => m.getFlag(SYSTEM_ID, key) === messageId));

/* -------------------------------------------------------------------------- */
/*  The attack card                                                           */
/* -------------------------------------------------------------------------- */

async function renderCard(attack) {
    return foundry.applications.handlebars.renderTemplate(CARD, attackCardView(attack));
}

/**
 * Creates the attack card.
 * @param extraFlags flags of the card, e.g. { spreadResolves: <id of the request card> }
 */
async function createAttackCard({ attacker, weaponName, label, template = null, targets, extraFlags = {}, vfx = null, degrees = null, death = null }) {
    const attack = {
        // what killed, if a hit kills (house rule loot damage): the cause comes from the structured weapon data, never from the name
        death,
        // the degrees of success of the attack test (shown in the result line of the card)
        degrees,
        attackerUuid: attacker.uuid,
        attackerName: attacker.name,
        weaponName,
        label,
        template,
        vfx,
        targets: targets.map((t) => newTargetEntry(t)),
    };
    // Divine Protection: a Spray only affects enemies; the system cannot tell friends, so a note (and a guess from the token dispositions)
    if (label === 'Spray') {
        const { talentsOf } = await import('../rules/talent-query.mjs');
        const { divineNotes } = await import('../rules/divine-protection.mjs');
        const mine = attacker.getActiveTokens?.()[0]?.document?.disposition;
        for (const entry of attack.targets) {
            const token = canvas?.tokens?.placeables?.find((t) => t.actor?.uuid === entry.uuid);
            const notes = divineNotes({ talents: talentsOf(attacker.items), spray: true, sameSide: mine !== undefined && token?.document?.disposition === mine });
            if (notes.length) entry.notes = [...(entry.notes ?? []), ...notes];
        }
    }
    // every row has its own id: several tokens of one actor (linked tokens) share the actor's uuid but are separate rows
    const seen = new Map();
    for (const entry of attack.targets) {
        const n = (seen.get(entry.uuid) ?? 0) + 1;
        seen.set(entry.uuid, n);
        entry.rowId = n === 1 ? entry.uuid : `${entry.uuid}~${n}`;
    }
    await ChatMessage.create({
        author: game.user.id,
        content: await renderCard(attack),
        style: CONST.CHAT_MESSAGE_STYLES.OTHER,
        flags: { [SYSTEM_ID]: { [ATTACK]: attack, ...extraFlags } },
    });
    // Daemonic Disruption: an unstable creature that hits the owner of the talent has to test (a card with a button)
    await (await import('../combat/warp-instability.mjs')).offerDisruption({ attacker, targets: attack.targets }).catch((e) => console.warn('Dark Heresy 2e | disruption', e));
    // Force weapon of a psyker: after a hit the Focus Power button (Half Action, opposed Willpower)
    await (await import('../combat/force-weapon.mjs')).offerForce({ attacker, weapon: attacker.items?.find((i) => i.type === 'weapon' && i.name === attack.weaponName), targets: attack.targets }).catch((e) => console.warn('Dark Heresy 2e | force weapon', e));
}

/* -------------------------------------------------------------------------- */
/*  Answering: buttons -> GM -> result                                        */
/* -------------------------------------------------------------------------- */

/** What a hit of this attack would kill with (structured weapon data, house rule loot damage) */
function deathInfoOf(rd, item = null) {
    try {
        if (rd?.weapon) return { ...causeOfWeapon(rd.weapon), group: rd.weapon.system?.type ?? null, damageType: rd.weapon.system?.damageType ?? null, weaponName: rd.name ?? null };
        const power = item ?? rd?.power;
        return { ...causeOfPsychic({ attackType: power?.system?.attackType, damageType: power?.system?.damageType }), group: 'psychic', damageType: power?.system?.damageType ?? null, weaponName: rd?.name ?? null };
    } catch {
        return null;
    }
}

/** The fields of a death record that come from the attack card */
function deathFromAttack(attack) {
    const d = attack?.death ?? {};
    return { lootCause: d.cause ?? null, areaOfEffect: d.area ?? null, weaponGroup: d.group ?? null, damageType: d.damageType ?? null, weaponName: d.weaponName ?? attack?.weaponName ?? null };
}

/** the id of a row of the attack card (older cards: the actor uuid) */
const rowOf = (entry) => entry.rowId ?? entry.uuid;

let queue = Promise.resolve();
const enqueue = (job) => {
    queue = queue.then(job).catch((error) => console.error('Dark Heresy 2e | attack resolution failed', error));
    return queue;
};

/** A button of a target row was clicked on this client */
async function answerDefence(message, targetUuid, choice, weaponId = null) {
    if (game.user.isGM) return enqueue(() => resolveTarget(message.id, targetUuid, choice, game.user.id, weaponId));
    if (!game.users.activeGM) {
        ui.notifications.warn('No GM is here to judge this attack.');
        return false;
    }
    game.socket.emit(SOCKET, { type: 'defence', messageId: message.id, targetUuid, choice, weaponId, userId: game.user.id });
    return true;
}

/** Only the active GM resolves; players' answers arrive here */
export function registerCombatSocket() {
    game.socket.on(SOCKET, (data) => {
        if (!isExecutor()) return;
        if (data?.type === 'defence') enqueue(() => resolveTarget(data.messageId, data.targetUuid, data.choice, data.userId, data.weaponId ?? null));
        else if (data?.type === 'undo') enqueue(() => undoTarget(data.messageId, data.targetUuid, data.userId));
        else if (data?.type === 'undo-assign') enqueue(() => undoAssigned(data.messageId, data.userId));
        else if (data?.type === 'reroll') enqueue(() => rerollTarget(data.messageId, data.targetUuid, data.userId));
        else if (data?.type === 'bodyguard') enqueue(() => bodyguardStep(data));
        else if (data?.type === 'resolveRequest') enqueue(() => resolveRequest(data));
    });
}

/**
 * Taking a hit back (GM client): only for a row that was applied and not taken back yet, by the GM or an owner of the character that was hit.
 * The row is marked BEFORE the character is changed (a repeated click, message or second client finds it taken); the change is relative
 * to the character as it is now (rules/damage-undo.mjs), so a healing or a later hit in between stays.
 */
async function undoTarget(messageId, targetUuid, userId) {
    const message = game.messages.get(messageId);
    const attack = message?.getFlag(SYSTEM_ID, ATTACK);
    const entry = attack?.targets.find((t) => rowOf(t) === targetUuid);
    if (!entry || !canUndoRow(entry)) return;
    const target = await actorFromUuid(entry.uuid);
    const user = game.users.get(userId);
    if (!target || !mayUndo({ isGM: !!user?.isGM, isOwner: !!user && target.testUserPermission(user, 'OWNER') })) {
        if (userId === game.user.id) ui.notifications.warn(`${user?.name ?? 'This user'} may not take this hit back.`);
        return;
    }
    const delta = deltaOf(entry.result);
    entry.undone = { by: userId, at: Date.now(), ...delta };
    await message.update({ content: await renderCard(attack), [`flags.${SYSTEM_ID}.${ATTACK}`]: attack });
    try {
        await target.update(undoPatch(target.system, delta));
        // the lethal hit is taken back: its death record is void (the GM is told if its loot is already on a board)
        await revokeDeath({ tokenUuid: entry.tokenUuid ?? tokenOf(target)?.uuid ?? null, eventId: `${messageId}:${rowOf(entry)}` });
    } catch (error) {
        // the character could not be changed: the row is open for a new try
        delete entry.undone;
        await message.update({ content: await renderCard(attack), [`flags.${SYSTEM_ID}.${ATTACK}`]: attack });
        throw error;
    }
}

/** Bodyguard (GM client): the row gets the note that the hit goes against the guard (rules/bodyguard.mjs); nothing is moved or assigned */
async function bodyguardStep({ messageId, targetUuid, guardUuid, userId }) {
    const message = game.messages.get(messageId);
    const attack = message?.getFlag(SYSTEM_ID, ATTACK);
    const entry = attack?.targets.find((t) => rowOf(t) === targetUuid);
    if (!entry) return;
    const guard = await actorFromUuid(guardUuid);
    const user = game.users.get(userId);
    if (!guard || (!user?.isGM && !guard.testUserPermission(user, 'OWNER'))) return;
    const { bodyguardStatus, bodyguardNote } = await import('../rules/bodyguard.mjs');
    const { talentsOf } = await import('../rules/talent-query.mjs');
    const status = bodyguardStatus({ talents: talentsOf(guard.items), guardUuid: guard.uuid, targetUuid: entry.uuid, attackerUuid: attack.attackerUuid, rowState: entry.state, alreadyGuarded: !!entry.bodyguard });
    if (!status.ok) return userId === game.user.id ? ui.notifications.warn(`Bodyguard: ${status.reason}.`) : undefined;
    entry.bodyguard = { uuid: guard.uuid, name: guard.name };
    entry.notes = [...(entry.notes ?? []), bodyguardNote({ guard: guard.name, target: entry.name, melee: !!entry.melee })];
    await message.update({ content: await renderCard(attack), [`flags.${SYSTEM_ID}.${ATTACK}`]: attack });
}

/** Sends the Bodyguard step to the executor (or handles it here) */
export async function requestBodyguard(message, targetUuid, guardUuid) {
    const data = { type: 'bodyguard', messageId: message.id, targetUuid, guardUuid, userId: game.user.id };
    if (isExecutor()) return enqueue(() => bodyguardStep(data));
    if (!game.users.activeGM) return ui.notifications.warn('No GM is here to note this on the card.');
    game.socket.emit(SOCKET, data);
}

/** The open rows of an attack card (for the Bodyguard menu): [{ rowId, name, tokenUuid, uuid }] */
export function openRowsOf(message) {
    const attack = message?.getFlag(SYSTEM_ID, ATTACK);
    return (attack?.targets ?? []).filter((t) => t.state === 'open' && !t.bodyguard).map((t) => ({ rowId: rowOf(t), name: t.name, tokenUuid: t.tokenUuid ?? null, uuid: t.uuid, attackerUuid: attack.attackerUuid }));
}

/** Unarmed Specialist: the attacker re-rolls the damage of the open row once (GM client). The new roll replaces the old one. */
async function rerollTarget(messageId, targetUuid, userId) {
    const message = game.messages.get(messageId);
    const attack = message?.getFlag(SYSTEM_ID, ATTACK);
    const entry = attack?.targets.find((t) => rowOf(t) === targetUuid);
    if (!entry || entry.state !== 'open' || !entry.reroll?.available) return;
    const attacker = await actorFromUuid(attack.attackerUuid);
    const user = game.users.get(userId);
    if (!user?.isGM && !attacker?.testUserPermission(user, 'OWNER')) return ui.notifications.warn(`${user?.name ?? 'This user'} may not re-roll for ${attacker?.name ?? 'this attack'}.`);
    // claimed before rolling: a repeated message finds it used
    entry.reroll = { available: false, used: true, from: entry.hits.map((h) => h.totalDamage) };
    entry.hits = await Promise.all(
        entry.hits.map(async (hit) => {
            if (!hit.damageFormula) return hit;
            const roll = await new Roll(hit.damageFormula).evaluate();
            showDice(roll);
            return { ...rerolledHit(hit, roll.total), damageDice: String(roll.result ?? roll.total) };
        }),
    );
    entry.reroll.to = entry.hits.map((h) => h.totalDamage);
    entry.notes = [...(entry.notes ?? []), `Unarmed Specialist: damage re-rolled (${entry.reroll.from.join(', ')} → ${entry.reroll.to.join(', ')}). Righteous Fury of the first roll is not checked again: the GM decides.`];
    await message.update({ content: await renderCard(attack), [`flags.${SYSTEM_ID}.${ATTACK}`]: attack });
}

/* -------------------------------------------------------------------------- */
/*  Spread / blast requests: the attack card is created by the active GM client */
/* -------------------------------------------------------------------------- */

/** Sends the chosen targets of a spread / blast request to the active GM client (or handles them here when this client is it) */
export function submitRequest(data) {
    const message = { type: 'resolveRequest', userId: game.user.id, ...data };
    if (isExecutor()) return enqueue(() => resolveRequest(message));
    if (!game.users.activeGM) {
        ui.notifications.warn('No GM is here to judge this attack.');
        return false;
    }
    game.socket.emit(SOCKET, message);
    return true;
}

/**
 * Active GM client only: checks who may answer and that the request is still open, claims it (before anything is created, so a repeated
 * click, a repeated message or another client finds it taken) and creates the attack card with all targets.
 */
export async function resolveRequest({ kind, messageId, userId, payload }) {
    const key = kind === 'spread' ? SPREAD : kind === 'blast' ? BLAST : null;
    const message = game.messages.get(messageId);
    const flags = key ? message?.getFlag(SYSTEM_ID, key) : null;
    if (!flags || flags.claimed || resolutionOf(messageId)) return;
    const user = game.users.get(userId);
    const attacker = await actorFromUuid(flags.attackerUuid);
    if (!attacker || !user || (!user.isGM && !attacker.testUserPermission(user, 'OWNER'))) {
        if (userId === game.user.id) ui.notifications.warn(`${user?.name ?? 'This user'} may not answer for ${attacker?.name ?? 'this attack'}.`);
        return;
    }
    await message.update({ [`flags.${SYSTEM_ID}.${key}.claimed`]: userId });
    try {
        const origin = flags.origin ? { psychicOrigin: { ...flags.origin, ...(payload?.checks ? { furtherTargets: payload.checks } : {}) } } : {};
        if (kind === 'spread') {
            const initial = await actorFromUuid(flags.targetUuid);
            const extra = (payload?.targetUuids ?? []).slice(0, Math.max(0, flags.hits.length - 1));
            if (!initial || extra.length !== flags.hits.length - 1) throw new Error('The targets do not fit the hits.');
            const actors = new Map([[initial.uuid, initial]]);
            for (const uuid of extra) actors.set(uuid, await actorFromUuid(uuid));
            if ([...actors.values()].some((a) => !a)) throw new Error('A target does not exist any more.');
            const groups = groupHitsByTarget(flags.hits, [initial.uuid, ...extra]);
            const storm = /storm/i.test(flags.attackType);
            await createAttackCard({
                attacker,
                weaponName: flags.powerName,
                label: flags.attackType,
                targets: groups.map((g) => ({ target: actors.get(g.targetId), hits: g.hits, melee: false, storm, psychic: true })),
                death: flags.death ?? null,
                extraFlags: { [SPREAD_RESOLVES]: messageId, ...origin },
            });
        } else {
            const radius = Number(payload?.radius) || flags.radius;
            const targets = [];
            for (const uuid of payload?.hit ?? []) {
                const actor = await actorFromUuid(uuid);
                if (!actor) continue;
                const distance = Number(payload.distances?.[uuid]) || 0;
                const area = { ...blastDodge({ distanceFromCentre: distance, radius, agilityBonus: actor.characteristics?.agility?.bonus, blocked: (payload.blocked ?? []).includes(uuid) }), distance, tokenUuid: uuid };
                targets.push({ target: actor, hits: [flags.hit], melee: false, area, psychic: !!flags.psychic });
            }
            if (!targets.length) throw new Error('Nobody is hit.');
            await createAttackCard({ attacker, weaponName: flags.powerName, label: flags.label, template: payload?.template ?? flags.template ?? null, targets, death: flags.death ?? null, extraFlags: { [BLAST_RESOLVES]: messageId, ...origin } });
        }
    } catch (error) {
        // nothing was created: the request is open again
        console.error('Dark Heresy 2e | request could not be resolved', error);
        ui.notifications.warn(`The blow went astray: ${error.message}`);
        await message.update({ [`flags.${SYSTEM_ID}.${key}.claimed`]: null });
    }
}

/** GM: lock or unlock a defence for this attack (Frenzy, surprise, incapacity, a Feint the system could not record). Stored with the attack. */
async function lockTarget(messageId, targetUuid, kind, userId) {
    const user = game.users.get(userId);
    if (!user?.isGM) return ui.notifications.warn('Only the GM can bar a defence.');
    const message = game.messages.get(messageId);
    const attack = message?.getFlag(SYSTEM_ID, ATTACK);
    const entry = attack?.targets.find((t) => rowOf(t) === targetUuid);
    if (!entry || entry.state !== 'open' || entry.mode !== 'opposed') return;
    entry.locks = toggleLock(entry.locks, kind);
    await message.update({ content: await renderCard(attack), [`flags.${SYSTEM_ID}.${ATTACK}`]: attack });
}

async function answerUndo(message, targetUuid) {
    if (game.user.isGM) return enqueue(() => undoTarget(message.id, targetUuid, game.user.id));
    if (!game.users.activeGM) return ui.notifications.warn('No GM is here to put this right.');
    game.socket.emit(SOCKET, { type: 'undo', messageId: message.id, targetUuid, userId: game.user.id });
    return true;
}

async function answerReroll(message, targetUuid) {
    if (game.user.isGM) return enqueue(() => rerollTarget(message.id, targetUuid, game.user.id));
    if (!game.users.activeGM) return ui.notifications.warn('No GM is here to hear this.');
    game.socket.emit(SOCKET, { type: 'reroll', messageId: message.id, targetUuid, userId: game.user.id });
    return true;
}

/** GM client: roll the evasion test, apply the remaining hits, update the card */
async function resolveTarget(messageId, targetUuid, choice, userId, weaponId = null) {
    const message = game.messages.get(messageId);
    const attack = message?.getFlag(SYSTEM_ID, ATTACK);
    const entry = attack?.targets.find((t) => rowOf(t) === targetUuid);
    if (!entry || entry.state === 'done') return;
    const target = await actorFromUuid(entry.uuid);
    if (!target) return ui.notifications.warn('This target is gone from the field.');
    const user = game.users.get(userId);
    if (!user?.isGM && !target.testUserPermission(user, 'OWNER')) return ui.notifications.warn(`${user?.name ?? 'This user'} may not answer for ${target.name}.`);
    if (!entry.choices.some((c) => c.id === choice && (c.weaponId ?? null) === (weaponId ?? null))) return ui.notifications.warn(`${target.name} cannot choose ${choice} here.`);
    // after a failed attack the opposed test must be made: Take the Hit is not an option while a defence is possible
    if (choice === 'none' && defenceRequired(entry)) return ui.notifications.warn('The blow is coming: roll a defence (Parry or Dodge).');
    // a defence the GM locked for this attack (or a Feint) cannot be done, by anybody; Take the Hit stays possible
    if (entry.mode === 'opposed' && isLocked(entry.locks, choice)) return ui.notifications.warn(entry.locks.reasons?.[choice] ?? 'This defence is locked for this attack.');

    // Take the Hit is settled here; a Dodge or Parry gets its outcome from the evasion test below
    let outcome = choice === 'dodge' || choice === 'parry' || choice === 'avoid' || choice === 'witch' ? null : resolveRow(entry, choice, null, null).outcome;
    let evasion = null;
    if (choice === 'avoid') {
        // Spray: the free Agility test (Dodge with Leaping Dodge), no Reaction. Success: every hit is avoided. Failure: the row stays open, the usual Dodge (Reaction) follows.
        const avoid = entry.choices.find((c) => c.id === 'avoid');
        const check = await target.rollCheck(Number(avoid.target), { unnaturalKey: keyOfShort(target, 'agility') });
        evasion = { label: 'Avoid Spray', roll: check.roll.total, target: Number(avoid.target), success: check.success, degrees: check.ruleDos, failedBy: check.ruleDof ?? 0 };
        if (!check.success) {
            entry.choices = entry.choices.filter((c) => c.id !== 'avoid');
            entry.notes = [...(entry.notes ?? []), `Avoid Spray: rolled ${check.roll.total} against ${avoid.target}, failed. A Dodge (Reaction) is still possible.`];
            await message.update({ content: await renderCard(attack), [`flags.${SYSTEM_ID}.${ATTACK}`]: attack });
            return;
        }
        outcome = sprayAvoidOutcome(entry.hits.length);
    } else if (choice === 'dodge' || choice === 'parry' || choice === 'witch') {
        if (!usesReaction({ mode: entry.mode, choice })) {
            // Opposed Melee: the defence is free (no Reaction used), but a character that gave up its Reaction (All Out Attack) cannot evade
            if (reactionForfeited(target)) return ui.notifications.warn(`${target.name} has given up the Reaction this round: no Evasion.`);
        } else if (!(await useReactionFor(target, `${messageId}:${targetUuid}`, choice === 'dodge' ? 'a Dodge' : choice === 'witch' ? 'Deny the Witch' : 'a Parry'))) {
            // a Dodge or Parry uses the Reaction of the round (once per attack and target: a repeated answer does not use a second one)
            return;
        }
        // the number of the card (a Parry of an unarmed defender against an armed attacker is already reduced by 20)
        // optional mode: the choice is checked against the CURRENT state (weapon put away, Reaction given up meanwhile) and the number is the current one
        const current = freshChoice(target, entry, choice, weaponId, { forfeited: reactionForfeited(target) });
        if (!current) return ui.notifications.warn(`${target.name} can no longer ${choice}: things have changed.`);
        let targetNumber = Number(current.target ?? target.skills?.[choice]?.current);
        if (!Number.isFinite(targetNumber)) return ui.notifications.warn(`${target.name} has no skill for that.`);
        // Penitent Psyker: a psychic power that is resisted or avoided may be helped with Fatigue of the Penitent Psyker (+10 per level)
        const support = entry.psychic && (choice === 'dodge' || choice === 'witch') ? await (await import('../combat/penitent.mjs')).offerPenitent(target) : null;
        if (support) targetNumber += support.bonus;
        const defSkill = choice === 'witch' ? null : target.skills?.[choice];
        let check = await target.rollCheck(targetNumber, { unnaturalKey: choice === 'witch' ? 'willpower' : keyOfShort(target, defSkill?.characteristic || defSkill?.characteristics?.[0]) });
        if (support) await (await import('../combat/penitent.mjs')).penitentAfter(support, check.roll.total);
        // Shield Wall: one failed Parry with a shield per round may be rolled again; the new roll replaces the first (asked on this client, before any hit is applied)
        {
            const { shieldWallOffer, shieldWallUsed } = await import('../rules/shield-wall.mjs');
            const { talentsOf: talentsFor } = await import('../rules/talent-query.mjs');
            const used = shieldWallUsed({ used: target.getFlag?.(SYSTEM_ID, 'shieldWall') ?? null, combatId: game.combat?.id ?? null, round: game.combat?.round ?? 0 });
            if (shieldWallOffer({ talents: talentsFor(target.items ?? []), choice, weaponName: current.weaponName ?? '', success: check.success, used })
                && (await foundry.applications.api.DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Shield Wall' }, content: `<p>${foundry.utils.escapeHTML(`${target.name}'s Parry failed (${check.roll.total} against ${targetNumber}). Shield Wall: roll it again? The new roll replaces the first. Once per round.`)}</p>`, rejectClose: false, modal: false })) === true) {
                if (game.combat?.started) await target.setFlag(SYSTEM_ID, 'shieldWall', { combatId: game.combat.id, round: game.combat.round });
                const first = check.roll.total;
                check = await target.rollCheck(targetNumber, { unnaturalKey: keyOfShort(target, defSkill?.characteristic || defSkill?.characteristics?.[0]) });
                entry.notes = [...(entry.notes ?? []), `Shield Wall: the Parry (${first}) failed and was rolled again: ${check.roll.total} against ${targetNumber}, ${check.success ? 'passed' : 'failed'}.`];
            }
        }
        // the RULE degrees: a plain success is one degree and prevents one hit
        const resolved = resolveRow(entry, choice, check, targetNumber);
        outcome = resolved.outcome;
        if (resolved.compare) entry.compare = resolved.compare;
        evasion = { label: choice === 'dodge' ? 'Dodge' : choice === 'witch' ? 'Deny the Witch' : current.weaponName && entry.choices.filter((c) => c.id === 'parry').length > 1 ? `Parry (${current.weaponName})` : 'Parry', roll: check.roll.total, target: targetNumber, success: check.success, degrees: check.ruleDos, failedBy: check.ruleDof ?? 0 };
    }
    // Counter Attack: a successful Parry opens one free Standard Attack on the attacker (stored on the defender, combat/follow-up.mjs)
    if (choice === 'parry' && evasion?.success) {
        try {
            await offerCounterAttack({ target, attack, weaponId, messageId });
        } catch (e) {
            console.warn('Dark Heresy 2e | counter attack', e);
        }
    }
    const result = outcome.missed || entry.stun ? null : await applyHits(target, outcome.remaining, {
        takedown: !!entry.takedown,
        // the first hit that kills writes the death record of THIS token (once per attack row and event)
        onDeath: (info) => deathAutoOn() && recordDeath({ ...info, ...deathFromAttack(attack), tokenUuid: entry.tokenUuid ?? tokenOf(target)?.uuid ?? null, eventId: `${messageId}:${rowOf(entry)}`, attackerUuid: attack.attackerUuid, combatId: game.combat?.id ?? null, round: game.combat?.round ?? null }),
    });
    // Takedown: damage was left after armour and Toughness Bonus -> no wounds, a Toughness test (+/-0): a failure means Stunned for one round and Prone
    if (result?.takedown) {
        try {
            const { takedownOutcome } = await import('../rules/tactical/melee-talents.mjs');
            const { addCondition } = await import('../combat/conditions.mjs');
            const tb = Number(target.skills?.toughness?.current ?? target.characteristics?.toughness?.total);
            const check = await target.rollCheck(tb);
            const t = takedownOutcome({ remainingDamage: Math.max(...result.takedown.hits.map((h) => h.remaining)), toughnessTestPassed: check.success });
            entry.takedownResult = { roll: check.roll.total, target: tb, passed: check.success, stunned: t.stunned, prone: t.prone };
            if (t.stunned) await addCondition(target, { id: 'stunned', source: { kind: 'takedown', label: (await actorFromUuid(attack.attackerUuid))?.name ?? '' }, end: { type: 'fixed', unit: 'turns', amount: 1 } });
            if (t.prone) await addCondition(target, { id: 'prone', source: { kind: 'takedown', label: (await actorFromUuid(attack.attackerUuid))?.name ?? '' } });
        } catch (e) {
            console.warn('Dark Heresy 2e | takedown', e);
        }
    }
    // Stun Attack: a blow that was not turned away is followed by the stun roll against the head armour
    if (entry.stun && !outcome.missed) {
        const stunRoll = new Roll(`1d10+${entry.stun.bonus}`, {});
        await stunRoll.evaluate();
        entry.stun = { ...entry.stun, ...stunOutcome({ total: stunRoll.total, ...stunDefence(target.system.armour?.head) }), total: stunRoll.total };
        // a stun (or a tie) costs 1 Fatigue; a stun of N rounds is a condition of N turns of the target. A tie has no stun state.
        try {
            const { addCondition, applyFatigue } = await import('../combat/conditions.mjs');
            if (entry.stun.fatigue) await applyFatigue(target, entry.stun.fatigue);
            if (entry.stun.stunned && entry.stun.rounds > 0) {
                await addCondition(target, { id: 'stunned', source: { kind: 'stun-attack', label: (await actorFromUuid(attack.attackerUuid))?.name ?? '' }, end: { type: 'fixed', unit: 'turns', amount: entry.stun.rounds } });
            }
        } catch (e) {
            console.warn('Dark Heresy 2e | stun condition', e);
        }
    }

    Object.assign(entry, {
        state: 'done',
        choice,
        evasion,
        outcome: { prevented: outcome.prevented, missed: outcome.missed },
        result,
        maxWounds: target.system.wounds.max,
    });
    await message.update({ content: await renderCard(attack), [`flags.${SYSTEM_ID}.${ATTACK}`]: attack });
    // a successful Dodge against a Blast: the token leaves the area (to just outside the edge)
    if (choice === 'dodge' && evasion?.success && entry.area) await moveDodger(target, attack.template, entry.area.tokenUuid).catch((error) => console.warn('Dark Heresy 2e | dodge move failed', error));
    // animation: shot, waiting, then the result (impact and floating number only after a real hit). Once per row, not awaited.
    playResolution({
        effect: attack.vfx,
        attackerUuid: attack.attackerUuid,
        targetUuid: entry.uuid,
        impact: !!attack.vfx && showsImpact(entry),
        lines: outcome.missed ? [] : damageLines(result),
    }).catch(() => {});
    if (attack.targets.every((t) => t.state === 'done')) await removeBlastTemplate(attack.template);
}

/**
 * Moves the token of a target that dodged a Blast to just outside the circle (any direction). Needs the template of the card
 * (centre, radius) and one token of the target on its scene; hex grids are not snapped, walls and other tokens are not considered.
 */
async function moveDodger(target, template, tokenUuid = null) {
    let enabled = true;
    try {
        enabled = !!game.settings.get(SYSTEM_ID, 'blast-dodge-move');
    } catch {
        /* setting not registered: default on */
    }
    if (!enabled || !template) return;
    const scene = game.scenes.get(template.sceneId);
    // the token that stood in the area (several tokens may share one actor), else the token of the actor
    let doc = null;
    try {
        const found = tokenUuid ? fromUuidSync(tokenUuid) : null;
        doc = found?.documentName === 'Token' ? found : null;
    } catch {
        doc = null;
    }
    doc ??= target.token ?? scene?.tokens.find((t) => t.actorId === target.id);
    if (!scene || !doc || !(template.radiusPx > 0)) return;
    const gridPx = scene.grid.type === CONST.GRID_TYPES.SQUARE ? scene.grid.size : 0;
    const to = dodgeDestination({ centre: { x: template.x, y: template.y }, token: { x: doc.x, y: doc.y, width: doc.width * scene.grid.size, height: doc.height * scene.grid.size }, radiusPx: template.radiusPx, gridPx });
    if (to) await doc.update({ x: to.x, y: to.y });
}

/** Called for every rendered chat message */
export async function bindDefenceMessage(message, html) {
    if (message.getFlag?.(SYSTEM_ID, SPREAD)) return bindSpreadMessage(message, html);
    if (message.getFlag?.(SYSTEM_ID, BLAST)) return bindBlastMessage(message, html);
    const attack = message.getFlag?.(SYSTEM_ID, ATTACK);
    if (!attack) return;
    // taken back: a done row that carries damage (GM or the owner of the character that was hit)
    html.querySelectorAll('.dh-target.is-done').forEach((row) => {
        const button = row.querySelector('.dh-target__undo');
        if (!button) return;
        const rowEntry = attack.targets.find((t) => rowOf(t) === row.dataset.uuid);
        if (!game.user.isGM && !actorOf(rowEntry?.uuid ?? row.dataset.uuid)?.isOwner) return button.closest('p')?.remove();
        button.addEventListener('click', async (ev) => {
            ev.preventDefault();
            const ok = await confirmDialog({ title: 'Take the hit back?', content: `<p>Give back ${undoText(deltaOf(rowEntry?.result))} to ${foundry.utils.escapeHTML(rowEntry?.name ?? 'the target')}? Later changes of the character stay.</p>` });
            if (!ok) return;
            button.disabled = true;
            const sent = await answerUndo(message, row.dataset.uuid);
            if (sent === false) button.disabled = false;
        });
    });
    html.querySelectorAll('.dh-target.is-open').forEach((row) => {
        const uuid = row.dataset.uuid;
        // GM lock buttons (optional melee rules): only a GM sees them, the GM client executes
        const gmBox = row.querySelector('.dh-target__gm');
        if (gmBox) {
            if (!game.user.isGM) gmBox.remove();
            else
                gmBox.querySelectorAll('.dh-target__lock').forEach((b) =>
                    b.addEventListener('click', (ev) => {
                        ev.preventDefault();
                        enqueue(() => lockTarget(message.id, uuid, b.dataset.lock, game.user.id));
                    }),
                );
        }
        // the attacker (or a GM) may re-roll the damage once (Unarmed Specialist)
        const rerollButton = row.querySelector('.dh-target__reroll');
        if (rerollButton) {
            if (!game.user.isGM && !actorOf(attack.attackerUuid)?.isOwner) rerollButton.remove();
            else
                rerollButton.addEventListener('click', async (ev) => {
                    ev.preventDefault();
                    rerollButton.disabled = true;
                    const sent = await answerReroll(message, uuid);
                    if (sent === false) rerollButton.disabled = false;
                });
        }
        const buttons = row.querySelector('.dh-target__buttons');
        if (!buttons) return;
        const rowEntry = attack.targets.find((t) => rowOf(t) === uuid);
        if (!game.user.isGM && !actorOf(rowEntry?.uuid ?? uuid)?.isOwner) {
            buttons.remove();
            row.querySelector('.dh-target__wait')?.replaceChildren(`Waiting for the owner of ${attack.targets.find((t) => rowOf(t) === uuid)?.name ?? 'the target'}.`);
            return;
        }
        buttons.querySelectorAll('.dh-target__choice').forEach((button) =>
            button.addEventListener('click', async (ev) => {
                ev.preventDefault();
                buttons.querySelectorAll('button').forEach((b) => (b.disabled = true));
                const sent = await answerDefence(message, uuid, button.dataset.choice, button.dataset.weapon || null);
                if (sent === false) buttons.querySelectorAll('button').forEach((b) => (b.disabled = false));
            }),
        );
    });
}

/* -------------------------------------------------------------------------- */
/*  Entry point: an attack hit a target                                       */
/* -------------------------------------------------------------------------- */

/**
 * Called when an attack roll is done. Returns false if nothing is automated (no target, no hit, setting off, attack types
 * that are not automated).
 */
export async function requestDefence(actionData) {
    const rd = actionData.rollData;
    const hits = actionData.rollData?.isStun ? [STUN_HIT] : actionData.damageData?.hits ?? [];
    const attackItem = rd?.weapon ?? (rd?.hasDamage ? rd?.power : null);
    // a prepared Feint covers the next melee Standard Attack against that target; it is used up by this attack, whether it hits or not (optional melee rules only)
    let followsFeint = false;
    if (autoCombatEnabled() && rd?.targetActor && rd.weapon && feintAttack({ melee: rd.weapon.isMelee, action: rd.action }) && meleeRulesMode() === 'opposed') {
        followsFeint = await consumeFeint(rd.sourceActor, rd.targetActor);
    }
    // a blast centred on a point of the map has no target actor
    const pointBlast = !!rd.targetPoint && !rd.targetActor && !!attackItem && automatedAttack(attackItem).blast;
    if (!autoCombatEnabled() || !attackItem || (!rd.targetActor && !pointBlast)) return false;
    // optional melee rules: the opposed test is made also when the melee attack FAILED (the defender may still roll); a failed attack never hits.
    // Actions without damage (Feint, Stun, Knock Down) have their own opposed tests and are not part of it.
    const opposedMiss = !rd.success && !!rd.weapon?.isMelee && !rd.ignoreDamage && !rd.isOpposed && meleeRulesMode() === 'opposed';
    if (!rd.success && !opposedMiss) return false;
    // a failed attack in the optional mode carries the preliminary hit: it only counts if the attacker wins the comparison
    if (!hits.length) return false;
    const kind = automatedAttack(attackItem);
    if (!kind.automated) {
        if (kind.reason) ui.notifications.info(kind.reason);
        return false;
    }
    // Spray (flame weapons) hits everybody in a cone: no cone targeting yet
    if (rd.weapon && rd.success && rd.hasAttackSpecial?.('Spray')) {
        if (await requestSpray({ rd, hits })) return true;
        ui.notifications.info('A spray sweeps a whole cone. Use the hit buttons on the card.');
        return false;
    }
    // Weapons with the Blast quality: the area around the target is checked like a psychic blast
    if (rd.weapon && rd.success && rd.hasAttackSpecial?.('Blast')) {
        const level = Number(rd.getAttackSpecial('Blast')?.level);
        return requestBlast({ rd, hits, radius: Number.isFinite(level) && level > 0 ? level : null, label: 'Blast' });
    }
    // the radius: entered before the roll (a power without radius in the data), else the data of the power (`system.targeting.radius`, `special.blast`)
    if (kind.blast && rd.success) return requestBlast({ rd, hits, radius: Number(rd.blastRadius) > 0 ? Number(rd.blastRadius) : await blastRadius(attackItem, rd.pr, rd.targeting?.radius ?? null), label: 'Psychic Blast' });
    if (kind.spread && rd.success && hits.length > 1) return requestSpread({ rd, hits, attackItem });
    const storm = String(attackItem.system?.attackType ?? '').toLowerCase() === 'psychic storm';
    // one target: a single hit, or several hits of one attack (bursts, Swift / Lightning Attack, Barrage, Storm)
    await createAttackCard({
        attacker: rd.sourceActor,
        weaponName: rd.name,
        label: rd.weapon ? 'Attack' : attackItem.system?.attackType || 'Psychic attack',
        degrees: rd.success ? rd.ruleDos : null,
        death: deathInfoOf(rd, attackItem),
        targets: [
            {
                target: rd.targetActor,
                tokenUuid: rd.targetTokenUuid ?? null,
                psychic: !rd.weapon,
                hits,
                melee: kind.melee,
                storm,
                // armed: wields a melee weapon; in the optional mode a character with natural weapons counts as armed even for the unarmed attack
                attackerArmed: !!(kind.melee && rd.weapon && (!rd.weapon.isUnarmedAttack || (meleeRulesMode() === 'opposed' && ['naturalweapons', 'deadlynaturalweapons'].some((n) => fighterOf(rd.sourceActor)?.traits?.has(n))))),
                feint: followsFeint,
                // Stun Attack: the card asks only 'parried, dodged or struck'; the stun roll follows a blow that was not turned away
                stun: rd.isStun ? { bonus: Number(rd.sourceActor?.getCharacteristicFuzzy?.('Strength')?.bonus) || 0 } : null,
                // combat talents: Inescapable Attack (-10 per degree of a successful attack to every evasion), Killing Strike (cannot be avoided)
                evasionPenalty: evasionPenalty({ perDegree: rd.talentPlan?.effects.evasionPenaltyPerDegree ?? 0, success: rd.success, degrees: rd.ruleDos }) + tacticalDefence(rd).penalty - sturdyOf(rd).value,
                tacticalNote: [tacticalDefence(rd).note, sturdyOf(rd).note, nowhereToHideNote({ talents: talentsOf(rd.sourceActor?.items), success: rd.success, degrees: rd.ruleDos, melee: kind.melee })].filter(Boolean).join(' '),
                takedown: !!rd.talentPlan?.applied?.some((a) => a.id === 'takedown'),
                inescapable: evasionPenalty({ perDegree: rd.talentPlan?.effects.evasionPenaltyPerDegree ?? 0, success: rd.success, degrees: rd.ruleDos }),
                unavoidable: !!(rd.weapon?.isMelee && rd.talentPlan?.effects.unavoidable),
                stance: kind.melee && rd.weapon && meleeRulesMode() === 'opposed' && inStance(rd.targetActor),
                reroll: !!rd.weapon?.unarmedProfile?.reroll,
                // the optional melee rules: only for a melee WEAPON attack (by its real class), the mode is read now and kept on the card
                meleeMode: kind.melee && rd.weapon ? meleeRulesMode() : 'dh2',
                attackerSpecials: rd.attackSpecials ?? [],
                attackRoll: { roll: rd.roll?.total, target: rd.modifiedTarget, failed: !rd.success },
                blockedReason: kind.melee && rd.weapon && meleeRulesMode() === 'opposed' && reactionForfeited(rd.targetActor) ? `${rd.targetActor.name} has given up the Reaction this round (All Out Attack): no Evasion.` : '',
            },
        ],
        vfx: effectOfRoll(rd),
        extraFlags: rd.targetingPlan ? { psychicOrigin: originSnapshot({ plan: rd.targetingPlan, pr: rd.pr, roll: rd.roll?.total, success: rd.success }) } : {},
    });
    return true;
}

/** The cone of a Spray as a template on the map (removed by the GM client when everybody answered, like the blast circle) */
async function drawSprayCone({ origin, aim, length }) {
    try {
        const scene = canvas.scene;
        const [created] = await scene.createEmbeddedDocuments('MeasuredTemplate', [
            { t: 'cone', x: origin.x, y: origin.y, direction: coneDirection(origin, aim), angle: SPRAY_ANGLE, distance: length, fillColor: '#a02020', borderColor: '#d8b66a', author: game.user.id, flags: { [SYSTEM_ID]: { spray: true } } },
        ]);
        return created ? { sceneId: scene.id, id: created.id, kind: 'template', x: origin.x, y: origin.y } : null;
    } catch (error) {
        console.warn('Dark Heresy 2e | spray cone could not be drawn', error);
        return null;
    }
}

/**
 * Spray: the cone is drawn from the attacker towards the target (range of the weapon), everybody inside is proposed, the attacker confirms
 * (uncheck who is shielded), then ONE attack card with a row per target; each row has the free Avoid Spray test and the Dodge.
 * Returns false when the map cannot be used (no attacker token, no aim): the caller falls back to the old message.
 */
async function requestSpray({ rd, hits }) {
    const attackerToken = rd.sourceActor?.getActiveTokens?.()[0];
    const aimToken = rd.targetActor?.token?.object ?? rd.targetActor?.getActiveTokens?.()[0];
    const aim = aimToken?.center ?? rd.targetPoint ?? null;
    const range = Number(rd.maxRange) || 0;
    if (!attackerToken || !aim || !range || !canvas?.grid) return false;
    const origin = attackerToken.center;
    const gridSize = canvas.scene.grid.size;
    const unit = Number(canvas.scene.grid.distance) || 1;
    const length = range;
    const lengthPx = (range * gridSize) / unit;
    const cone = await drawSprayCone({ origin, aim, length });
    const inside = canvas.tokens.placeables.filter((t) => t.actor && !t.document.hidden && t !== attackerToken && inCone({ origin, aim, point: t.center, length: lengthPx }));
    // the aimed target is always in
    if (aimToken && !inside.includes(aimToken)) inside.unshift(aimToken);
    const esc = (t) => foundry.utils.escapeHTML(String(t));
    const rows = inside
        .map((t) => `<div class="form-group"><label><input type="checkbox" name="t" value="${esc(t.document.uuid)}" checked /> ${esc(t.name)}</label><span>${Math.round(((Math.hypot(t.center.x - origin.x, t.center.y - origin.y) / gridSize) * unit) * 10) / 10} m</span></div>`)
        .join('');
    const picked = await foundry.applications.api.DialogV2.prompt({
        window: { title: `Spray: ${range} m cone` },
        content: `<p>${inside.length} in the cone (angle ${SPRAY_ANGLE}°, length ${range} m). Uncheck anyone who is shielded. Each target may avoid it with a free Agility test.</p>${rows}`,
        ok: { label: 'Confirm targets', callback: (event, button) => [...button.form.querySelectorAll('input[name=t]:checked')].map((i) => i.value) },
        rejectClose: false,
        modal: false,
    });
    if (!picked?.length) {
        await removeBlastTemplate(cone);
        return true;
    }
    const targets = [];
    for (const uuid of picked) {
        const token = inside.find((t) => t.document.uuid === uuid);
        if (token?.actor) targets.push({ target: token.actor, tokenUuid: uuid, hits: [hits[0]], melee: false, spray: true });
    }
    await createAttackCard({ attacker: rd.sourceActor, weaponName: rd.name, label: 'Spray', template: cone, targets, death: deathInfoOf(rd, rd.weapon), vfx: effectOfRoll(rd) });
    return true;
}

/** Counter Attack after a successful Parry: the weapon is the one that parried (or the wielded parry weapon), the enemy is the attacker */
async function offerCounterAttack({ target, attack, weaponId }) {
    const { counterOffer } = await import('../rules/follow-up.mjs');
    const { addFollowUp, counterUsedKeys } = await import('../combat/follow-up.mjs');
    const { currentKey } = await import('../combat/two-weapon.mjs');
    const { talentsOf } = await import('../rules/talent-query.mjs');
    const offer = counterOffer({ talents: talentsOf(target.items), choice: 'parry', success: true, usedKeys: counterUsedKeys(target), key: currentKey() });
    if (!offer.ok || !attack.attackerUuid) return;
    const weapon = weaponId ?? parryOptions(fighterOf(target)).options[0]?.weaponId;
    if (!weapon) return;
    const attacker = await actorFromUuid(attack.attackerUuid);
    const entry = await addFollowUp(target, { kind: 'counter', weaponId: weapon, targetUuid: attack.attackerTokenUuid ?? attack.attackerUuid, targetName: attacker?.name ?? '' });
    if (entry) ui.notifications.info(`${target.name}: Counter Attack ready in the Combat tab.`);
}

/** Sturdy of the target against Grapple, Knock Down and Takedown (rules/defence-offers.mjs) */
const sturdyOf = (rd) => sturdyDefence({ traits: traitSet(rd.targetActor?.items), action: rd.action, takedown: !!rd.talentPlan?.applied?.some((a) => a.id === 'takedown') });

/** When a card that answers a request arrives, the request card is drawn again (its button disappears on every client) */
export function refreshAnsweredRequest(message) {
    const requestId = [SPREAD_RESOLVES, BLAST_RESOLVES].map((key) => message.getFlag?.(SYSTEM_ID, key)).find(Boolean);
    if (!requestId) return;
    const request = game.messages.get(requestId);
    if (request) ui.chat?.updateMessage?.(request);
}

/* -------------------------------------------------------------------------- */
/*  Blast                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Draws the impact area of a blast as a circle (visible to everybody). Foundry 14 merged the measured template into the Region document
 * (`MeasuredTemplate` still works there but is deprecated), so a Region is used where the scene has them, a MeasuredTemplate before.
 * Returns { sceneId, id, kind, x, y, radiusPx } (the centre and the radius are kept, the document is not needed to read them) or null.
 */
async function drawBlastTemplate(token, radius) {
    try {
        const scene = canvas.scene;
        const x = token.center.x;
        const y = token.center.y;
        const radiusPx = (radius * scene.grid.size) / (scene.grid.distance || 1);
        const flags = { [SYSTEM_ID]: { blast: true } };
        if (scene.regions) {
            const [created] = await scene.createEmbeddedDocuments('Region', [
                { name: 'Blast area', color: '#a02020', shapes: [{ type: 'circle', x, y, radius: radiusPx, hole: false }], visibility: CONST.REGION_VISIBILITY?.ALWAYS ?? 2, flags },
            ]);
            return created ? { sceneId: scene.id, id: created.id, kind: 'region', x, y, radiusPx } : null;
        }
        const [created] = await scene.createEmbeddedDocuments('MeasuredTemplate', [{ t: 'circle', x, y, distance: radius, fillColor: '#a02020', borderColor: '#d8b66a', author: game.user.id, flags }]);
        return created ? { sceneId: scene.id, id: created.id, kind: 'template', x, y, radiusPx } : null;
    } catch (error) {
        console.warn('Dark Heresy 2e | blast area could not be drawn', error);
        return null;
    }
}

/** Removes the circle (the GM client does it when every target has answered) */
async function removeBlastTemplate(template) {
    if (!template) return;
    try {
        await game.scenes.get(template.sceneId)?.deleteEmbeddedDocuments(template.kind === 'region' ? 'Region' : 'MeasuredTemplate', [template.id]);
    } catch {
        // already gone
    }
}

/** The blast radius of a power in metres, or null if the power has no data for it */
async function blastRadius(attackItem, pr, override = null) {
    const formula = override ?? attackItem.system?.special?.blast;
    if (formula === undefined || formula === null || formula === '') return null;
    try {
        const roll = await new Roll(toFormula(formula), { pr: Number(pr) || 0 }).evaluate();
        showDice(roll);
        return Number.isFinite(roll.total) ? roll.total : null;
    } catch {
        return null;
    }
}

/** The tokens inside the area (centre to centre, scene distance units = metres) */
async function areaTokens({ centreToken, centrePoint, radius }) {
    const { DHTargetedActionManager } = await import('./targeted-action-manager.mjs');
    return inBlastRadius(
        canvas.tokens.placeables
            .filter((t) => t.actor && !t.document.hidden)
            .map((t) => ({ token: t, id: t.document.uuid, actorUuid: t.actor.uuid, name: t.name, distance: t === centreToken ? 0 : centreToken ? DHTargetedActionManager.tokenDistance(centreToken, t) : Math.floor(canvas.grid.measurePath([centrePoint, t.center]).distance) })),
        radius,
    );
}

const blastAutoArea = () => {
    try {
        return !!game.settings.get(SYSTEM_ID, 'blast-auto-area');
    } catch {
        return true;
    }
};

/** Blast (power or weapon): the card with the button that checks who is inside the area */
async function requestBlast({ rd, hits, radius, label }) {
    const point = rd.targetPoint && !rd.targetActor ? rd.targetPoint : null;
    const centreToken = point ? null : rd.targetActor.token?.object ?? rd.targetActor.getActiveTokens?.()[0];
    const template = radius && (centreToken || point) ? await drawBlastTemplate(centreToken ?? { center: point }, radius) : null;
    // animation: centre and radius are the ones of the rules (the area is checked afterwards in the chat)
    // (a blast on a point of the map has no token: the point is the centre)
    if (radius && (centreToken || point) && rd.power) playBlast(rd, centreToken ?? { center: point }, radius).catch(() => {});
    const flags = {
        template,
        attackerUuid: rd.sourceActor.uuid,
        centreUuid: rd.targetActor?.uuid ?? null,
        // a blast on a point of the map: the centre is stored with the card (reload, other clients)
        centrePoint: point ? { x: point.x, y: point.y } : null,
        powerName: rd.name,
        psychic: !rd.weapon,
        label,
        radius,
        hit: serializeHit(hits[0]),
        death: deathInfoOf(rd),
        origin: rd.targetingPlan ? originSnapshot({ plan: rd.targetingPlan, pr: rd.pr, roll: rd.roll?.total, success: rd.success, radius }) : null,
    };
    const content = await foundry.applications.handlebars.renderTemplate('systems/dark-heresy-2nd/templates/chat/blast-request-chat.hbs', {
        label,
        powerName: rd.name,
        attackerName: rd.sourceActor.name,
        targetName: rd.targetActor?.name ?? 'the marked point',
        radius,
    });
    const request = await ChatMessage.create({ author: game.user.id, content, style: CONST.CHAT_MESSAGE_STYLES.OTHER, flags: { [SYSTEM_ID]: { [BLAST]: flags } } });
    // The area is checked at once: everyone inside the radius (not the attacker) is a target, the attack card shows them. Without a radius or
    // a centre, with nobody inside, or with the setting off, the "Check Area" button of the card does it by hand.
    if (blastAutoArea() && radius && (centreToken || point)) {
        try {
            const inside = (await areaTokens({ centreToken, centrePoint: point, radius })).filter((i) => i.actorUuid !== rd.sourceActor.uuid);
            if (inside.length) {
                submitRequest({
                    kind: 'blast',
                    messageId: request.id,
                    payload: { radius, template, hit: inside.map((i) => i.id), blocked: [], distances: Object.fromEntries(inside.map((i) => [i.id, Math.round(i.distance * 10) / 10])) },
                });
            } else ui.notifications.info('Nobody stands in the blast. The card can look again.');
        } catch (error) {
            console.warn('Dark Heresy 2e | automatic area check failed', error);
        }
    }
    return true;
}

function bindBlastMessage(message, html) {
    const flags = message.getFlag(SYSTEM_ID, BLAST);
    const box = html.querySelector('.dh-blast__buttons');
    if (!box) return;
    if (flags?.claimed || resolutionOf(message.id)) {
        box.remove();
        html.querySelector('.dh-blast__text')?.replaceChildren('Area checked, see the attack card below.');
        return;
    }
    if (!game.user.isGM && !actorOf(flags.attackerUuid)?.isOwner) {
        box.remove();
        html.querySelector('.dh-blast__text')?.replaceChildren('Waiting for the attacker to check the area.');
        return;
    }
    box.querySelector('.dh-blast__choose')?.addEventListener('click', async (ev) => {
        ev.preventDefault();
        await checkBlastArea(message);
    });
}

/**
 * Lists every token inside the blast radius around the first target (centre to centre, scene distance units = metres), shows the
 * area as a circle and lets the attacker check or change who is hit; then one attack card with all targets is created.
 */
export async function checkBlastArea(message) {
    const flags = message.getFlag(SYSTEM_ID, BLAST);
    if (!flags || flags.claimed || resolutionOf(message.id)) return;
    const centre = flags.centreUuid ? await actorFromUuid(flags.centreUuid) : null;
    const centreToken = centre?.token?.object ?? centre?.getActiveTokens?.()[0];
    const centrePoint = flags.centrePoint ?? null;
    if (!centreToken && !centrePoint) return ui.notifications.warn('The blast needs a token or a point on the map.');
    const centreXY = centreToken?.center ?? centrePoint;
    const centreName = centre?.name ?? 'the marked point';

    let radius = flags.radius;
    if (!Number.isFinite(radius) || radius <= 0) {
        radius = await foundry.applications.api.DialogV2.prompt({
            window: { title: 'Blast radius' },
            content: '<p>No blast radius in the data. Radius in metres:</p><div class="form-group"><label>Radius (m)</label><input type="number" name="radius" value="2" min="0" step="0.5" /></div>',
            ok: { label: 'Check area', callback: (event, button) => Number(button.form.elements.radius.value) },
            rejectClose: false,
            modal: false,
        });
        if (!Number.isFinite(radius) || radius <= 0) return;
    }

    const attacker = await actorFromUuid(flags.attackerUuid);
    const inside = await areaTokens({ centreToken, centrePoint, radius });

    // the impact area is drawn as a circle (already when the blast hit, otherwise now); the GM client removes it when everybody answered
    const template = flags.template ?? (await drawBlastTemplate(centreToken ?? { center: centrePoint }, radius));
    // the affected tokens carry the target marker, so they are visible on the canvas
    game.user.targets.forEach((t) => t.setTarget(false, { releaseOthers: false, groupSelection: true }));
    inside.forEach((i) => i.token.setTarget(true, { releaseOthers: false, groupSelection: true }));

    const esc = (t) => foundry.utils.escapeHTML(String(t));
    const rows = inside
        .map((i) => {
            const own = attacker && i.actorUuid === attacker.uuid;
            return `<div class="form-group"><label><input type="checkbox" name="t" value="${esc(i.id)}" ${own ? '' : 'checked'} /> ${esc(i.name)}${own ? ' <em>(the attacker)</em>' : ''}</label><span>${Math.round(i.distance * 10) / 10} m</span><label title="An obstacle in the way makes dodging impossible"><input type="checkbox" name="b" value="${esc(i.id)}" /> blocked</label></div>`;
        })
        .join('');
    const picked = await foundry.applications.api.DialogV2.prompt({
        window: { title: `Blast: ${radius} m around ${centreName}` },
        content: `<p>${inside.length} caught in the ${radius} m blast. Uncheck anyone who is shielded. Tick <em>blocked</em> if something stops them from getting out (no dodge).</p>${rows}`,
        ok: {
            label: 'Confirm targets',
            callback: (event, button) => ({
                hit: [...button.form.querySelectorAll('input[name=t]:checked')].map((i) => i.value),
                blocked: [...button.form.querySelectorAll('input[name=b]:checked')].map((i) => i.value),
            }),
        },
        rejectClose: false,
        modal: false,
    });
    game.user.targets.forEach((t) => t.setTarget(false, { releaseOthers: false, groupSelection: true }));
    if (!picked || !picked.hit.length) {
        // nobody is hit: the circle goes away; cancelling keeps it (the area can be checked again)
        if (picked) await removeBlastTemplate(template);
        return;
    }
    if (resolutionOf(message.id) || message.getFlag(SYSTEM_ID, BLAST)?.claimed) return ui.notifications.warn('The area has been judged already.');

    const chosen = inside.filter((i) => picked.hit.includes(i.id));
    // the card is created by the active GM client (one claim per request, whoever clicks and however often)
    submitRequest({
        kind: 'blast',
        messageId: message.id,
        payload: {
            radius,
            template,
            hit: chosen.map((i) => i.id),
            blocked: picked.blocked,
            distances: Object.fromEntries(chosen.map((i) => [i.id, Math.round(i.distance * 10) / 10])),
        },
    });
}

/* -------------------------------------------------------------------------- */
/*  Psychic Barrage / Storm                                                   */
/* -------------------------------------------------------------------------- */

/** Barrage / Storm with several hits: the attacker chooses the targets of the further hits afterwards */
async function requestSpread({ rd, hits, attackItem }) {
    const flags = {
        attackerUuid: rd.sourceActor.uuid,
        targetUuid: rd.targetActor.uuid,
        death: deathInfoOf(rd, attackItem),
        powerName: rd.name,
        attackType: attackItem.system.attackType,
        maxRange: Number(rd.maxRange) || 0,
        hits: hits.map(serializeHit),
        origin: rd.targetingPlan ? originSnapshot({ plan: rd.targetingPlan, pr: rd.pr, roll: rd.roll?.total, success: rd.success }) : null,
    };
    const extra = hits.length - 1;
    const content = await foundry.applications.handlebars.renderTemplate('systems/dark-heresy-2nd/templates/chat/spread-request-chat.hbs', {
        attackType: attackItem.system.attackType,
        powerName: rd.name,
        attackerName: rd.sourceActor.name,
        targetName: rd.targetActor.name,
        hitCount: hits.length,
        extraHits: extra,
        manyExtra: extra > 1,
        range: SPREAD_RANGE_M,
    });
    await ChatMessage.create({ author: game.user.id, content, style: CONST.CHAT_MESSAGE_STYLES.OTHER, flags: { [SYSTEM_ID]: { [SPREAD]: flags } } });
    return true;
}

function bindSpreadMessage(message, html) {
    const flags = message.getFlag(SYSTEM_ID, SPREAD);
    const box = html.querySelector('.dh-spread__buttons');
    if (!box) return;
    if (flags?.claimed || resolutionOf(message.id)) {
        box.remove();
        html.querySelector('.dh-spread__text')?.replaceChildren('Targets chosen, see the attack card below.');
        return;
    }
    if (!game.user.isGM && !actorOf(flags.attackerUuid)?.isOwner) {
        box.remove();
        html.querySelector('.dh-spread__text')?.replaceChildren('Waiting for the attacker to choose the targets.');
        return;
    }
    box.querySelector('.dh-spread__choose')?.addEventListener('click', async (ev) => {
        ev.preventDefault();
        await chooseSpreadTargets(message);
    });
}

/**
 * Choose the targets of the further hits of a Barrage / Storm: the first hit strikes the first target, the others the first target
 * or any token within two metres of it, all within the range of the power. Clicked on the map, one click per hit.
 */
export async function chooseSpreadTargets(message) {
    const flags = message.getFlag(SYSTEM_ID, SPREAD);
    if (!flags || flags.claimed || resolutionOf(message.id)) return;
    const initial = await actorFromUuid(flags.targetUuid);
    const attacker = await actorFromUuid(flags.attackerUuid);
    if (!initial) return ui.notifications.warn('The first target is gone.');
    const initialToken = initial.token?.object ?? initial.getActiveTokens?.()[0];

    const { DHTargetedActionManager } = await import('./targeted-action-manager.mjs');
    const { pickTokensOnCanvas } = await import('../ui/canvas-pick.mjs');
    if (!initialToken) return ui.notifications.warn(`${initial.name} needs a token on the scene.`);
    const attackerToken = attacker?.token?.object ?? attacker?.getActiveTokens?.()[0];
    const decisions = new Map();
    const tokens = await pickTokensOnCanvas({
        count: flags.hits.length - 1,
        title: `${flags.attackType}: hit 1 strikes ${initial.name}`,
        label: (i) => `Hit ${i + 2}`,
        accept: (token) => {
            // every further target: within two metres of the first target, within the range of the power, line of sight as far as it can be checked
            const sameAsAttacker = attackerToken && token === attackerToken;
            const check = furtherTargetCheck({
                name: token.name,
                distanceFromAttacker: !attackerToken || sameAsAttacker ? 0 : DHTargetedActionManager.tokenDistance(attackerToken, token),
                distanceFromFirst: token.actor.uuid === initial.uuid ? 0 : DHTargetedActionManager.tokenDistance(initialToken, token),
                maxRange: flags.maxRange > 0 && attackerToken ? flags.maxRange : 0,
                spreadRange: SPREAD_RANGE_M,
                los: !attackerToken || sameAsAttacker ? 'clear' : lineOfSight(attackerToken.center, token.center),
            });
            if (check.hard.length) return `${check.hard[0]} (${flags.powerName})`;
            decisions.set(token.document?.id ?? token.id, { uuid: token.actor.uuid, name: token.name, los: check.los, needsGm: check.needsGm });
            return true;
        },
    });
    if (!tokens) return;
    // a line of sight that is blocked or could not be checked is never approved silently: the GM decides explicitly
    const open = tokens.map((t) => decisions.get(t.document?.id ?? t.id)).filter((d) => d?.needsGm);
    let confirmedBy = null;
    if (open.length) {
        const names = [...new Set(open.map((d) => `${d.name} (${d.los === 'blocked' ? 'no line of sight' : 'line of sight not checked'})`))];
        if (!game.user.isGM) return ui.notifications.warn(`Only the GM can confirm for ${names.join(', ')}. Ask the GM to choose the targets.`);
        const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: 'Line of sight' }, content: `<p>${names.map((n) => foundry.utils.escapeHTML(n)).join('<br>')}</p><p>Confirm these targets anyway? The card shows that the GM decided.</p>`, rejectClose: false, modal: false });
        if (!ok) return;
        confirmedBy = game.user.id;
    }
    if (resolutionOf(message.id) || message.getFlag(SYSTEM_ID, SPREAD)?.claimed) return ui.notifications.warn('The targets are chosen already.');
    // the card is created by the active GM client (one claim per request)
    submitRequest({
        kind: 'spread',
        messageId: message.id,
        payload: {
            targetUuids: tokens.map((t) => t.actor.uuid),
            checks: tokens.map((t) => {
                const d = decisions.get(t.document?.id ?? t.id);
                return { uuid: d.uuid, los: d.los, gmDecided: d.needsGm, decidedBy: d.needsGm ? confirmedBy : null };
            }),
        },
    });
}

