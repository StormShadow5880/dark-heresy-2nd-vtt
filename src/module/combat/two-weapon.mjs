/**
 * The second attack of a Two-Weapon Attack (rules/combat-talents.mjs, rules/pending-attack.mjs).
 * After the first attack it is stored as a pending attack (actor flag, synchronised to every client and kept over a reload), shown in the
 * Combat tab and rolled separately: own target, own roll, own defence and damage, no further action of the account. It expires with the turn.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { secondTargetCheck } from '../rules/action-offers.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { TWO_WEAPON_ACTIONS, actionAvailability, twoWeaponStatus } from '../rules/combat-talents.mjs';
import { describeWeapon, handsOfActor, otherHand } from '../rules/hands.mjs';
import { makePending, readPending, samePending, turnKeyOf } from '../rules/pending-attack.mjs';
import { talentGatingEnabled } from './talent-gating.mjs';

const FLAG = 'pendingAttack';
const busy = new Set();

export const currentKey = () => turnKeyOf(game.combat);

/** The valid pending attack of the actor (null once its turn is over) */
export const pendingOf = (actor) => readPending(actor?.getFlag(SYSTEM_ID, FLAG), currentKey());

/** After the first attack: the second one is prepared (stored once; a new Two-Weapon Attack replaces an older leftover) */
export async function storePending(actor, { firstWeaponId, weaponId, action, plan, doubleTap = null, firstTargetUuid = null }) {
    const pending = { ...makePending({ firstWeaponId, weaponId, action, penalty: plan.penalty, penaltyFrom: plan.penaltyFrom, key: currentKey() }), doubleTap, firstTargetUuid };
    await actor.setFlag(SYSTEM_ID, FLAG, pending);
    return pending;
}

export async function discardPending(actor) {
    if (actor.getFlag(SYSTEM_ID, FLAG)) await actor.unsetFlag(SYSTEM_ID, FLAG);
}

/** Is the stored second attack still allowed? Weapon, hands, talents and action are checked again right before the attack. */
export function checkPending(actor, pending) {
    const reasons = [];
    const first = actor.items.get(pending.firstWeaponId);
    const second = actor.items.get(pending.weaponId);
    if (!second || second.type !== 'weapon' || !second.system?.equipped) reasons.push('the second weapon is not available or not equipped any more');
    if (!first || first.type !== 'weapon' || !first.system?.equipped) reasons.push('the first weapon is not available or not equipped any more');
    if (reasons.length) return { ok: false, reasons, weapon: second };
    const hands = handsOfActor(actor, SYSTEM_ID);
    if ((hands.stored.primary || hands.stored.off) && otherHand(hands, first.id) !== second.id) reasons.push('the weapons are not in the two hands any more');
    const talents = talentsOf(actor.items);
    const status = twoWeaponStatus(describeWeapon(first), describeWeapon(second), talents);
    reasons.push(...status.reasons);
    if (!TWO_WEAPON_ACTIONS.includes(pending.action) || !actionAvailability(pending.action, { talents, specials: describeWeapon(second).specials, gating: talentGatingEnabled() }).ok) reasons.push(`${pending.action} is not possible with ${second.name}`);
    return { ok: reasons.length === 0, reasons, weapon: second };
}

/**
 * The claim of the pending attack when it is rolled. It is removed BEFORE the roll, so a second click (or a second client) finds nothing.
 * Foundry has no atomic compare-and-swap for flags: two clients that claim within the same moment are narrowed by the in-flight set and the re-read of the flag.
 */
export async function claimPending(actor, id) {
    const key = `${actor.id}:${id}`;
    if (busy.has(key)) return false;
    busy.add(key);
    try {
        if (!samePending(actor.getFlag(SYSTEM_ID, FLAG), id, currentKey())) return false;
        await actor.unsetFlag(SYSTEM_ID, FLAG);
        return true;
    } finally {
        busy.delete(key);
    }
}

/** The button of the Combat tab: the second attack with a target chosen now */
export async function startSecondAttack(actor) {
    const pending = pendingOf(actor);
    if (!pending) return ui.notifications.info('The second blow is gone: it only lasts until the end of the turn.');
    const check = checkPending(actor, pending);
    if (!check.ok) return ui.notifications.warn(`No second blow: ${check.reasons.join('; ')}.`);
    const { DHTargetedActionManager } = await import('../actions/targeted-action-manager.mjs');
    await DHTargetedActionManager.performWeaponAttack(actor, null, check.weapon, { secondAttack: pending });
}

/** What the Combat tab shows */
export function pendingView(actor) {
    const pending = pendingOf(actor);
    if (!pending) return null;
    const check = checkPending(actor, pending);
    return { id: pending.id, weapon: actor.items.get(pending.weaponId)?.name ?? '?', action: pending.action, penalty: pending.penalty, penaltyFrom: pending.penaltyFrom, ok: check.ok, reasons: check.reasons };
}

/** The second target of a Two-Weapon Attack: within 10 m of the first, unless Independent Targeting (rules/action-offers.mjs). An unknown position never blocks. */
export function secondTargetProblem(actor, stored, targetUuid) {
    if (!stored?.firstTargetUuid || !targetUuid) return null;
    let distance = NaN;
    try {
        const a = fromUuidSync(stored.firstTargetUuid)?.object?.center;
        const b = fromUuidSync(targetUuid)?.object?.center;
        if (a && b && canvas?.grid) distance = canvas.grid.measurePath([a, b]).distance;
    } catch (error) { distance = NaN; }
    const r = secondTargetCheck({ sameTarget: stored.firstTargetUuid === targetUuid, distance, talents: talentsOf(actor.items) });
    return r.ok ? null : r.note;
}
