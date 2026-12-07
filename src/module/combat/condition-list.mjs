/** The conditions of a character as a list (no Foundry calls besides the document accessors): for the duties and for the sheet */
import { SYSTEM_ID } from '../system-id.mjs';
import { conditionIdOf, conditionView, newCondition } from '../rules/conditions.mjs';
import { tr } from '../i18n.mjs';

/** Every effect that has an id (flag, core status or the old English name) */
export function conditionsOf(actor) {
    const out = [];
    for (const effect of actor?.effects ?? []) {
        const stored = effect.getFlag?.(SYSTEM_ID, 'condition');
        const id = conditionIdOf({ flag: stored, statuses: [...(effect.statuses ?? [])], name: effect.name });
        if (!id) continue;
        // an effect that was typed by hand has no flag yet: it is shown with the default way of ending
        out.push({ effectId: effect.id, id, flag: stored ?? newCondition({ id }).flag, effect });
    }
    return out;
}

/** For the sheet: label, hint, source, ending and which buttons make sense */
export function buildConditions(actor, { worldTime = null, round = null, isGM = false } = {}) {
    return conditionsOf(actor).map((c) => {
        const v = conditionView(c, { worldTime, round });
        const source = [tr(`DH2.Conditions.Source.${v.source.kind ?? 'other'}`), v.source.label].filter(Boolean).join(': ');
        return {
            effectId: c.effectId,
            id: c.id,
            label: tr(`DH2.Conditions.Label.${c.id}`),
            hint: tr(`DH2.Conditions.Hint.${c.id}`),
            source,
            ending: tr(v.endKey, v.endData),
            open: !!c.flag?.end?.open,
            canTreat: v.canTreat,
            canExtinguish: v.canExtinguish,
            canEdit: isGM,
        };
    });
}
