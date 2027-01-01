/**
 * Frenzy in the game (rules/tactical/frenzy.mjs): preparation action, activation at the next own turn, growing bonus, end by a Willpower test.
 * The effect is ONE Active Effect on the actor that changes the characteristic modifiers (so every derived value and test follows); it stays until the
 * Willpower test ends it, also after the combat (a card with a button asks for the test; nothing is removed silently).
 * Fear, Pinning, Stunning, Fatigue effects, fleeing, psychic powers and Parry are only SHOWN as rules (here and in the attack/defence cards), not enforced.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { RAISED, LOWERED, atTurnStart, frenzyModifiers, lockAfterEnd, mayPrepare, prepare } from '../rules/tactical/frenzy.mjs';
import { bookAction, previewAction } from './action-account.mjs';
import { flagellantOn } from './flagellant.mjs';
import { frenzyCost } from '../rules/flagellant.mjs';
import { chat, localisedDialog, notify } from '../tactical/texts.mjs';

const FLAG = 'frenzy';
const LOCK = 'frenzyLockedUntil';
const NAME = 'Frenzy';
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const KEYS = [...RAISED, ...LOWERED];
export const hasFrenzy = (actor) => [...(actor?.items ?? [])].some((i) => i.type === 'talent' && /^frenzy$/i.test(i.name));
const hasBattleRage = (actor) => [...(actor?.items ?? [])].some((i) => i.type === 'talent' && /^battle rage$/i.test(i.name));
const effectOf = (actor) => actor?.effects.find((e) => e.getFlag(SYSTEM_ID, 'frenzyEffect'));

const RULES = (actor) => [
    'Frenzy rules: no fleeing, no psychic powers, Fear, Pinning and Stunning do not affect you, the effects of Fatigue are ignored.',
    hasBattleRage(actor) ? 'Battle Rage: you may Parry.' : 'You cannot Parry (no Battle Rage).',
    'Attack the nearest enemy in melee, but not in an obviously suicidal way. The GM decides about "obviously suicidal".',
];

export async function startFrenzy(actor) {
    const combat = game.combat;
    const combatant = combat?.combatants.find((c) => c.actorId === actor.id && c.id === combat.combatant?.id);
    if (!hasFrenzy(actor)) return false;
    if (!combat?.started || !combatant) return notify.warn('Frenzy can only be prepared on your turn in a running combat.'), false;
    const may = mayPrepare({ state: combatant.getFlag(SYSTEM_ID, FLAG) ?? actor.getFlag(SYSTEM_ID, FLAG) ?? null, lockedUntil: actor.getFlag(SYSTEM_ID, LOCK) ?? null, worldTime: game.time.worldTime });
    if (!may.ok) return notify.warn(may.reason), false;
    // while Flagellant is active the preparation is a Free Action (rules/flagellant.mjs): nothing is booked
    const free = frenzyCost({ flagellant: flagellantOn(actor) }) === 0;
    if (!free) {
        const check = previewAction(combatant, { name: 'Frenzy (preparation)', cost: 2, subtypes: [], tactical: false });
        if (!check.ok) return notify.warn(check.problems.map((p) => p.text).join(' ')), false;
        const opId = foundry.utils.randomID(16);
        const booked = await bookAction(combatant, { id: opId, name: 'Frenzy (preparation)', cost: 2, subtypes: [] }, combat);
        if (!booked.ok) return notify.warn(booked.problems.join(' ')), false;
        if (booked.replay) return false;
    }
    await actor.setFlag(SYSTEM_ID, FLAG, prepare(null, combat.round));
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>${NAME}</h3><p>${esc(`${actor.name} prepares the frenzy (Full Action). It becomes active at the start of the next round.`)}</p></div>` });
    return true;
}

/** The effect with the current modifiers (one Active Effect, created or updated). The base totals are the totals without the old frenzy values. */
async function applyEffect(actor, n) {
    const old = effectOf(actor);
    const oldMods = old?.getFlag(SYSTEM_ID, 'frenzyEffect')?.mods ?? {};
    const totals = Object.fromEntries(KEYS.map((k) => [k, (Number(actor.system.characteristics[k]?.total) || 0) - (Number(oldMods[k]) || 0)]));
    const mods = frenzyModifiers({ totals, rounds: n });
    const changes = KEYS.map((k) => ({ key: `system.characteristics.${k}.modifier`, mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: String(mods[k]) }));
    const data = { name: 'Frenzy', img: 'icons/svg/combat.svg', changes, flags: { [SYSTEM_ID]: { frenzyEffect: { mods, n } } } };
    if (old) await old.update(data); else await actor.createEmbeddedDocuments('ActiveEffect', [data]);
    return mods;
}

/** Turn start of a combatant (the active GM window): preparing -> active, active -> one more round */
export async function frenzyTurnStart(combat) {
    if (!combat?.started || game.user !== game.users.activeGM) return;
    const actor = combat.combatant?.actor;
    const state = actor?.getFlag(SYSTEM_ID, FLAG);
    if (!state) return;
    const next = atTurnStart(state, combat.round);
    if (!next.changed) return;
    await actor.setFlag(SYSTEM_ID, FLAG, next.state);
    const mods = await applyEffect(actor, next.state.n);
    const line = KEYS.map((k) => `${actor.system.characteristics[k]?.short ?? k} ${mods[k] > 0 ? '+' : ''}${mods[k]}`).join(', ');
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>${NAME}</h3><p>${esc(next.event === 'started' ? `${actor.name} is in a frenzy.` : `The frenzy of ${actor.name} grows (round ${next.state.n}).`)}</p><p>${esc(line)}</p>${RULES(actor).map((r) => `<p class="hint">${esc(r)}</p>`).join('')}<p><button type="button" data-frenzy-end="${actor.uuid}">End Frenzy (Willpower test)</button></p></div>` });
}

/** The fight is over: the frenzy is NOT removed; a card asks for the Willpower test */
export async function frenzyCombatEnd(combat) {
    if (game.user !== game.users.activeGM) return;
    for (const c of combat.combatants) {
        if (c.actor?.getFlag(SYSTEM_ID, FLAG)?.phase !== 'active') continue;
        await chat({ speaker: ChatMessage.getSpeaker({ actor: c.actor }), content: `<div class="dh-ui dh-card"><h3>${NAME}</h3><p>${esc(`The combat is over. ${c.actor.name} can end the frenzy with a Willpower test; on a failure the frenzy goes on and seeks the next target (NPCs first).`)}</p><p><button type="button" data-frenzy-end="${c.actor.uuid}">End Frenzy (Willpower test)</button></p></div>` });
    }
}

export async function endFrenzy(actor) {
    const wp = Number(actor.system.characteristics.willpower?.total);
    const base = wp - (Number(effectOf(actor)?.getFlag(SYSTEM_ID, 'frenzyEffect')?.mods?.willpower) || 0);
    // the test is made WITHOUT the frenzy bonus of Willpower
    const check = await actor.rollCheck(base);
    if (!check.success) return chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>${NAME}</h3><p>${esc(`Willpower test ${check.roll.total} against ${base}: failed. The frenzy goes on.`)}</p></div>` });
    await effectOf(actor)?.delete();
    await actor.unsetFlag(SYSTEM_ID, FLAG);
    const until = lockAfterEnd(game.time.worldTime);
    if (until !== null) await actor.setFlag(SYSTEM_ID, LOCK, until);
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>${NAME}</h3><p>${esc(`Willpower test ${check.roll.total} against ${base}: passed. The frenzy ends. It cannot be used again for an hour of game time.`)}</p></div>` });
}

/** Frenzon: the frenzy is active at once (no preparation, no talent needed); false when the character is frenzied already */
export async function activateFrenzy(actor) {
    if (actor.getFlag(SYSTEM_ID, FLAG)) return false;
    const round = game.combat?.started ? game.combat.round : 0;
    await actor.setFlag(SYSTEM_ID, FLAG, { phase: 'active', since: round, last: round, n: 1 });
    await applyEffect(actor, 1);
    return true;
}

/** The end of a frenzy that was not ended by the Willpower test (the drug ran out): no test, no lock */
export async function dropFrenzy(actor) {
    await effectOf(actor)?.delete();
    await actor.unsetFlag(SYSTEM_ID, FLAG);
}

export function registerFrenzy() {
    Hooks.on('renderChatMessageHTML', (message, html) => {
        html.querySelectorAll('button[data-frenzy-end]').forEach((b) => b.addEventListener('click', async () => {
            const actor = await fromUuid(b.dataset.frenzyEnd);
            if (!actor || !(game.user.isGM || actor.isOwner)) return;
            await endFrenzy(actor);
        }));
    });
    Hooks.on('deleteCombat', (combat) => frenzyCombatEnd(combat));
}
