/**
 * The state of a weapon after a jam or an overheat: a flag on the weapon (not on the character), see rules/weapon-trouble.mjs for the rules.
 * Clearing a jam is a Ballistic Skill test as a full action; with the action account on, the TRIED attempt costs the full action (success or
 * not). Opening or cancelling the question costs nothing.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { afterAttempt, canAttemptClear, fireBlock, newState, overheatEnded } from '../rules/weapon-trouble.mjs';
import { guardAction } from './action-account.mjs';
const confirmDialog = async (options) => (await import('../prompts/dialog-helpers.mjs')).confirmDialog(options);

const FLAG = 'weaponState';
const busy = new Set();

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

/** The weapon jams or overheats (once per event; `source` is the id of the attack, so a re-roll can take it back) */
export async function markWeapon(weapon, kind, source = null) {
    if (!weapon?.setFlag || !['jam', 'overheat'].includes(kind)) return;
    await weapon.setFlag(SYSTEM_ID, FLAG, newState(kind, { ...nowOf(), source }));
}

/** A re-roll or refund takes back the state that this very attack caused */
export async function releaseFor(weapon, source) {
    const state = stateOf(weapon);
    if (state && source && state.source === source) await weapon.unsetFlag(SYSTEM_ID, FLAG);
}

/** For the weapon row: what to show and which buttons */
export function troubleView(weapon) {
    const state = stateOf(weapon);
    if (!state) return null;
    const block = blockOf(weapon);
    if (!block && !stateOf(weapon)) return null;
    return { kind: state.kind, text: state.kind === 'jam' ? 'Jammed' : 'Overheated', note: block ?? '', canClear: state.kind === 'jam', canCool: state.kind === 'overheat' };
}

const card = (title, lines) => `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${foundry.utils.escapeHTML(title)}</div>${lines.map((l) => `<p class="dh-note">${l}</p>`).join('')}</div>`;

/** "Clear the jam": question, action account, Ballistic Skill test, result */
export async function clearJam(actor, weapon) {
    const key = `${actor.uuid}:${weapon.id}`;
    if (busy.has(key)) return;
    busy.add(key);
    try {
        const first = canAttemptClear(stateOf(weapon), nowOf());
        if (!first.ok) return ui.notifications.warn(first.reason);
        const target = Number(actor.characteristics?.ballisticSkill?.total);
        if (!Number.isFinite(target)) return ui.notifications.warn(`${actor.name} has no Ballistic Skill to work with.`);
        const ok = await confirmDialog({
            title: `Clear the jam: ${weapon.name}`,
            content: `<p>Clearing a jam is a <strong>full action</strong> and a Ballistic Skill test (${target}). On success the jam is gone and the ammunition in the weapon is lost: reload afterwards. On a failure the jam stays; the next round gives another try.</p>`,
        });
        if (!ok) return;
        // the question took time: look again, nobody else has cleared or tried meanwhile
        const state = stateOf(weapon);
        const again = canAttemptClear(state, nowOf());
        if (!again.ok) return ui.notifications.warn(again.reason);
        // the tried attempt costs the full action (once, here), whatever the test brings
        if (!(await guardAction(actor, { name: `Clear a jam (${weapon.name})`, cost: 2 }))) return;
        const check = await actor.rollCheck(target);
        const now = nowOf();
        if (check.success) {
            await weapon.unsetFlag(SYSTEM_ID, FLAG);
            if (weapon.usesAmmo) await weapon.update({ 'system.clip.value': 0 });
            await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor }),
                content: card(`${weapon.name}: jam cleared`, [`<b>${foundry.utils.escapeHTML(actor.name)}</b> rolls ${check.roll.total} against Ballistic Skill ${target}: success.`, 'The jam is gone, the ammunition in the weapon is lost. Reload before firing.']),
            });
        } else {
            const next = afterAttempt(state, { success: false, ...now });
            await weapon.setFlag(SYSTEM_ID, FLAG, next);
            await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor }),
                content: card(`${weapon.name}: still jammed`, [`<b>${foundry.utils.escapeHTML(actor.name)}</b> rolls ${check.roll.total} against Ballistic Skill ${target}: failure.`, 'The jam stays. Another try is possible next round.']),
            });
        }
    } finally {
        busy.delete(key);
    }
}

/** The weapon has cooled (by hand: for an overheat without a combat, or when the GM says so) */
export async function coolWeapon(weapon) {
    const state = stateOf(weapon);
    if (state?.kind !== 'overheat') return;
    const ok = await confirmDialog({ title: `Cooled: ${weapon.name}`, content: '<p>Mark the weapon as cooled? It can fire again.</p>' });
    if (!ok) return;
    if (stateOf(weapon)?.kind === 'overheat') await weapon.unsetFlag(SYSTEM_ID, FLAG);
}
