/** Choice of the skill for fitting, removing and repairing a weapon (house rule, see rules/weapon-mod-rules.mjs skillOptions): the better chance is preselected */
import { skillOptions } from '../rules/weapon-mod-rules.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const current = (actor, key, spec) => { const s = actor.system?.skills?.[key]; const v = spec ? s?.specialities?.[spec] : s; return v ? Number(v.current) : null; };

/**
 * Asks which skill to use. `intro` = html shown above (risks); `title`, `yes`.
 * @returns {Promise<null|object>} the chosen option ({key, spec, modifier, ...}) or null (cancelled / no skill)
 */
export async function chooseSkill({ actor, availabilityModifier = 0, title, intro = '', yes = 'Roll' }) {
    const options = skillOptions({ skills: { armourer: current(actor, 'trade', 'armourer'), techUse: current(actor, 'techUse') }, availabilityModifier });
    if (!options.length) { ui.notifications.warn('This character has neither Trade (Armourer) nor Tech-Use.'); return null; }
    const rows = options.map((o) => `<label class="wmods__row"><span class="wmods__name"><input type="radio" name="wm-skill" value="${esc(o.id)}" ${o.best ? 'checked' : ''}> <b>${esc(o.label)}</b> ${o.skill} ${o.modifier >= 0 ? '+' : ''}${o.modifier} = ${o.target} <small>(chance ${o.percent}%${o.best ? ', better' : ''})</small></span></label>`).join('');
    const picked = await foundry.applications.api.DialogV2.wait({
        classes: ['dh-ui', 'dh-dialog'], window: { title }, modal: false, rejectClose: false,
        content: `<div class="wmods">${intro}<h4>Skill</h4>${rows}<p class="wmods__hint">House rule: Trade (Armourer) +10, Tech-Use +-0; the availability modifier comes on top.</p></div>`,
        buttons: [
            { action: 'go', label: yes, icon: 'fa-solid fa-dice-d20', default: true, callback: (ev, btn, dialog) => dialog.element.querySelector('input[name="wm-skill"]:checked')?.value ?? null },
            { action: 'no', label: 'Cancel', icon: 'fa-solid fa-xmark', callback: () => null },
        ],
    });
    return options.find((o) => o.id === picked) ?? null;
}
