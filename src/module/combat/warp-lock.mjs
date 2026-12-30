/**
 * Warp Lock in the game (rules/tactical/warp-lock.mjs). On the card of a Psychic Phenomenon the character with the talent gets a second button next to the roll:
 * it annuls the phenomenon (and so any Perils of the Warp that would follow), costs 1d5 direct Energy damage to the head, and locks Focus Power and sustaining
 * until the start of the next own turn. Sustained powers that are running are LISTED for the GM to check; nothing is resumed or ended automatically.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { lockActive, lockEnds, mayUse } from '../rules/tactical/warp-lock.mjs';
import { applyDirectDamage } from './conditions.mjs';
import { chat, localisedDialog, notify } from '../tactical/texts.mjs';

const USED = 'warpLockSession';
const LOCK = 'warpLock';
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
export const hasWarpLock = (actor) => [...(actor?.items ?? [])].some((i) => i.type === 'talent' && /^warp lock$/i.test(i.name));
export const sessionNumber = () => Math.max(1, Math.floor(Number(game.settings.get(SYSTEM_ID, 'game-session')) || 1));
const combatantOf = (actor) => game.combat?.combatants.find((c) => c.actorId === actor?.id) ?? null;

export function registerWarpLockSetting() {
    game.settings.register(SYSTEM_ID, 'game-session', { name: 'Game session number (Warp Lock)', hint: 'Warp Lock may be used once per game session. Raise this number at the start of every new session; only the GM can.', scope: 'world', config: true, restricted: true, type: Number, default: 1 });
}

/** Is the character's Focus Power / sustaining locked (Warp Lock was used and its next turn has not started)? */
export function powersLocked(actor, combat = game.combat) {
    const c = combatantOf(actor);
    const flag = c?.getFlag(SYSTEM_ID, LOCK);
    return !!combat?.started && !!flag && lockActive({ flagRound: flag.round, round: combat.round });
}

/** Turn start of a combatant: the lock ends (called by the GM window) */
export async function warpLockTurnStart(combat) {
    const c = combat?.combatant;
    const flag = c?.getFlag(SYSTEM_ID, LOCK);
    if (!flag || game.user !== game.users.activeGM) return;
    if (lockEnds({ flagRound: flag.round, round: combat.round })) {
        await c.unsetFlag(SYSTEM_ID, LOCK);
        await chat({ speaker: ChatMessage.getSpeaker({ actor: c.actor }), content: `<div class="dh-ui dh-card"><p>${esc(`${c.actor.name}: the Warp Lock ends. Focus Power and sustaining are possible again; check which powers are still running.`)}</p></div>` });
    }
}

async function useWarpLock(actor, message, button) {
    const may = mayUse({ usedSession: actor.getFlag(SYSTEM_ID, USED) ?? null, session: sessionNumber() });
    if (!may.ok) return notify.warn(may.reason);
    const sure = await localisedDialog(foundry.applications.api.DialogV2).confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Warp Lock' }, content: `<p>${esc('Annul this Psychic Phenomenon (a Perils of the Warp result included)? It costs 1d5 Energy damage to the head that ignores armour and Toughness Bonus, and until the start of your next turn you can neither use Focus Power nor sustain other powers. Once per game session.')}</p>`, rejectClose: false, modal: false });
    if (sure !== true) return;
    if (message.getFlag(SYSTEM_ID, 'phenomenaDone')) return;
    // marked first: a double click or a second window cannot spend it twice
    await actor.setFlag(SYSTEM_ID, USED, sessionNumber());
    await message.setFlag(SYSTEM_ID, 'phenomenaDone', true);
    button.disabled = true;
    const roll = await new Roll('1d5').evaluate();
    await applyDirectDamage(actor, { damage: roll.total });
    const c = combatantOf(actor);
    let lockLine = 'Outside a combat the lock cannot be tracked: do not use Focus Power or sustain powers until your next turn.';
    if (c && game.combat?.started) {
        await c.setFlag(SYSTEM_ID, LOCK, { round: game.combat.round });
        lockLine = 'Focus Power and sustaining are blocked until the start of your next turn.';
    }
    const running = actor.items.filter((i) => i.type === 'psychicPower' && (i.getFlag(SYSTEM_ID, 'sustainedActive'))).map((i) => i.name);
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Warp Lock</h3><p>${esc(`${actor.name} holds the Warp shut: the Psychic Phenomenon is annulled. 1d5 = ${roll.total} Energy damage to the head (ignores armour and Toughness Bonus).`)}</p><p>${esc(lockLine)}</p>${running.length ? `<p>${esc(`Running sustained powers (the GM checks them, nothing is resumed or ended automatically): ${running.join(', ')}.`)}</p>` : ''}</div>` });
}

/** Called for every rendered chat message: adds the Warp Lock button beside the Phenomena button */
export function bindWarpLock(message, html) {
    html.querySelectorAll('[data-warp-phenomena]').forEach(async (phen) => {
        if (message.getFlag(SYSTEM_ID, 'phenomenaDone') || phen.dataset.warpLockAdded) return;
        const actor = (phen.dataset.warpActor ? await fromUuid(phen.dataset.warpActor) : null) ?? ChatMessage.getSpeakerActor(message.speaker);
        if (!actor || !hasWarpLock(actor) || !(actor.isOwner || game.user.isGM)) return;
        phen.dataset.warpLockAdded = '1';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'dh-btn';
        b.textContent = game.i18n.lang === 'de' ? 'Warp Lock (Phänomen annullieren)' : 'Warp Lock (annul the phenomenon)';
        b.addEventListener('click', (ev) => { ev.preventDefault(); useWarpLock(actor, message, b); });
        phen.after(b);
    });
}
