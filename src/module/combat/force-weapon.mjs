/** Force weapon: the card after a hit with the button "Focus Power" (opposed Willpower), 1d10 Energy damage per degree (rules/force-weapon.mjs) */
import { forceFocusOutcome } from '../rules/force-weapon.mjs';
import { applyDirectDamage } from './conditions.mjs';
import { chat } from '../tactical/texts.mjs';
import { toRuleDegrees } from '../rules/degrees.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

/** After the attack card: one card for each target that was hit with a Force weapon of a psyker */
export async function offerForce({ attacker, weapon, targets }) {
    const { forceBonus, isForceWeapon } = await import('../rules/force-weapon.mjs');
    const isForce = isForceWeapon({ hasQuality: !![...(weapon?.items ?? [])].some((i) => i.isAttackSpecial && i.name === 'Force' && (i.system.equipped || i.system.enabled)), type: weapon?.system?.type });
    if (!attacker || !isForce || !forceBonus({ isForce, psyRating: attacker.psy?.rating })) return;
    for (const entry of targets) {
        if (!entry.hits?.length) continue;
        const target = await fromUuid(entry.uuid);
        if (!target) continue;
        await chat({ speaker: ChatMessage.getSpeaker({ actor: attacker }), content: `<div class="dh-ui dh-card"><h3>Force weapon</h3><p>${esc(`${attacker.name} hit ${target.name} with a Force weapon. Half Action: Focus Power test (Willpower, opposed). Each degree of success deals 1d10 Energy damage that ignores armour and Toughness Bonus. Base psy rating, no Psychic Phenomena.`)}</p><div class="dh-card__foot dh-card__foot--center"><button type="button" class="dh-btn" data-force-focus="${esc(attacker.uuid)}" data-force-target="${esc(target.uuid)}">Focus Power (Half Action)</button></div></div>` });
    }
}

async function focusPower(attacker, target) {
    const mine = await attacker.rollCheck(Math.max(1, Number(attacker.characteristics?.willpower?.total) || 0), { unnaturalKey: 'willpower' });
    const theirs = await target.rollCheck(Math.max(1, Number(target.characteristics?.willpower?.total) || 0), { unnaturalKey: 'willpower' });
    const { outcome, dice } = forceFocusOutcome({
        psyker: { success: mine.success, ruleDos: toRuleDegrees(mine.dos), bonus: Number(attacker.characteristics?.willpower?.bonus) || 0, roll: mine.roll.total },
        target: { success: theirs.success, ruleDos: theirs.ruleDos, bonus: Number(target.characteristics?.willpower?.bonus) || 0, roll: theirs.roll.total },
    });
    let line = `${attacker.name} Willpower ${mine.roll.total} (${mine.success ? 'passed' : 'failed'}) against ${target.name} ${theirs.roll.total} (${theirs.success ? 'passed' : 'failed'}): `;
    let rolls = [mine.roll, theirs.roll];
    if (outcome === 'win') {
        const extra = await new Roll(`${dice}d10`).evaluate();
        rolls.push(extra);
        await applyDirectDamage(target, { damage: extra.total, location: 'Body', damageType: 'Energy' });
        line += `the Focus Power wins by ${dice} degree${dice === 1 ? '' : 's'}: ${extra.total} Energy damage (${dice}d10), armour and Toughness Bonus ignored.`;
    } else line += outcome === 'gm' ? 'a draw or both failed: the GM decides whether the test is repeated.' : 'the Focus Power fails, no extra damage.';
    await chat({ speaker: ChatMessage.getSpeaker({ actor: attacker }), rolls, content: `<div class="dh-ui dh-card"><h3>Force weapon: Focus Power</h3><p>${esc(line)}</p></div>` });
}

export function registerForceWeapon() {
    Hooks.on('renderChatMessageHTML', (message, html) => {
        html.querySelectorAll('button[data-force-focus]').forEach((b) => b.addEventListener('click', async (ev) => {
            ev.preventDefault();
            if (b.disabled) return;
            const attacker = await fromUuid(b.dataset.forceFocus);
            const target = await fromUuid(b.dataset.forceTarget);
            if (!attacker || !target || (!attacker.isOwner && !game.user.isGM)) return;
            b.disabled = true;
            await focusPower(attacker, target);
        }));
    });
}
