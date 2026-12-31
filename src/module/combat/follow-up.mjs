/**
 * Free follow-up attacks on the actor (Foundry side of rules/follow-up.mjs): Counter Attack and Devastating Assault.
 * Stored as a flag list on the actor (synchronised to every client), shown in the Combat tab, rolled separately with the stored weapon and target,
 * no action of the account. They expire with the turn. A second click or a second client finds nothing (the claim removes the entry before the roll).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { claimFromList, makeFollowUp, readFollowUps } from '../rules/follow-up.mjs';
import { currentKey } from './two-weapon.mjs';

const FLAG = 'followUps';
const USED = 'counterUsed';
const busy = new Set();

export const followUpsOf = (actor) => readFollowUps(actor?.getFlag(SYSTEM_ID, FLAG), currentKey());
export const counterUsedKeys = (actor) => (Array.isArray(actor?.getFlag(SYSTEM_ID, USED)) ? actor.getFlag(SYSTEM_ID, USED) : []);

/** Adds a follow-up (one of a kind per target and turn); returns it or null */
export async function addFollowUp(actor, spec) {
    const entry = makeFollowUp({ ...spec, key: currentKey() });
    if (!entry) return null;
    const list = followUpsOf(actor).filter((f) => !(f.kind === entry.kind && f.targetUuid === entry.targetUuid));
    await actor.setFlag(SYSTEM_ID, FLAG, [...list, entry]);
    if (entry.kind === 'counter') await actor.setFlag(SYSTEM_ID, USED, [...counterUsedKeys(actor), entry.key].slice(-20));
    return entry;
}

export async function discardFollowUp(actor, id) {
    await actor.setFlag(SYSTEM_ID, FLAG, followUpsOf(actor).filter((f) => f.id !== id));
}

/** The weapon is still there and wielded (checked again right before the attack) */
export function checkFollowUp(actor, f) {
    const weapon = actor.items.get(f.weaponId);
    const reasons = [];
    if (!weapon || weapon.type !== 'weapon' || !weapon.system?.equipped) reasons.push('the weapon is not available or not equipped any more');
    else if (!weapon.isMelee) reasons.push('a melee weapon is needed');
    return { ok: reasons.length === 0, reasons, weapon };
}

/** The claim: removed BEFORE the roll (a second click finds nothing) */
export async function claimFollowUp(actor, id) {
    const key = `${actor.id}:${id}`;
    if (busy.has(key)) return false;
    busy.add(key);
    try {
        const { claimed, rest } = claimFromList(actor.getFlag(SYSTEM_ID, FLAG), id, currentKey());
        if (!claimed) return false;
        await actor.setFlag(SYSTEM_ID, FLAG, rest);
        return true;
    } finally {
        busy.delete(key);
    }
}

/** The button of the Combat tab: the follow-up with its stored target (the token is looked up again; a target that is gone cancels it) */
export async function startFollowUp(actor, id) {
    const f = followUpsOf(actor).find((x) => x.id === id);
    if (!f) return ui.notifications.info('That blow is gone: it only lasts until the end of the turn.');
    const check = checkFollowUp(actor, f);
    if (!check.ok) return ui.notifications.warn(`No ${f.label}: ${check.reasons.join('; ')}.`);
    const doc = await fromUuid(f.targetUuid).catch(() => null);
    const target = doc?.documentName === 'Token' ? doc.actor : doc;
    if (!target) return ui.notifications.warn(`No ${f.label}: the enemy is gone from the field.`);
    const { DHTargetedActionManager } = await import('../actions/targeted-action-manager.mjs');
    await DHTargetedActionManager.performWeaponAttack(actor, target, check.weapon, { secondAttack: f });
}

/** What the Combat tab shows */
export function followUpViews(actor) {
    return followUpsOf(actor).map((f) => {
        const check = checkFollowUp(actor, f);
        return { id: f.id, label: f.label, weapon: actor.items.get(f.weaponId)?.name ?? '?', action: f.action, penalty: f.penalty, target: f.targetName, ok: check.ok, reasons: check.reasons };
    });
}
