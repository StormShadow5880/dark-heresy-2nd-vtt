/**
 * Penitent Psyker (rules/penitent.mjs): when a psychic power is resisted or avoided, a Penitent Psyker (the target itself or within 10 m) may take Fatigue
 * for +10 per level. Nothing is booked before the confirmation; the Fatigue is a normal hit with Undo. A double of the protected character's roll
 * makes the Penitent Psyker roll Psychic Phenomena.
 */
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { REACH, penitentPlan, rolledDoubles } from '../rules/penitent.mjs';
import { applyFatigue } from './conditions.mjs';
import { chat } from '../tactical/texts.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

/** The Penitent Psykers the local user may speak for: the target itself or a token within 10 m */
function candidates(target) {
    const own = target.getActiveTokens?.()[0] ?? null;
    const list = [];
    for (const t of canvas?.tokens?.placeables ?? []) {
        const a = t.actor;
        if (!a || !hasTalent(talentsOf(a.items), 'Penitent Psyker')) continue;
        if (!(game.user.isGM || a.isOwner)) continue;
        if (a !== target && own && canvas.grid.measurePath([own.center, t.center]).distance > REACH) continue;
        if (a !== target && !own) continue;
        list.push(a);
    }
    return [...new Map(list.map((a) => [a.uuid, a])).values()];
}

/** Asks (only when a Penitent Psyker is in reach and the local user may speak for him). @returns {Promise<{bonus:number, supporter:Actor, levels:number}|null>} */
export async function offerPenitent(target) {
    const list = candidates(target);
    if (!list.length) return null;
    const DialogV2 = foundry.applications.api.DialogV2;
    const preview = (a, n) => penitentPlan({ levels: n, value: a.system.fatigue?.value, max: a.fatigue?.max, toughnessBonus: a.characteristics?.toughness?.bonus });
    const data = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'], window: { title: 'Penitent Psyker' }, rejectClose: false, modal: false,
        content: `<p>${esc(target.name)} resists or avoids a psychic power. A Penitent Psyker may suffer levels of Fatigue: +10 for each level. The Fatigue falls on the Penitent Psyker, the controlling player or the GM has to agree.</p>
            <label>Penitent Psyker <select name="who">${list.map((a) => `<option value="${esc(a.uuid)}">${esc(a.name)} (Fatigue ${a.system.fatigue?.value ?? 0} / limit ${a.fatigue?.max ?? '?'})</option>`).join('')}</select></label>
            <label>Levels of Fatigue <input type="number" name="levels" min="0" value="0"></label>
            <label><input type="checkbox" name="agreed"> The controlling player or the GM agrees</label>
            <label><input type="checkbox" name="danger"> I know that this can make the Penitent Psyker collapse or die (only needed when the levels go past the limit)</label>`,
        ok: { label: 'Apply', callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
    });
    if (!data) return null;
    const supporter = list.find((a) => a.uuid === data.who);
    const levels = Math.max(0, Math.trunc(Number(data.levels)) || 0);
    if (!supporter || !levels) return null;
    const plan = preview(supporter, levels);
    if (data.agreed !== 'on') return ui.notifications.warn('Penitent Psyker: nobody agreed, nothing is booked.'), null;
    if (plan.danger && data.danger !== 'on') return ui.notifications.warn(`Penitent Psyker: ${plan.text} Not confirmed, nothing is booked.`), null;
    await applyFatigue(supporter, levels);
    await chat({ speaker: ChatMessage.getSpeaker({ actor: supporter }), content: `<div class="dh-ui dh-card"><h3>Penitent Psyker</h3><p>${esc(`${supporter.name} suffers ${levels} level${levels === 1 ? '' : 's'} of Fatigue (${plan.before} → ${plan.after}) for ${target.name}: +${plan.bonus} on the test.${plan.danger ? ` ${plan.text}` : ''}`)}</p></div>` });
    return { bonus: plan.bonus, supporter, levels };
}

/** After the roll of the protected character: doubles let the Penitent Psyker cause Psychic Phenomena (test result does not matter) */
export async function penitentAfter(support, rollTotal) {
    if (!support || !rolledDoubles(rollTotal)) return;
    await chat({ speaker: ChatMessage.getSpeaker({ actor: support.supporter }), content: `<div class="dh-ui dh-card"><h3>Penitent Psyker</h3><p>${esc(`Doubles (${rollTotal}): ${support.supporter.name} causes Psychic Phenomena.`)}</p></div>` });
    await (await import('../actions/warp-manager.mjs')).rollWarpTable('phenomena', { actor: support.supporter });
}
