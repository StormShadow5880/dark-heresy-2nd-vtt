import { SYSTEM_ID } from '../system-id.mjs';
import { spendAction } from '../combat/action-account.mjs';
import { canSustain } from '../rules/psychic-effects.mjs';
import { isPsychicPowerActive, deactivatePsychicEffect } from '../actions/psychic-effect-manager.mjs';
import { budgetLabel, needsSustainPrompt, pickResponsibleUser, planSustain, sustainEntries, turnKey } from '../rules/sustain-turn.mjs';

const { DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML?.(String(t ?? '')) ?? String(t ?? '');

/** The active powers of the actor that have to be kept going */
export function sustainedPowersOf(actor) {
    return actor.items.filter((i) => i.type === 'psychicPower' && canSustain(i) && isPsychicPowerActive(actor, i));
}

/**
 * Who answers the question: an active player who owns the character, otherwise the active GM. Owner means: owner of the actor, of the actor
 * behind the token (a copy on the map), or the character that is assigned to the player. Everybody calculates the same user.
 */
export function responsibleUserId(actor) {
    const base = actor.baseActor ?? game.actors?.get(actor.id) ?? null;
    const isOwner = (u) => !!actor.testUserPermission?.(u, 'OWNER') || !!base?.testUserPermission?.(u, 'OWNER') || (!!u.character && (u.character.id === actor.id || u.character.id === base?.id));
    return pickResponsibleUser([...game.users], isOwner, game.users.activeGM?.id ?? null);
}

/** Called on every client when the turn changes: only the responsible user sees the dialog */
export async function onTurnStart(combat, update = null) {
    if (!game.settings.get(SYSTEM_ID, 'sustain-prompt')) return;
    // The turn hooks run BEFORE the new turn is stored: combat.combatant is still the one whose turn just ended. The update says whose turn begins.
    const turn = Number.isInteger(update?.turn) ? update.turn : combat?.turn;
    const round = Number.isInteger(update?.round) ? update.round : combat?.round;
    const combatant = combat?.turns?.[turn] ?? combat?.combatant;
    const actor = combatant?.actor;
    if (!combatant || !actor || combatant.isDefeated || !['acolyte', 'npc'].includes(actor.type)) return;
    if (responsibleUserId(actor) !== game.user.id) return;
    const key = turnKey(round, turn);
    if (combatant.getFlag(SYSTEM_ID, 'sustainTurn')?.key === key) return; // already answered this turn
    const powers = sustainedPowersOf(actor);
    const entries = sustainEntries(powers.map((p) => ({ id: p.id, name: p.name, sustained: p.system.sustained })));
    if (!needsSustainPrompt(entries)) return;
    await promptSustained(actor, combatant, entries, key);
}

function rowHtml(e) {
    return `<label class="dh-sustain__row" data-cost="${e.cost}">
        <input type="checkbox" name="keep" value="${esc(e.id)}" ${e.cost === 0 ? 'checked' : ''} />
        <span class="dh-sustain__name">${esc(e.name)}</span>
        <span class="dh-sustain__cost">${esc(e.manual ? `${e.sustained || 'Special'} (check the power)` : e.label)}</span>
    </label>`;
}

async function promptSustained(actor, combatant, entries, key) {
    const content = `<form class="dh-sustain">
        <p class="notes">The turn of <strong>${esc(actor.name)}</strong> begins. Which powers does the psyker hold on to? Free ones cost nothing, the rest is paid from this turn\'s actions. Whatever is left unticked slips back into the Warp.</p>
        <div class="dh-sustain__list">${entries.map(rowHtml).join('')}</div>
        <p class="dh-sustain__budget" aria-live="polite"></p>
    </form>`;

    const refresh = (form) => {
        const kept = [...form.querySelectorAll('input[name=keep]:checked')].map((c) => c.value);
        const plan = planSustain(entries, kept);
        // a power that no longer fits cannot be ticked
        for (const row of form.querySelectorAll('.dh-sustain__row')) {
            const box = row.querySelector('input');
            const cost = Number(row.dataset.cost);
            box.disabled = !box.checked && cost > plan.remaining;
            row.classList.toggle('is-disabled', box.disabled);
        }
        form.querySelector('.dh-sustain__budget').textContent = `Strength left for this turn: ${budgetLabel(Math.max(0, plan.remaining))}`;
    };

    const result = await DialogV2.wait({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: `Holding the Warp: ${actor.name}` },
        position: { width: 460 },
        content,
        render: (event, dialog) => {
            const form = dialog.element.querySelector('form');
            form.addEventListener('change', () => refresh(form));
            refresh(form);
        },
        buttons: [
            {
                action: 'keep',
                label: 'Hold on',
                default: true,
                callback: (ev, button) => [...button.form.querySelectorAll('input[name=keep]:checked')].map((c) => c.value),
            },
            { action: 'later', label: 'Not yet', callback: () => null },
        ],
        rejectClose: false,
        modal: false,
    });
    if (!Array.isArray(result)) return;

    const plan = planSustain(entries, result);
    if (!plan.ok) return ui.notifications.warn(plan.error);
    for (const e of plan.dropped) await deactivatePsychicEffect(actor, e.id);
    if (plan.spent > 0) await spendAction(actor, { name: 'Sustaining powers', cost: plan.spent });
    await combatant.setFlag(SYSTEM_ID, 'sustainTurn', { key, spent: plan.spent, remaining: plan.remaining, kept: plan.kept.map((e) => e.id) });

    const list = (arr) => arr.map((e) => `${esc(e.name)} <em>(${esc(e.label)})</em>`).join(', ') || '—';
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="dh-chat"><p><strong>${esc(actor.name)}</strong> holds the Warp at bay: ${list(plan.kept)}.</p>${plan.dropped.length ? `<p>Let go: ${list(plan.dropped)}.</p>` : ''}<p>Strength left this turn: <strong>${esc(budgetLabel(Math.max(0, plan.remaining)))}</strong>.</p></div>`,
        style: CONST.CHAT_MESSAGE_STYLES.OTHER,
    });
}
