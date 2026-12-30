/**
 * Whirlwind of Death (Core Rulebook p. 133): one Half Action; against each bound enemy at most ONE Standard Attack with the same melee weapon, in all at most as many
 * attacks as the Weapon Skill Bonus. The action is booked once; the single attacks are then made in the normal attack dialog and are NOT charged again
 * (`claimWhirlwind`). Which enemies are "bound" is the player's choice from the targeted tokens (the GM checks; the system does not measure engagement).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { accountKey } from '../rules/action-account.mjs';
import { whirlwindPlan } from '../rules/tactical/melee-talents.mjs';
import { bookAction, previewAction } from './action-account.mjs';
import { L, chat, localisedDialog, notify } from '../tactical/texts.mjs';

const FLAG = 'whirlwind';
const NAME = 'Whirlwind of Death';
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const combatantOf = (actor) => game.combat?.combatants.find((c) => c.actorId === actor?.id && c.id === game.combat.combatant?.id) ?? null;
export const hasWhirlwind = (actor) => [...(actor?.items ?? [])].some((i) => i.type === 'talent' && /^whirlwind of death$/i.test(i.name));

export async function startWhirlwind(actor) {
    const combat = game.combat;
    const combatant = combatantOf(actor);
    if (!hasWhirlwind(actor)) return false;
    if (!combat?.started || !combatant) return notify.warn(`${NAME} is only available on your turn in a running combat.`), false;
    const check = previewAction(combatant, { name: NAME, cost: 1, subtypes: ['Attack'], tactical: false });
    if (!check.ok) return notify.warn(check.problems.map((p) => p.text).join(' ')), false;
    const wsb = Number(actor.getCharacteristicFuzzy?.('weaponSkill')?.bonus) || 0;
    const bound = [...game.user.targets].filter((t) => t.actor && t.actor !== actor && t.document.uuid).map((t) => ({ uuid: t.document.uuid, name: t.name }));
    if (!bound.length) return notify.warn(`${NAME}: target the bound enemies first (up to ${wsb}).`), false;
    let plan = whirlwindPlan({ bound: bound.map((b) => b.uuid), weaponSkillBonus: wsb });
    if (plan.needsChoice) {
        const chosen = await localisedDialog(foundry.applications.api.DialogV2).prompt({
            classes: ['dh-ui', 'dh-dialog'],
            window: { title: NAME },
            content: `<p>${esc(`At most ${wsb} attacks (Weapon Skill Bonus), one per enemy. Choose the targets.`)}</p>${bound.map((b) => `<label><input type="checkbox" name="t" value="${esc(b.uuid)}"> ${esc(b.name)}</label>`).join('<br>')}`,
            ok: { label: 'Continue', callback: (e, b) => [...b.form.querySelectorAll('input[name=t]:checked')].map((x) => x.value) },
            rejectClose: false,
            modal: false,
        });
        if (!chosen) return false;
        plan = whirlwindPlan({ bound: bound.map((b) => b.uuid), weaponSkillBonus: wsb, chosen });
        if (!plan.ok) return notify.warn(`${NAME}: choose between 1 and ${wsb} enemies.`), false;
    }
    const opId = foundry.utils.randomID(16);
    const booked = await bookAction(combatant, { id: opId, name: NAME, cost: 1, subtypes: ['Attack'] }, combat);
    if (!booked.ok) return notify.warn(booked.problems.join(' ')), false;
    if (booked.replay) return false;
    await combatant.setFlag(SYSTEM_ID, FLAG, { key: accountKey(combat.round, combat.turn), targets: plan.targets, weaponId: null });
    const names = plan.targets.map((u) => bound.find((b) => b.uuid === u)?.name).join(', ');
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>${NAME}</h3><p>${esc(`One Half Action, booked once. Make one Standard Attack with the same melee weapon against each of: ${names} (at most ${plan.max}). The attacks are not charged again.`)}</p></div>` });
    return true;
}

/** Is this attack one of the free attacks of an open Whirlwind? Consumes it (once per enemy). */
export async function claimWhirlwind(actor, { actionName, targetTokenUuid, weaponId }) {
    const combat = game.combat;
    const combatant = combatantOf(actor);
    const state = combatant?.getFlag(SYSTEM_ID, FLAG);
    if (!state || state.key !== accountKey(combat.round, combat.turn) || actionName !== 'Standard Attack') return false;
    if (!targetTokenUuid || !state.targets.includes(targetTokenUuid)) return false;
    if (state.weaponId && state.weaponId !== weaponId) return notify.warn(`${NAME}: all attacks use the same melee weapon.`), false;
    const left = state.targets.filter((u) => u !== targetTokenUuid);
    if (left.length) await combatant.setFlag(SYSTEM_ID, FLAG, { ...state, targets: left, weaponId: weaponId ?? null });
    else await combatant.unsetFlag(SYSTEM_ID, FLAG);
    return true;
}
export { L };
