/** The world option "combat actions need their talent" and the notice about characters that used an action without the talent. Nothing is changed. */
import { SYSTEM_ID } from '../system-id.mjs';
import { ACTION_RULES } from '../rules/combat-talents.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';

export const GATING_SETTING = 'combat-talent-gating';

export function talentGatingEnabled() {
    try {
        return !!game.settings.get(SYSTEM_ID, GATING_SETTING);
    } catch {
        return true;
    }
}

/** Characters that used an action of the list in the chat history although they do not have its talent now: [{ name, actions }] */
export function actorsMissingActionTalents() {
    const used = new Map();
    for (const message of game.messages ?? []) {
        const actorId = message.speaker?.actor;
        if (!actorId) continue;
        for (const name of Object.keys(ACTION_RULES)) {
            if (message.content?.includes(`dh-card__eyebrow">${name}<`)) {
                if (!used.has(actorId)) used.set(actorId, new Set());
                used.get(actorId).add(name);
            }
        }
    }
    const result = [];
    for (const [id, actions] of used) {
        const actor = game.actors.get(id);
        if (!actor || actor.type !== 'acolyte') continue;
        const talents = talentsOf(actor.items);
        const missing = [...actions].filter((a) => !hasTalent(talents, ACTION_RULES[a].talent));
        if (missing.length) result.push({ name: actor.name, actions: missing });
    }
    return result;
}

/** Called when the GM switches the option on: tells which characters would lose an action they used before */
export async function announceGating() {
    if (!game.user.isGM) return;
    const list = actorsMissingActionTalents();
    if (!list.length) return ui.notifications.info('Combat actions now need their talent. No character in the chat history used an action without it.');
    const esc = foundry.utils.escapeHTML;
    await foundry.applications.api.DialogV2.prompt({
        window: { title: 'Combat actions need their talent' },
        content: `<p>These characters used an action in the chat history but do not have its talent. The action is now shown disabled in their attack dialog. Nothing about the characters was changed; switch the option off to restore the old behaviour.</p><ul>${list.map((l) => `<li><b>${esc(l.name)}</b>: ${l.actions.map(esc).join(', ')}</li>`).join('')}</ul>`,
        ok: { label: 'Understood' },
        rejectClose: false,
        modal: false,
    });
}
