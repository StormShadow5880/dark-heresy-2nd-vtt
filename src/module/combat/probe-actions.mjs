/**
 * Flash of Insight and the Fear test as free entries of the action list (rules/probe-offers.mjs). Nothing is booked in the action account.
 */
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { fearModifier, fearTableBonus, flashOfInsightStart, strongestFear } from '../rules/probe-offers.mjs';
import { assassinStrikeStatus, immuneToMind } from '../rules/rule-gaps.mjs';
import { JADED_SKIP, JADED_TEST, JADED_TEXT } from '../rules/probe-offers.mjs';
import { toRuleDegrees } from '../rules/degrees.mjs';
import { chat, notify } from '../tactical/texts.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

export const hasFlashOfInsight = (actor) => hasTalent(talentsOf(actor?.items), 'Flash of Insight');

/** The creatures with Fear (X) on the scene: { name, traits } */
function fearCreatures(tokens) {
    return (tokens ?? []).filter((t) => t.actor).map((t) => ({ name: t.name, traits: [...t.actor.items].filter((i) => i.type === 'trait').map((i) => ({ name: i.name, level: i.system?.level })) }));
}
/** Is a creature with Fear on the scene? (the entry of the list only shows then) */
export const fearOnScene = () => !!strongestFear(fearCreatures(canvas?.tokens?.placeables));

export const hasAssassinStrike = (actor) => hasTalent(talentsOf(actor?.items), 'Assassin Strike');

/** Assassin Strike: after a melee attack a Challenging (+0) Acrobatics test; a success is a free half move with no free attack of the opponent, once per round */
export async function startAssassinStrike(actor) {
    const { SYSTEM_ID } = await import('../system-id.mjs');
    const round = game.combat?.started ? game.combat.round : 0;
    const used = actor.getFlag(SYSTEM_ID, 'assassinStrike');
    const status = assassinStrikeStatus({ talents: talentsOf(actor.items), usedRound: used?.combatId === game.combat?.id ? used.round : null, round });
    if (!status.ok) return notify.warn(`Assassin Strike: ${status.reason}.`), false;
    await actor.setFlag(SYSTEM_ID, 'assassinStrike', { combatId: game.combat?.id ?? null, round });
    await actor.rollSkill('acrobatics', null, {
        presetModifier: 0,
        onResult: async ({ success }) => {
            await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Assassin Strike</h3><p>${esc(success ? `${actor.name} slips away: a free move up to a half move, the opponent gets no free attack. Move the token by hand.` : `${actor.name} stays where they are.`)}</p></div>` });
        },
    });
    return true;
}

export async function startFlashOfInsight(actor) {
    const fate = Number(actor.system?.fate?.value ?? 0);
    const check = flashOfInsightStart({ hasTalent: hasFlashOfInsight(actor), fate });
    if (!check.ok) return notify.warn(`Flash of Insight: ${check.reason}.`), false;
    const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'Flash of Insight' },
        content: `<p>Burn <b>one</b> Fate Point (${fate} left) for a clue to the investigation that is stuck? The clue itself comes from the GM.</p>`,
        rejectClose: false,
        modal: false,
    });
    if (ok !== true) return false;
    const spent = await actor.spendFate({ label: 'Flash of Insight', requestId: `insight:${foundry.utils.randomID(6)}` });
    if (!spent?.ok) return notify.warn(`Flash of Insight: ${spent?.reason ?? 'the Fate Point could not be spent.'}`), false;
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Flash of Insight</h3><p>${esc(`${actor.name} burns a Fate Point and asks for a clue.`)}</p><p class="dh-note">The GM gives the clue.</p></div>` });
    // the GM sees it as a private note too, so it is not lost in the chat
    const gms = game.users.filter((u) => u.isGM).map((u) => u.id);
    if (gms.length) await ChatMessage.create({ whisper: gms, speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Flash of Insight</h3><p>${esc(`${actor.name} is waiting for a clue (1 Fate Point spent).`)}</p></div>` });
    return true;
}

export async function startFearTest(actor) {
    const targeted = [...game.user.targets].map((t) => t.document ?? t);
    const pool = targeted.length ? targeted : (canvas?.tokens?.placeables ?? []);
    const fear = strongestFear(fearCreatures(pool));
    if (!fear) return notify.warn('Fear test: target the creature that causes Fear first.'), false;
    // From Beyond: immune to Fear (rules/rule-gaps.mjs)
    if (immuneToMind([...actor.items].filter((i) => i.type === 'trait'), 'fear')) return notify.info(`${actor.name} has From Beyond: immune to Fear.`), false;
    // Jaded (rules/probe-offers.mjs): the player says whether the horror is ordinary; the GM decides, nothing is classified by the creature
    if (hasTalent(talentsOf(actor.items), 'Jaded')) {
        const answer = await foundry.applications.api.DialogV2.wait({
            classes: ['dh-ui', 'dh-dialog'], window: { title: 'Jaded' }, rejectClose: false, modal: false,
            content: `<p class="dh-note"><b>${esc(JADED_TEXT)}</b></p>`,
            buttons: [
                { action: 'skip', label: JADED_SKIP, callback: () => 'skip' },
                { action: 'test', label: JADED_TEST, default: true, callback: () => 'test' },
            ],
        });
        if (!answer) return false;
        if (answer === 'skip') {
            await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Jaded</h3><p>${esc(`${actor.name} is jaded: ordinary horror, no Fear test, no Fear table, no Insanity Points from it.`)}</p><p class="dh-note">The Game Master decides what is ordinary.</p></div>` });
            return true;
        }
    }
    const modifier = fearModifier(fear.level);
    await actor.rollCharacteristic('willpower', `Fear (${fear.level})`, {
        presetModifier: modifier,
        onResult: async ({ success, ruleDof }) => {
            if (success) return;
            const table = game.tables?.getName?.('Fear') ?? (await (async () => { const pack = game.packs.get('dark-heresy-2nd.tables'); const e = pack?.index.find((x) => x.name === 'Fear') ?? (await pack?.getIndex())?.find((x) => x.name === 'Fear'); return e ? pack.getDocument(e._id) : null; })());
            const bonus = fearTableBonus(ruleDof);
            const roll = await new Roll(`1d100 + ${bonus}`).evaluate();
            const total = Math.min(roll.total, 100);
            const result = table ? [...table.results].find((r) => total >= r.range[0] && total <= r.range[1]) : null;
            await chat({
                speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
                content: `<div class="dh-ui dh-card"><h3>Fear (${fear.level}): ${esc(fear.name)}</h3><p>Failed by ${ruleDof} degree${ruleDof === 1 ? '' : 's'}: Fear table, d100 + ${bonus} = ${roll.total}.</p><p>${esc(result?.text ?? result?.description ?? 'The Fear table could not be found: the GM decides.')}</p></div>`,
            });
        },
    });
    return true;
}
export { toRuleDegrees };
