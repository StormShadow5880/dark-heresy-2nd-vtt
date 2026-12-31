/** Mind Lock on the sheet of a creature with the trait: the GM confirms the situation, the system rolls Intelligence +20 and sets Stunned (1 round) on a failure */
import { mindLockOutcome, mindLockTarget } from '../rules/mind-lock.mjs';
import { addCondition } from './conditions.mjs';
import { chat, notify } from '../tactical/texts.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

export async function rollMindLock(actor) {
    if (!game.user.isGM) return notify.warn('Only the GM triggers a Mind Lock test.');
    const sure = await foundry.applications.api.DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Mind Lock' }, content: `<p>${esc(`${actor.name} faces a situation outside its programming and has no recognised master to give orders? Then Intelligence (Routine +20) is rolled; a failure means Stunned for 1 round.`)}</p>`, rejectClose: false, modal: false });
    if (sure !== true) return;
    const target = mindLockTarget(actor.characteristics?.intelligence?.total);
    const check = await actor.rollCheck(target, { unnaturalKey: 'intelligence' });
    const result = mindLockOutcome({ success: check.success });
    let line = `${actor.name}: Mind Lock, Intelligence ${check.roll.total} against ${target}: ${check.success ? 'passed, nothing happens' : 'failed'}.`;
    if (result.stunned) {
        const made = await addCondition(actor, { id: 'stunned', source: { kind: 'mind-lock', label: 'Mind Lock' }, end: { type: 'fixed', unit: 'turns', amount: result.rounds } });
        line += made?.ok === false ? ' Stunned could not be set: set it by hand.' : ' Stunned for 1 round.';
    }
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Mind Lock</h3><p>${esc(line)}</p></div>` });
}
