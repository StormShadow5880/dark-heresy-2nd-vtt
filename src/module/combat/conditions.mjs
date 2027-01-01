/**
 * Conditions on a character (Burning, Bleeding, Stunned, Unconscious) as Active Effects with a flag { id, source, end }, see rules/conditions.mjs.
 * The GM client does everything that changes the combat (turn start duties, claims, rolls for others); players ask the GM through the socket.
 * Duties are claimed once per round and character in a flag of the combat, so a turn that is entered twice, two clients or a double click
 * do not apply anything twice.
 */
import { conditionResist } from '../rules/rule-gaps.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from '../actions/gm-executor.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { CONDITION_IDS, STATUS_OF, conditionIdOf, expiredByTime, newCondition } from '../rules/conditions.mjs';
import { conditionsOf } from './condition-list.mjs';
import { claimStore, tryEndFlow, turnStartFlow } from './condition-flows.mjs';
import { guardAction } from './action-account.mjs';
import { tr } from '../i18n.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
const CLAIMS = 'conditionClaims';
const ICONS = { burning: 'icons/svg/fire.svg', bleeding: 'icons/svg/blood.svg', stunned: 'icons/svg/daze.svg', unconscious: 'icons/svg/unconscious.svg', prone: 'icons/svg/falling.svg' };
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const isActiveGM = () => isExecutor();
const label = (id) => tr(`DH2.Conditions.Label.${id}`);
const worldTime = () => (Number.isFinite(game.time?.worldTime) ? game.time.worldTime : null);

const chat = (actor, title, lines) =>
    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(title)}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>`,
    });

/** Adds a condition. Several Bleedings do not add up. Returns { ok, effect?, error? } */
export async function addCondition(actor, { id, source, end }) {
    const made = newCondition({ id, source, end, now: { worldTime: worldTime() } });
    if (!made.ok) return made;
    if (id === 'bleeding' && conditionsOf(actor).some((c) => c.id === 'bleeding')) return { ok: false, error: 'stacks' };
    // Stimm: the user cannot be Stunned while it lasts (rules/drug-rules.mjs)
    if (id === 'stunned' && actor.drugMods?.stunImmune) return { ok: false, error: 'immune' };
    const [effect] = await actor.createEmbeddedDocuments('ActiveEffect', [{
        name: label(id),
        img: ICONS[id],
        statuses: [STATUS_OF[id]],
        description: tr(`DH2.Conditions.Hint.${id}`),
        flags: { [SYSTEM_ID]: { condition: made.flag } },
    }]);
    // Iron Jaw: a free Challenging (+0) Toughness test against Stunning; a success and the stun is gone at once (Prone is separate)
    if (id === 'stunned') {
        const resist = conditionResist({ talents: talentsOf(actor.items), kind: 'stun' });
        if (resist) {
            try {
                const target = Number(actor.characteristics?.[resist.characteristic]?.total) + resist.modifier;
                const check = await actor.rollCheck(target);
                await chat(actor, `${resist.talent}: ${actor.name}`, [`Toughness ${check.roll.total} against ${target}: ${check.success ? 'the stun does not take hold.' : 'the stun stays.'}`]);
                if (check.success) await effect.delete();
            } catch (error) {
                console.error('Dark Heresy 2e | Iron Jaw', error);
            }
        }
    }
    return { ok: true, effect };
}

/* ------------------------------ claims ------------------------------ */

function claimsOf(combat, round) {
    return claimStore({
        round,
        get: () => combat.getFlag(SYSTEM_ID, CLAIMS) ?? {},
        set: (claims) => combat.update({ [`flags.${SYSTEM_ID}.${CLAIMS}`]: claims }),
    });
}

/* ------------------------------ turn start ------------------------------ */

let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | conditions', e)));

async function applyHit(actor, hit, { ignoreArmour = false } = {}) {
    const { AssignDamageData } = await import('../rolls/assign-damage-data.mjs');
    const { Hit } = await import('../rolls/damage-data.mjs');
    const data = new AssignDamageData();
    data.actor = actor;
    data.ignoreArmour = ignoreArmour;
    const h = new Hit();
    Object.assign(h, { location: hit.location, totalDamage: hit.damage, totalPenetration: 0, totalFatigue: hit.fatigue, damageType: hit.damageType });
    data.hit = h;
    await data.update();
    await data.finalize();
    await data.performActionAndSendToChat();
}

/** Damage that ignores armour AND Toughness Bonus (direct damage, e.g. the price of Warp Lock), as the normal damage card with Undo */
export async function applyDirectDamage(actor, { damage, location = 'Head', damageType = 'Energy' }) {
    const { AssignDamageData } = await import('../rolls/assign-damage-data.mjs');
    const { Hit } = await import('../rolls/damage-data.mjs');
    const data = new AssignDamageData();
    data.actor = actor;
    const h = new Hit();
    Object.assign(h, { location, totalDamage: 0, directDamage: damage, totalPenetration: 0, totalFatigue: 0, damageType });
    data.hit = h;
    await data.update();
    await data.finalize();
    await data.performActionAndSendToChat();
}

/** Fatigue as a hit (the normal damage card with Undo) */
export const applyFatigue = (actor, n) => applyHit(actor, { damage: 0, fatigue: n, location: 'Body', damageType: 'Impact' });

/** GM client: the duties at the start of the turn of the combatant who is up now */
export function processTurnStart(combat) {
    if (!combat?.started || !isActiveGM()) return;
    return enqueue(async () => {
        const combatant = combat.combatant;
        const actor = combatant?.actor;
        if (!actor) return;
        const conditions = conditionsOf(actor);
        if (!conditions.length) return;
        const store = claimsOf(combat, combat.round);
        const name = actor.name;
        await turnStartFlow({
            conditions,
            takeClaim: (kind) => store.take(kind, combatant.id),
            bleed: async () => {
                // Die Hard: a Challenging (+0) Willpower test against the Fatigue of Blood Loss (rules/rule-gaps.mjs)
                const resist = conditionResist({ talents: talentsOf(actor.items), kind: 'bleed' });
                if (resist) {
                    const wp = Number(actor.characteristics?.[resist.characteristic]?.total) + resist.modifier;
                    const check = await actor.rollCheck(wp);
                    await chat(actor, `${resist.talent}: ${name}`, [`Willpower ${check.roll.total} against ${wp}: ${check.success ? 'the Blood Loss costs no Fatigue this time (the bleeding goes on).' : 'the Blood Loss takes its Fatigue.'}`]);
                    if (check.success) return;
                }
                await chat(actor, tr('DH2.Conditions.Turn.BleedTitle', { name }), [tr('DH2.Conditions.Turn.BleedLine')]);
                await applyHit(actor, { damage: 0, fatigue: 1, location: 'Body', damageType: 'Energy' });
            },
            burn: async () => {
                const check = await actor.rollCheck(Number(actor.characteristics?.willpower?.total));
                const die = new Roll('1d10', {});
                await die.evaluate();
                await chat(actor, tr('DH2.Conditions.Turn.BurnTitle', { name }), [
                    tr('DH2.Conditions.Turn.BurnLine', {
                        roll: check.roll.total, target: check.target, damage: die.total,
                        result: tr(check.success ? 'DH2.Conditions.Turn.BurnSuccess' : 'DH2.Conditions.Turn.BurnFail'),
                    }),
                ]);
                // fire damage ignores armour, not the Toughness Bonus; the body unless stated otherwise
                await applyHit(actor, { damage: die.total, fatigue: 1, location: 'Body', damageType: 'Energy' }, { ignoreArmour: true });
            },
            loseTurn: async ({ lost }) => {
                if (!lost) return;
                const stuns = conditionsOf(actor).filter((c) => c.id === 'stunned');
                const left = Math.max(0, ...stuns.map((c) => c.flag?.end?.remaining ?? 0));
                await chat(actor, tr('DH2.Conditions.Turn.StunTitle', { name }), [
                    tr('DH2.Conditions.Turn.StunLost', { left }),
                    stuns.length === 0 ? tr('DH2.Conditions.Turn.StunEnded') : tr('DH2.Conditions.Turn.StunNote', { name }),
                ]);
            },
            updateEffect: (effectId, flag) => actor.effects.get(effectId)?.update({ [`flags.${SYSTEM_ID}.condition`]: flag }),
            removeEffect: (effectId) => actor.effects.get(effectId)?.delete(),
        });
    });
}

/* ------------------------------ treat / extinguish ------------------------------ */

async function resolveActor(uuid) {
    const doc = await fromUuid(uuid);
    return doc?.actor ?? doc ?? null;
}

/** GM client: one try at ending Bleeding (Medicae -10, free action) or Burning (Agility -20, full action) */
async function runTry({ kind, actorUuid, treaterUuid, userId }) {
    const actor = await resolveActor(actorUuid);
    const treater = (kind === 'treat' && treaterUuid ? await resolveActor(treaterUuid) : null) ?? actor;
    const user = game.users.get(userId);
    if (!actor || !treater) return;
    if (!user?.isGM && !treater.testUserPermission(user, 'OWNER') && !actor.testUserPermission(user, 'OWNER')) return ui.notifications.warn(tr('DH2.Conditions.Try.None'));
    const combat = game.combat?.started ? game.combat : null;
    return tryEndFlow({
        key: `${kind}:${actor.uuid}`,
        kind,
        actorName: treater.name,
        conditions: conditionsOf(actor),
        round: combat ? combat.round : null,
        subject: actor.uuid,
        store: combat ? claimsOf(combat, combat.round) : { peek: () => false, take: async () => true },
        charge: (name) => guardAction(actor, { name, cost: 2 }),
        target: () => (kind === 'treat' ? Number(treater.skills?.medicae?.current) - 10 : Number(actor.characteristics?.agility?.total) - 20),
        roll: async (target) => {
            const check = await treater.rollCheck(target);
            return { success: check.success, total: check.roll.total };
        },
        endAll: (id) => actor.deleteEmbeddedDocuments('ActiveEffect', conditionsOf(actor).filter((c) => c.id === id).map((c) => c.effectId)),
        tell: (title, lines) => chat(actor, title, lines),
        warn: (text) => ui.notifications.warn(text),
    });
}

const shared = (data) => enqueue(() => runOnce({ id: data.opId, kind: 'condition-try', label: data.kind }, () => runTry(data)));

/** Any client: asks the GM to do it (the GM does it at once) */
export function requestTry(kind, actor, treater = null) {
    const data = { type: 'condition-try', kind, actorUuid: actor.uuid, treaterUuid: treater?.uuid ?? null, userId: game.user.id, opId: foundry.utils.randomID(16) };
    if (isActiveGM()) return shared(data);
    if (!hasGM()) return ui.notifications.warn('No GM is here to oversee this.');
    return sendRequest(data);
}

/* ------------------------------ clock, GM corrections ------------------------------ */

/** GM client: conditions on the game clock that are over end (e.g. Unconscious) */
export function expireByClock() {
    if (!isActiveGM()) return;
    return enqueue(async () => {
        const now = worldTime();
        const holders = [...game.actors.contents, ...game.scenes.contents.flatMap((s) => s.tokens.filter((t) => !t.actorLink && t.actor).map((t) => t.actor))];
        for (const actor of holders) {
            for (const c of conditionsOf(actor)) {
                if (!expiredByTime(c.flag, now)) continue;
                await actor.effects.get(c.effectId)?.delete();
                await chat(actor, label(c.id), [tr('DH2.Conditions.Expired', { name: actor.name, label: label(c.id) })]);
            }
        }
    });
}

export function registerConditions() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type !== 'condition-try' || !isActiveGM()) return;
        shared(data);
    });
    Hooks.on('updateWorldTime', () => expireByClock());
}

/** One time: effects that were typed by hand with an English name get the stable id */
export async function stampConditionIds() {
    if (!isActiveGM() || game.settings.get(SYSTEM_ID, 'conditionIdsStamped')) return 0;
    let n = 0;
    const holders = [...game.actors.contents, ...game.scenes.contents.flatMap((s) => s.tokens.filter((t) => !t.actorLink && t.actor).map((t) => t.actor))];
    for (const actor of holders) {
        for (const effect of actor.effects) {
            if (effect.getFlag(SYSTEM_ID, 'condition')) continue;
            const id = conditionIdOf({ statuses: [...(effect.statuses ?? [])], name: effect.name });
            if (!id) continue;
            const made = newCondition({ id, source: { kind: 'manual' }, now: { worldTime: worldTime() } });
            if (made.ok) {
                await effect.update({ [`flags.${SYSTEM_ID}.condition`]: made.flag });
                n++;
            }
        }
    }
    await game.settings.set(SYSTEM_ID, 'conditionIdsStamped', true);
    return n;
}

export { CONDITION_IDS, conditionsOf };
