/**
 * The state of a weapon after a jam or an overheat: a flag on the weapon (not on the character), see rules/weapon-trouble.mjs for the rules.
 * Clearing a jam is a Ballistic Skill test as a full action; with the action account on, the TRIED attempt costs the full action (success or
 * not). Opening or cancelling the question costs nothing.
 */
import { jamClearCost } from '../rules/action-offers.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { fireBlock, markState, overheatEnded, releaseState } from '../rules/weapon-trouble.mjs';
import { clearJamFlow } from './weapon-clear-flow.mjs';
import { tr } from '../i18n.mjs';
import { guardAction } from './action-account.mjs';
const confirmDialog = async (options) => (await import('../prompts/dialog-helpers.mjs')).confirmDialog(options);

const FLAG = 'weaponState';

export const stateOf = (weapon) => weapon?.getFlag?.(SYSTEM_ID, FLAG) ?? null;
export const nowOf = () => ({ round: game.combat?.started ? game.combat.round : null, combatId: game.combat?.started ? game.combat.id : null });

/** Why the weapon cannot fire now (null: it can). An overheat that is over by itself is removed here, too. */
export function blockOf(weapon) {
    const state = stateOf(weapon);
    if (!state) return null;
    const now = nowOf();
    if (overheatEnded(state, now)) {
        weapon.unsetFlag(SYSTEM_ID, FLAG).catch(() => {});
        return null;
    }
    return fireBlock(state, now);
}

/** The weapon jams or overheats (once per event; `source` is the id of the attack). Returns whether this event set the state. */
export async function markWeapon(weapon, kind, source = null) {
    if (!weapon?.setFlag || weapon.isLuminen) return false; // a virtual weapon has no document to carry the state
    const { state, set } = markState(stateOf(weapon), kind, { ...nowOf(), source });
    if (set) await weapon.setFlag(SYSTEM_ID, FLAG, state);
    return set;
}

/** A re-roll or refund takes back the state that this very attack caused, and nothing that came later */
export async function releaseFor(weapon, source) {
    const { released } = releaseState(stateOf(weapon), source);
    if (released) await weapon.unsetFlag(SYSTEM_ID, FLAG);
}

/** For the weapon row: what to show and which buttons */
export function troubleView(weapon) {
    const state = stateOf(weapon);
    if (!state) return null;
    const block = blockOf(weapon);
    if (!block && !stateOf(weapon)) return null;
    return { kind: state.kind, text: tr(state.kind === 'jam' ? 'DH2.WeaponTrouble.State.Jam' : 'DH2.WeaponTrouble.State.Overheat'), note: block ?? '', canClear: state.kind === 'jam', canCool: state.kind === 'overheat' };
}

const card = (title, lines) => `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${foundry.utils.escapeHTML(title)}</div>${lines.map((l) => `<p class="dh-note">${foundry.utils.escapeHTML(l)}</p>`).join('')}</div>`;

/** "Clear the jam" with the real weapon, actor, dialog, action account and dice */
export function clearJam(actor, weapon) {
    return clearJamFlow({
        key: `${actor.uuid}:${weapon.id}`,
        weaponName: weapon.name,
        actorName: actor.name,
        usesAmmo: weapon.usesAmmo,
        target: Number(actor.characteristics?.ballisticSkill?.total),
        getState: () => stateOf(weapon),
        setState: (state) => weapon.setFlag(SYSTEM_ID, FLAG, state),
        clearState: () => weapon.unsetFlag(SYSTEM_ID, FLAG),
        loseAmmo: () => weapon.update({ 'system.clip.value': 0 }),
        now: nowOf,
        confirm: confirmDialog,
        charge: (name) => guardAction(actor, { name, cost: jamClearCost(talentsOf(actor.items)) }),
        roll: async (target) => {
            const check = await actor.rollCheck(target);
            return { success: check.success, total: check.roll.total };
        },
        tell: (title, lines) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: card(title, lines) }),
        warn: (text) => ui.notifications.warn(text),
    });
}

/** The weapon has cooled (by hand: for an overheat without a combat, or when the GM says so) */
export async function coolWeapon(weapon) {
    const state = stateOf(weapon);
    if (state?.kind !== 'overheat') return;
    const ok = await confirmDialog({ title: tr('DH2.WeaponTrouble.Cool.Title', { weapon: weapon.name }), content: tr('DH2.WeaponTrouble.Cool.Body') });
    if (!ok) return;
    if (stateOf(weapon)?.kind === 'overheat') await weapon.unsetFlag(SYSTEM_ID, FLAG);
}
