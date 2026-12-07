/** Taking back EP purchases: the Foundry side (the process itself is in xp-rollback-flow.mjs) */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { knownTalentSet } from '../rules/advancement.mjs';
import { viewOf } from '../rules/prerequisites.mjs';
import { fieldOf } from '../rules/xp-rollback.mjs';
import { rollbackFlow } from './xp-rollback-flow.mjs';
import { openBlockedDialog, openConfirmDialog, openManualDialog } from '../ui/xp-rollback-dialogs.mjs';

const running = new Set();

function readState(actor) {
    const log = actor.getFlag(SYSTEM_ID, 'xpLog') ?? [];
    const view = viewOf(actor, knownTalentSet());
    view.items = [...actor.items].map((i) => ({ id: i.id, type: i.type, name: i.name }));
    const fields = {};
    for (const entry of log) {
        const field = entry.purchase ? fieldOf(entry.purchase) : null;
        if (!field || fields[field]) continue;
        const data = foundry.utils.getProperty(actor, field);
        if (data) fields[field] = { advance: Number(data.advance) || 0, cost: Number(data.cost) || 0 };
    }
    return { log, view, fields, used: Number(actor.system.experience.used) || 0 };
}

/** Takes back one purchase of the log (GM only). Returns the result of the flow. */
export async function rollbackPurchase(actor, entryId) {
    const lock = actor.uuid;
    const env = {
        isGM: () => !!game.user?.isGM,
        lock: () => (running.has(lock) ? false : (running.add(lock), true)),
        unlock: () => running.delete(lock),
        read: () => readState(actor),
        confirm: (plan) => openConfirmDialog(actor, plan),
        showBlocked: (plan) => openBlockedDialog(plan),
        askManual: (plan) => openManualDialog(plan),
        notify: (key) => ui.notifications[/^(Done|DoneManual)$/.test(key) ? 'info' : 'warn'](tr(`DH2.XpRollback.Msg.${key}`)),
        now: () => Date.now(),
        uid: () => foundry.utils.randomID(),
        who: () => game.user.name,
        apply: async (plan, changes, manual) => {
            const itemId = !manual ? plan.entry.purchase.itemId : null;
            const item = itemId ? actor.items.get(itemId) : null;
            const snapshot = item?.toObject() ?? null;
            if (item) await actor.deleteEmbeddedDocuments('Item', [item.id]);
            try {
                await actor.update({ ...changes.update, [`flags.${SYSTEM_ID}.xpLog`]: changes.log });
            } catch (error) {
                if (snapshot) await actor.createEmbeddedDocuments('Item', [snapshot], { keepId: true }).catch(() => {});
                throw error;
            }
        },
    };
    return rollbackFlow(env, entryId);
}
