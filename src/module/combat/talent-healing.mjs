/**
 * Prosanguine and Never Die (rules/condition-offers.mjs): two entries of the action list (free, nothing is booked in the account).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { touchedByTheFates } from '../rules/rule-gaps.mjs';
import { neverDieActive, neverDieStart, prosanguineOutcome, prosanguineStatus } from '../rules/condition-offers.mjs';
import { chat, notify } from '../tactical/texts.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const FLAG_LOCK = 'prosanguineLock';
export const FLAG_NEVER_DIE = 'neverDie';

export const hasProsanguine = (actor) => hasTalent(talentsOf(actor?.items), 'Prosanguine');
export const hasNeverDie = (actor) => hasTalent(talentsOf(actor?.items), 'Never Die');

export async function startProsanguine(actor) {
    const now = Number(game.time?.worldTime ?? 0);
    const status = prosanguineStatus({ talents: talentsOf(actor.items), lockedUntil: actor.getFlag(SYSTEM_ID, FLAG_LOCK) ?? null, now });
    if (!status.ok) return notify.warn(`Prosanguine: ${status.reason}.`), false;
    const w = actor.system?.wounds;
    if (!(w && (w.max - w.value > 0 || w.critical > 0))) return notify.info(`${actor.name} has no damage to mend.`), false;
    const techUse = Number(actor.skills?.techUse?.current);
    if (!Number.isFinite(techUse)) return notify.warn('Prosanguine: no Tech-Use value found.'), false;
    const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'Prosanguine' },
        content: `<p>Spend about 10 minutes of quiet work (the clock is not moved) and make a Tech-Use test (${techUse}) to heal 1d5 damage. A roll of 96 or more takes the ability away for one week.</p>`,
        rejectClose: false,
        modal: false,
    });
    if (ok !== true) return false;
    const check = await actor.rollCheck(techUse);
    const out = prosanguineOutcome({ success: check.success, roll: check.roll.total, now });
    const lines = [`Tech-Use ${check.roll.total} against ${techUse}: ${check.success ? 'success' : 'failure'}.`];
    if (out.lock) {
        await actor.setFlag(SYSTEM_ID, FLAG_LOCK, out.lockedUntil);
        lines.push('A roll of 96 or more: the ability is lost for one week of game time.');
    }
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Prosanguine</h3>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` });
    if (out.heal) {
        const { createAndApply } = await import('../actions/healing-manager.mjs');
        await createAndApply({
            kind: 'prosanguine',
            title: 'Prosanguine: Heal 1d5',
            healerName: actor.name,
            healerUuid: actor.uuid,
            info: ['10 minutes of treatment, 1d5 damage is healed.'],
            entries: [{ uuid: actor.uuid, name: actor.name, op: { type: 'heal', die: '1d5' } }],
        });
    }
    return true;
}

/** Is Never Die running for this actor in the combat that is running now? Used by the derived data of the actor (documents/acolyte.mjs) */
export function neverDieOn(actor) {
    const combat = globalThis.game?.combat;
    return neverDieActive({ record: actor?.flags?.[SYSTEM_ID]?.[FLAG_NEVER_DIE] ?? null, combatId: combat?.id ?? null, started: !!combat?.started });
}

export async function startNeverDie(actor) {
    const combat = game.combat;
    const check = neverDieStart({ talents: talentsOf(actor.items), fate: Number(actor.system?.fate?.value ?? 0), inCombat: !!combat?.started, active: neverDieOn(actor) });
    if (!check.ok) return notify.warn(`Never Die: ${check.reason}.`), false;
    const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'Never Die' },
        content: `<p>Burn <b>one</b> Fate Point to ignore the penalties of fatigue until this combat ends? The values stay; afterwards they count as normal. It does not protect from sudden death, and unconsciousness by fatigue still happens.</p>`,
        rejectClose: false,
        modal: false,
    });
    if (ok !== true) return false;
    const spent = await actor.spendFate({ label: 'Never Die', requestId: `neverdie:${combat.id}:${actor.id}` });
    if (!spent?.ok) return notify.warn(`Never Die: ${spent?.reason ?? 'the Fate Point could not be spent.'}`), false;
    await actor.setFlag(SYSTEM_ID, FLAG_NEVER_DIE, { combatId: combat.id });
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Never Die</h3><p>${esc(`${actor.name} burns a Fate Point: the penalties of fatigue are ignored until the combat ends.`)}</p></div>` });
    return true;
}

/** The flag ends with the combat (the penalties are back: the derived data reads the flag again) */
export function registerNeverDie() {
    // Touched by the Fates (X): the creature gets its X Fate Points once, when the trait is added (no refill later)
    Hooks.on('createItem', async (item) => {
        if (!game.user.isGM || item.type !== 'trait' || !item.parent || item.parent.documentName !== 'Actor') return;
        const x = touchedByTheFates([{ name: item.name, level: item.system?.level }]);
        if (x && (Number(item.parent.system?.fate?.value) || 0) < x) await item.parent.update({ 'system.fate.value': x, 'system.fate.max': x });
    });
    Hooks.on('deleteCombat', async (combat) => {
        if (!game.user.isGM) return;
        for (const actor of game.actors) if (actor.getFlag(SYSTEM_ID, FLAG_NEVER_DIE)?.combatId === combat.id) await actor.unsetFlag(SYSTEM_ID, FLAG_NEVER_DIE);
    });
}
