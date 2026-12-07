/** Dialogs of the EP rollback (Foundry side, not run in tests) */
import { tr } from '../i18n.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

async function confirm(title, content, yes) {
    const { confirmDialog } = await import('../prompts/dialog-helpers.mjs');
    return confirmDialog({ title, content, yes });
}

export async function openConfirmDialog(actor, plan) {
    const e = plan.entry;
    const item = e.purchase.itemId && actor.items.get(e.purchase.itemId) ? `<p>${tr('DH2.XpRollback.RemovesItem', { name: esc(actor.items.get(e.purchase.itemId).name) })}</p>` : '';
    return confirm(tr('DH2.XpRollback.ConfirmTitle'), `<p><b>${esc(e.label)}</b></p><p>${tr('DH2.XpRollback.ConfirmText', { cost: plan.refund })}</p>${item}`, tr('DH2.XpRollback.Yes'));
}

export async function openBlockedDialog(plan) {
    const rows = plan.blockers.map((b) => `<li>${esc(b.entry.label)} <small>(${tr(`DH2.XpRollback.Why.${b.why}`)})</small></li>`).join('');
    await foundry.applications.api.DialogV2.prompt({
        window: { title: tr('DH2.XpRollback.BlockedTitle') },
        content: `<p>${tr('DH2.XpRollback.BlockedText', { label: esc(plan.entry.label) })}</p><ul>${rows}</ul><p>${tr('DH2.XpRollback.BlockedHint')}</p>`,
        ok: { label: tr('DH2.XpRollback.Ok') },
        rejectClose: false,
    });
}

/** Old entry without a purchase record: the GM enters the refund by hand (nothing is estimated) */
export async function openManualDialog(plan) {
    const e = plan.entry;
    const result = await foundry.applications.api.DialogV2.prompt({
        window: { title: tr('DH2.XpRollback.ManualTitle') },
        content: `<p><b>${esc(e.label)}</b> (${e.cost} EP)</p><p>${tr('DH2.XpRollback.ManualText')}</p>
            <div class="form-group"><label>${tr('DH2.XpRollback.ManualAmount')}</label><input type="number" name="amount" min="1" max="${Number(e.cost) || 0}" step="1"></div>
            <div class="form-group"><label>${tr('DH2.XpRollback.ManualNote')}</label><input type="text" name="note"></div>`,
        ok: { label: tr('DH2.XpRollback.ManualYes'), callback: (event, button) => ({ amount: button.form.elements.amount.value, note: button.form.elements.note.value }) },
        rejectClose: false,
    });
    return result ?? null;
}
