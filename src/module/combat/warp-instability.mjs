/**
 * Warp Instability and Daemonic Disruption (rules/warp-instability.mjs).
 * The watch: a creature with the trait that takes damage gets a flag; when its next turn has ended the GM is asked whether it dealt damage or Insanity.
 * Without that the Willpower test is rolled, the damage is booked (no armour, no Toughness Bonus) and a note names the limit of the wounds.
 * Daemonic Disruption: a card with a button for the test, nothing is rolled by itself.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { hasWarpInstability, instabilityResult, watchStep } from '../rules/warp-instability.mjs';
import { applyDirectDamage } from './conditions.mjs';
import { chat } from '../tactical/texts.mjs';

export const FLAG = 'warpInstability';
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const traitNames = (actor) => [...(actor?.items ?? [])].filter((i) => i.type === 'trait').map((i) => i.name);
export const isUnstable = (actor) => hasWarpInstability(traitNames(actor));

/** The Willpower test of the creature (GM client) */
export async function rollInstability(actor, reason = '') {
    const wp = Number(actor.characteristics?.willpower?.total) || 0;
    const check = await actor.rollCheck(Math.max(1, wp), { unnaturalKey: 'willpower' });
    const wounds = Number(actor.system?.wounds?.max) || 0;
    const result = instabilityResult({ success: check.success, ruleDof: check.ruleDof, wounds });
    if (result.damage) await applyDirectDamage(actor, { damage: result.damage, location: 'Body', damageType: 'Energy' });
    const text = check.success
        ? `Willpower ${check.roll.total} against ${wp}: passed. The Warp holds it.`
        : `Willpower ${check.roll.total} against ${wp}: failed by ${check.ruleDof} degree${check.ruleDof === 1 ? '' : 's'}: ${result.damage} damage.${result.banished ? ` That reaches its ${wounds} wounds: it is cast back into the Warp (the GM removes it).` : ''}`;
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [check.roll], content: `<div class="dh-ui dh-card"><h3>Warp Instability</h3><p>${esc(`${actor.name}: ${reason ? `${reason} ` : ''}${text}`)}</p></div>` });
}

async function askAtEnd(actor) {
    const DialogV2 = foundry.applications.api.DialogV2;
    const dealt = await DialogV2.wait({
        classes: ['dh-ui', 'dh-dialog'], window: { title: 'Warp Instability' }, rejectClose: false, modal: false,
        content: `<p>${esc(actor.name)} took damage and its next turn has ended. Did it deal damage or Insanity to another creature in that time?</p>`,
        buttons: [{ action: 'no', label: 'No: roll the test', default: true, callback: () => false }, { action: 'yes', label: 'Yes: no test', callback: () => true }],
    });
    if (dealt === false) await rollInstability(actor);
}

/** Daemonic Disruption: after a successful attack of an unstable creature on the owner of the talent */
export async function offerDisruption({ attacker, targets }) {
    if (!attacker || !isUnstable(attacker)) return;
    for (const entry of targets) {
        if (!entry.hits?.length) continue;
        const actor = await fromUuid(entry.uuid);
        if (!actor || !hasTalent(talentsOf(actor.items), 'Daemonic Disruption')) continue;
        await chat({ content: `<div class="dh-ui dh-card"><h3>Daemonic Disruption</h3><p>${esc(`${attacker.name} hit ${actor.name}: it has to test for Warp Instability after the attack.`)}</p><div class="dh-card__foot dh-card__foot--center"><button type="button" class="dh-btn" data-warp-instability="${esc(attacker.uuid)}">GM: roll the Warp Instability test</button></div></div>` });
    }
}

export function registerWarpInstability() {
    // the damage a creature takes: the old value travels in the options to the hook after the update
    Hooks.on('preUpdateActor', (actor, change, options) => {
        // wounds.value are the REMAINING wounds (it falls with damage), wounds.critical counts up
        if (foundry.utils.getProperty(change, 'system.wounds.value') !== undefined || foundry.utils.getProperty(change, 'system.wounds.critical') !== undefined) options.dhWoundsBefore = { value: Number(actor.system?.wounds?.value) || 0, critical: Number(actor.system?.wounds?.critical) || 0 };
    });
    Hooks.on('updateActor', async (actor, change, options) => {
        if (!game.user.isGM || options?.dhWoundsBefore === undefined || !game.combat?.started) return;
        const before = options.dhWoundsBefore;
        const took = (Number(actor.system?.wounds?.value) || 0) < before.value || (Number(actor.system?.wounds?.critical) || 0) > before.critical;
        if (!took || !isUnstable(actor)) return;
        const step = watchStep(actor.getFlag(SYSTEM_ID, FLAG)?.state ?? null, 'damage');
        await actor.setFlag(SYSTEM_ID, FLAG, { state: step.state, combatId: game.combat.id });
    });
    Hooks.on('updateCombat', async (combat, changed) => {
        if (!game.user.isGM || (changed.turn === undefined && changed.round === undefined)) return;
        const ended = combat.previous?.combatantId ? combat.combatants.get(combat.previous.combatantId)?.actor : null;
        if (ended?.getFlag(SYSTEM_ID, FLAG)) {
            const step = watchStep(ended.getFlag(SYSTEM_ID, FLAG).state, 'turn-end');
            if (step.ask) { await ended.unsetFlag(SYSTEM_ID, FLAG); await askAtEnd(ended); }
        }
        const begun = combat.combatant?.actor;
        if (begun?.getFlag(SYSTEM_ID, FLAG)) {
            const rec = begun.getFlag(SYSTEM_ID, FLAG);
            const step = watchStep(rec.state, 'turn-begin');
            if (step.state !== rec.state) await begun.setFlag(SYSTEM_ID, FLAG, { ...rec, state: step.state });
        }
    });
    Hooks.on('deleteCombat', async (combat) => {
        if (!game.user.isGM) return;
        for (const actor of game.actors) if (actor.getFlag(SYSTEM_ID, FLAG)?.combatId === combat.id) await actor.unsetFlag(SYSTEM_ID, FLAG);
    });
    Hooks.on('renderChatMessageHTML', (message, html) => {
        html.querySelectorAll('button[data-warp-instability]').forEach((b) => b.addEventListener('click', async (ev) => {
            ev.preventDefault();
            if (!game.user.isGM || b.disabled) return;
            b.disabled = true;
            const actor = await fromUuid(b.dataset.warpInstability);
            if (actor) await rollInstability(actor, 'Daemonic Disruption:');
        }));
    });
}
