/** Picks the actor an action is aimed at: the single targeted token, else a choice among the actors on the scene. Returns { actor, token } or null. */
const { DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

export async function pickTarget({ title = 'Target', exclude = null } = {}) {
    const targeted = [...(game.user.targets ?? [])].filter((t) => t.actor && t.actor !== exclude);
    if (targeted.length === 1) return { actor: targeted[0].actor, token: targeted[0].document };
    const tokens = (canvas?.scene?.tokens ?? []).filter((t) => t.actor && t.actor !== exclude);
    if (!tokens.length) { ui.notifications.warn('Target a token first.'); return null; }
    const rows = tokens.map((t, i) => `<option value="${i}">${esc(t.name)}</option>`).join('');
    const picked = await DialogV2.prompt({
        window: { title },
        content: `<div class="form-group"><label>${esc(title)}</label><select name="who">${rows}</select></div>`,
        ok: { label: 'OK', callback: (event, button) => button.form.elements.who.value },
        rejectClose: false,
        modal: false,
    });
    if (picked == null) return null;
    const t = tokens[Number(picked)];
    return t ? { actor: t.actor, token: t } : null;
}
