/**
 * Interaction Attack, Analysis and Binaric Screech: the flow that connects the pure rules (rules/tactical/*) to Foundry.
 * Player side: choose -> (GM plausibility, if on) -> book the action ONCE -> roll -> ask the executor to apply.
 * Executor side (the active GM window only): checks again, writes the record on the combat ONCE per operation id, posts the chat card.
 * Nothing here is verified in a real Foundry session; see docs/tactical-actions.md.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { L, chat, localisedDialog, notify } from './texts.mjs';
import { isExecutor, runOnce, sendRequest, hasGM } from '../actions/gm-executor.mjs';
import { bookAction, previewAction } from '../combat/action-account.mjs';
import { pickTarget } from '../actions/target-picker.mjs';
import { tacticalById, tacticalByName } from '../rules/tactical/actions.mjs';
import { analysisOptions, interactionOptions, SUGGESTED_DIFFICULTY } from '../rules/tactical/skills.mjs';
import { degreesLine, ruleDegreesOf, tierOf } from '../rules/tactical/degrees.mjs';
import { compareTests } from '../rules/tactical/compare.mjs';
import { EFFECTS, effectsOfAction, newEffectRecord, targetFree, valueOf } from '../rules/tactical/effects.mjs';
import { change, stateOf } from './tactical-store.mjs';
import { plausibilityOn, tacticalOn, tacticalFor } from './tactical-settings.mjs';
import { applyFatigue } from '../combat/conditions.mjs';
import { startScreech, registerScreech, sweepFields, deadZoneFatigue } from './binaric-screech.mjs';

const DialogV2 = localisedDialog(foundry.applications.api.DialogV2);
const SOCKET = `system.${SYSTEM_ID}`;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const ID = () => foundry.utils.randomID(16);
const EFFECT_NAMES = { distract: 'Distract', hinder: 'Hinder', weakness: 'Weak Point', predict: 'Predict Attack', armour: 'Analyse Armour' };
const EFFECT_TEXT = {
    distract: 'Dodge and Parry of the marked enemy are worse by the level (−10 / −15 / −20) until your next turn begins.',
    hinder: 'Weapon Skill and Ballistic Skill attacks of the marked enemy are worse by the level (−10 / −15 / −20) until your next turn begins.',
    weakness: 'Weapon Skill and Ballistic Skill attacks of the recipients against the marked enemy are better by +10 / +15 / +20 until your next turn begins.',
    predict: 'Dodge and Parry of the recipients against attacks of the marked enemy are better by +10 / +15 / +20 until your next turn begins.',
    armour: 'Every hit of a recipient against the marked enemy has +1 / +2 / +3 flat penetration (not multiplied, no effect against armour bypass) until your next turn begins.',
};
const refOf = (combatant) => ({ combatantId: combatant.id, tokenUuid: combatant.token?.uuid ?? null });
const combatantOfToken = (combat, token) => combat.combatants.find((c) => c.token?.uuid === token?.uuid) ?? combat.combatants.find((c) => c.tokenId === token?.id);

/** A snapshot of the skills of the actor in the shape of rules/tactical/skills.mjs (no rule decision here) */
function snapshotOf(actor) {
    const skills = {};
    for (const [key, s] of Object.entries(actor.skills ?? {})) {
        const char = actor.getCharacteristicFuzzy?.(s.characteristic || s.characteristics?.[0]);
        const specs = {};
        for (const [k, sp] of Object.entries(s.specialities ?? {})) specs[k] = { label: sp.label, advance: Number(sp.advance) || 0, current: sp.current };
        skills[key] = { label: s.label, advance: Number(s.advance) || 0, current: s.current, charTotal: char?.total ?? 0, charBonus: char?.bonus ?? 0, unnatural: char?.unnatural ?? 0, specs };
    }
    return { skills };
}

/* ----------------------------- player side ------------------------------ */

const waiting = new Map();
/** Asks the GM window for the plausibility decision; resolves with { decision, modifier } or null (no answer) */
function askGm(payload) {
    return new Promise((resolve) => {
        const timer = setTimeout(() => { waiting.delete(payload.opId); resolve(null); }, 5 * 60 * 1000);
        waiting.set(payload.opId, (answer) => { clearTimeout(timer); resolve(answer); });
        if (isExecutor()) handleAsk(payload); else sendRequest({ type: 'tactical-ask', ...payload });
    });
}

export async function startTactical(actor, name) {
    if (name === 'Frenzy') return (await import('../combat/frenzy.mjs')).startFrenzy(actor);
    if (name === 'Flash of Insight') return (await import('../combat/probe-actions.mjs')).startFlashOfInsight(actor);
    if (name === 'Request Fear Test') return (await import('../combat/fear-request.mjs')).requestFearTest(actor);
    if (name === 'Cover-Up') return (await import('../combat/cover-up.mjs')).startCoverUp(actor);
    if (name === 'Stand Up') return (await import('../combat/stand-up.mjs')).startStandUp(actor);
    if (name === 'Rites of Banishment') return (await import('../combat/banishment.mjs')).startBanishment(actor);
    if (name === 'Inspire') return (await import('../combat/inspire.mjs')).startInspire(actor);
    if (name === 'Flagellant') return (await import('../combat/flagellant.mjs')).startFlagellant(actor);
    if (name === 'Assassin Strike') return (await import('../combat/probe-actions.mjs')).startAssassinStrike(actor);
    if (name === 'Fear Test') return (await import('../combat/probe-actions.mjs')).startFearTest(actor);
    if (name === 'Prosanguine') return (await import('../combat/talent-healing.mjs')).startProsanguine(actor);
    if (name === 'Never Die') return (await import('../combat/talent-healing.mjs')).startNeverDie(actor);
    if (name === 'Disarm') return (await import('../combat/disarm.mjs')).startDisarm(actor);
    if (name === 'Thunder Charge') return (await import('../combat/thunder-charge.mjs')).startThunderCharge(actor);
    if (name === 'Whirlwind of Death') return (await import('../combat/whirlwind.mjs')).startWhirlwind(actor);
    const action = tacticalByName(name);
    if (!action) return false;
    if (action.id === 'screech') return startScreech(actor);
    const combat = game.combat;
    const combatant = combat?.combatants.find((c) => c.actorId === actor.id && c.id === combat.combatant?.id);
    if (!tacticalOn(action.id)) return notify.warn(`${action.name} is switched off by the GM.`), false;
    if (!combat?.started || !combatant) return notify.warn(`${action.name} is only available on your turn in a running combat. Ask the GM if the situation needs an exception.`), false;
    if (!game.users.activeGM) return notify.warn('No GM is connected: the action cannot be executed.'), false;
    const check = previewAction(combatant, { name: action.name, cost: 1, subtypes: action.subtype, tactical: true });
    if (!check.ok) return notify.warn(check.problems.map((p) => p.text).join(' ')), false;
    return action.id === 'analysis' ? runAnalysis(actor, combat, combatant, action) : runInteraction(actor, combat, combatant, action);
}

async function chooseTarget(actor, combat, action) {
    const picked = await pickTarget({ title: action.name, exclude: actor });
    if (!picked) return null;
    const targetCombatant = combatantOfToken(combat, picked.token);
    if (!targetCombatant) return notify.warn('The target is not part of the combat.'), null;
    const free = targetFree(stateOf(combat).effects, refOf(targetCombatant));
    if (!free.ok) return notify.warn(`${targetCombatant.name} already carries ${EFFECT_NAMES[free.blockedBy.effect]}. One enemy can carry only one effect; Interaction Attack and Analysis against it are locked until it ends.`), null;
    return { picked, targetCombatant };
}

async function runAnalysis(actor, combat, combatant, action) {
    const infused = actor.items.some((i) => i.type === 'talent' && /^infused knowledge$/i.test(i.name));
    const options = analysisOptions(snapshotOf(actor), { infused });
    if (!options.length) return notify.warn('Analysis needs a learned skill: Forbidden Lore (Daemonology or Xenos), Scholastic Lore (Tactica Imperialis), Logic, Tech-Use, Medicae or Trade (Armourer).'), false;
    const t = await chooseTarget(actor, combat, action);
    if (!t) return false;
    const friends = combat.combatants.filter((c) => c.id !== t.targetCombatant.id && c.actor?.hasPlayerOwner);
    const form = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: `Analysis: ${t.targetCombatant.name}` },
        content: `<p>One Half Action (Attack and Concentration). One test; the GM names the difficulty. A success lets you choose one effect against <b>${esc(t.targetCombatant.name)}</b>.</p>
            <div class="form-group"><label>Skill</label><select name="skill">${options.map((o, i) => `<option value="${i}">${esc(o.label)} (${o.value}%)${o.extra ? ' — Infused Knowledge +1 degree' : ''}${o.derived ? ' — Known by Infused Knowledge' : ''} — ${esc(o.context)}</option>`).join('')}</select></div>
            <div class="form-group"><label>Effect on success</label><select name="effect">${effectsOfAction('analysis').map((e) => `<option value="${e}">${EFFECT_NAMES[e]}</option>`).join('')}</select></div>
            ${effectsOfAction('analysis').map((e) => `<p class="hint"><b>${EFFECT_NAMES[e]}:</b> ${esc(EFFECT_TEXT[e])}</p>`).join('')}
            <fieldset><legend>Recipients (stored as these combatants; you are included)</legend>${friends.map((c) => `<label><input type="checkbox" name="rec" value="${c.id}" checked> ${esc(c.name)}</label>`).join('<br>')}</fieldset>`,
        ok: { label: 'Continue', callback: (e, b) => ({ skill: Number(b.form.elements.skill.value), effect: b.form.elements.effect.value, recipients: [...b.form.querySelectorAll('input[name=rec]:checked')].map((x) => x.value) }) },
        rejectClose: false,
        modal: false,
    });
    if (!form) return false;
    const skill = options[form.skill];
    const recipients = [combatant, ...form.recipients.map((id) => combat.combatants.get(id))].filter(Boolean).filter((c, i, a) => a.indexOf(c) === i).map(refOf);
    const opId = ID();
    let difficulty = 0;
    if (plausibilityOn()) {
        const answer = await askGm({ opId, kind: 'analysis', userId: game.user.id, actorName: actor.name, targetName: t.targetCombatant.name, skill: skill.label, context: skill.context, effect: form.effect, difficulties: SUGGESTED_DIFFICULTY });
        if (!answer || answer.decision === 'refuse') return notify.warn(answer ? `The GM refused the Analysis${answer.reason ? `: ${answer.reason}` : ''}. No action was spent.` : 'The GM did not answer. No action was spent.'), false;
        difficulty = Number(answer.modifier) || 0;
    }
    const booked = await bookAction(combatant, { id: opId, name: action.name, cost: 1, subtypes: action.subtype, tactical: true }, combat);
    if (!booked.ok) return notify.warn(booked.problems.join(' ')), false;
    if (booked.replay) return false;
    const check = await actor.rollCheck(skill.value + difficulty);
    const d = ruleDegreesOf(check, { unnatural: skill.unnatural, extra: skill.extra });
    const tier = tierOf(d.rule);
    const lines = [`${skill.label} ${skill.value}${difficulty ? ` ${difficulty > 0 ? '+' : ''}${difficulty} (GM)` : ''} = ${skill.value + difficulty}; rolled ${check.roll.total}: ${check.success ? 'success' : 'failure'}.`];
    if (skill.unnatural) lines.push(`Unnatural characteristic (${skill.unnatural}): ${Math.ceil(skill.unnatural / 2)} extra degree(s) on a success.`);
    if (skill.extra) lines.push('Infused Knowledge: +1 rule degree.');
    if (check.success) lines.push(degreesLine(d, tier));
    if (!check.success || !tier) return post(actor, `${action.name} failed`, [...lines, 'The Half Action is spent. No effect.']), true;
    const payload = { type: 'tactical-apply', opId: `${opId}-apply`, userId: game.user.id, action: 'analysis', effect: form.effect, tier, source: refOf(combatant), target: refOf(t.targetCombatant), recipients, lines, actorName: actor.name };
    return send(payload);
}

async function runInteraction(actor, combat, combatant, action) {
    const options = interactionOptions(snapshotOf(actor));
    if (!options.length) return notify.warn('Interaction Attack needs a learned skill: Charm, Deceive, Intimidate, Command, Tech-Use or Sleight of Hand.'), false;
    const t = await chooseTarget(actor, combat, action);
    if (!t) return false;
    const form = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: `Interaction Attack: ${t.targetCombatant.name}` },
        content: `<p>One Half Action (Attack and Concentration). Your test is compared with the answer of <b>${esc(t.targetCombatant.name)}</b> (Core Rulebook p. 24). On a win you choose one effect; its level is your net degrees.</p>
            <div class="form-group"><label>Skill</label><select name="skill">${options.map((o, i) => `<option value="${i}">${esc(o.label)} (${o.value}%) — answered by ${esc(o.counter.char ?? o.counter.skill)} — ${esc(o.context)}</option>`).join('')}</select></div>
            <div class="form-group"><label>Effect on a win</label><select name="effect">${effectsOfAction('interaction').map((e) => `<option value="${e}">${EFFECT_NAMES[e]}</option>`).join('')}</select></div>
            ${effectsOfAction('interaction').map((e) => `<p class="hint"><b>${EFFECT_NAMES[e]}:</b> ${esc(EFFECT_TEXT[e])}</p>`).join('')}`,
        ok: { label: 'Continue', callback: (e, b) => ({ skill: Number(b.form.elements.skill.value), effect: b.form.elements.effect.value }) },
        rejectClose: false,
        modal: false,
    });
    if (!form) return false;
    const skill = options[form.skill];
    const opId = ID();
    let modifier = 0;
    let reason = '';
    if (plausibilityOn() || skill.needsReason) {
        const answer = await askGm({ opId, kind: 'interaction', userId: game.user.id, actorName: actor.name, targetName: t.targetCombatant.name, skill: skill.label, context: skill.context, effect: form.effect, counter: skill.counter, difficulties: [] });
        if (!answer || answer.decision === 'refuse') return notify.warn(answer ? `The GM refused the Interaction Attack${answer.reason ? `: ${answer.reason}` : ''}. No action was spent.` : 'The GM did not answer. No action was spent.'), false;
        modifier = Number(answer.modifier) || 0;
        reason = answer.reason ?? '';
    }
    const booked = await bookAction(combatant, { id: opId, name: action.name, cost: 1, subtypes: action.subtype, tactical: true }, combat);
    if (!booked.ok) return notify.warn(booked.problems.join(' ')), false;
    if (booked.replay) return false;
    const check = await actor.rollCheck(skill.value + modifier);
    const d = ruleDegreesOf(check, { unnatural: skill.unnatural, extra: skill.extra });
    const lines = [`${skill.label} ${skill.value}${modifier ? ` ${modifier > 0 ? '+' : ''}${modifier} (GM)` : ''}; rolled ${check.roll.total}: ${check.success ? 'success' : 'failure'}.`];
    if (check.success) lines.push(degreesLine(d, tierOf(d.rule)));
    return send({ type: 'tactical-apply', opId: `${opId}-apply`, userId: game.user.id, action: 'interaction', effect: form.effect, source: refOf(combatant), target: refOf(t.targetCombatant), skill: { key: skill.key, label: skill.label, counter: skill.counter }, attacker: { success: check.success, rule: d.rule, bonus: skill.charBonus, roll: check.roll.total }, counterModifier: modifier ? 0 : 0, lines, reason, actorName: actor.name });
}

const post = (actor, title, lines) => chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>${esc(title)}</h3>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` });
const send = async (payload) => {
    if (isExecutor()) return (await runOnce({ id: payload.opId, kind: payload.type, label: payload.action }, () => apply(payload)), true);
    if (!hasGM()) return notify.warn('No GM is connected.'), false;
    await sendRequest(payload);
    return true;
};

/* ----------------------------- executor side ----------------------------- */

/** The GM sees the request and answers: Allow (default), Adjust (a difficulty / modifier) or Refuse. The answer goes back to the asking user only. */
async function handleAsk(p) {
    const body = `<p><b>${esc(p.actorName)}</b> uses ${p.kind === 'analysis' ? 'Analysis' : 'Interaction Attack'} against <b>${esc(p.targetName)}</b>.</p><p>${esc(p.skill)} — ${esc(p.context)}. Effect on success: ${esc(EFFECT_NAMES[p.effect])}.</p>
        ${p.kind === 'analysis' ? `<div class="form-group"><label>Difficulty</label><select name="mod">${p.difficulties.map((d) => `<option value="${d.value}" ${d.value === 0 ? 'selected' : ''}>${d.value >= 0 ? '+' : ''}${d.value} ${esc(d.label)}</option>`).join('')}</select></div>`
            : `<p>Answered by: ${esc(p.counter?.char ?? p.counter?.skill ?? 'GM decides')}${p.counter?.orSl ? ' (or set by the GM)' : ''}.</p><div class="form-group"><label>Modifier to the attacker's test</label><input type="number" name="mod" value="0"></div>`}
        <div class="form-group"><label>Reason (shown to the player)</label><input type="text" name="reason"></div>`;
    const answer = await DialogV2.wait({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'Tactical action: request' },
        content: body,
        buttons: [
            { action: 'allow', label: 'Allow', default: true, callback: (e, b) => ({ decision: 'allow', modifier: 0, reason: b.form.elements.reason.value }) },
            { action: 'adjust', label: 'Adjust', callback: (e, b) => ({ decision: 'adjust', modifier: Number(b.form.elements.mod.value) || 0, reason: b.form.elements.reason.value }) },
            { action: 'refuse', label: 'Refuse', callback: (e, b) => ({ decision: 'refuse', modifier: 0, reason: b.form.elements.reason.value }) },
        ],
        rejectClose: false,
        modal: false,
    }).catch(() => null);
    const reply = { type: 'tactical-answer', opId: p.opId, userId: p.userId, ...(answer ?? { decision: 'refuse', reason: 'no decision' }) };
    if (p.userId === game.user.id) waiting.get(p.opId)?.(reply); else game.socket.emit(SOCKET, reply);
}

/** Writes the effect once, checks everything again on the executor side */
async function apply(p) {
    const combat = game.combat;
    const source = combat?.combatants.get(p.source.combatantId);
    const target = combat?.combatants.get(p.target.combatantId);
    if (!combat?.started || !source || !target) return;
    const lines = [...(p.lines ?? [])];
    let effect = p.effect;
    let tier = p.tier;
    if (p.action === 'interaction') {
        const answerer = target.actor;
        const counter = p.skill.counter;
        let value = 0;
        let bonus = 0;
        if (counter.char) { const c = answerer?.getCharacteristicFuzzy?.(counter.char); value = c?.total ?? 0; bonus = c?.bonus ?? 0; }
        else { const s = answerer?.skills?.[counter.skill]; value = s?.current ?? 0; bonus = answerer?.skillBonus?.(s) ?? 0; }
        const key = counter.char ? Object.keys(answerer?.characteristics ?? {}).find((k) => k.toLowerCase() === String(counter.char).toLowerCase()) : null;
        const check = await answerer.rollCheck(value, { unnaturalKey: key ?? (counter.skill ? Object.entries(answerer?.characteristics ?? {}).find(([, c]) => c.short?.toLowerCase() === String(answerer.skills?.[counter.skill]?.characteristic || answerer.skills?.[counter.skill]?.characteristics?.[0]).toLowerCase())?.[0] : null) });
        const d = ruleDegreesOf(check, { unnatural: 0 });
        lines.push(`${target.name} answers with ${counter.char ?? counter.skill} ${value}; rolled ${check.roll.total}: ${check.success ? 'success' : 'failure'}${check.success ? `, rule degrees ${d.rule}` : ''}.`);
        let result = compareTests(p.attacker, { success: check.success, rule: d.rule, bonus, roll: check.roll.total });
        if (result.needsGm) {
            const pick = await DialogV2.wait({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Comparison undecided' }, content: `<p>Both failed or everything is equal (${esc(result.reason)}). Core Rulebook p. 24: the GM decides.</p>`, buttons: [{ action: 'draw', label: 'Draw (no effect)', default: true }, { action: 'repeat', label: 'Repeat both (no second action)' }], rejectClose: false, modal: false }).catch(() => 'draw');
            lines.push(pick === 'repeat' ? 'The GM orders a repeat of both tests; it costs no second action. Use the same action again from the sheet after the GM resolved it.' : 'Draw: no effect.');
            return post(source.actor, 'Interaction Attack', lines), void 0;
        }
        if (result.winner !== 'a') return post(source.actor, 'Interaction Attack: lost', [...lines, `${target.name} wins the comparison. No effect.`]), void 0;
        tier = tierOf(result.net);
        lines.push(`Won: net rule degrees ${result.net} (the winner's degrees minus those of a successful loser; at least 1) → level ${tier}.`);
    }
    let ok = false;
    await change((state) => {
        if (!targetFree(state.effects, { combatantId: target.id, tokenUuid: target.token?.uuid }).ok) return state;
        state.effects.push(newEffectRecord({ id: ID(), opId: p.opId, combatUuid: combat.uuid, effect, tier, source: p.source, target: p.target, recipients: p.recipients, round: combat.round, turn: combat.turn }));
        state.ops[p.opId] = { at: Date.now(), effect };
        ok = true;
        return state;
    }, combat);
    if (!ok) return post(source.actor, EFFECT_NAMES[effect], [...lines, `${target.name} already carries an effect. Nothing was applied.`]), void 0;
    const v = valueOf(effect, tier);
    lines.push(`${EFFECT_NAMES[effect]}, level ${tier}: ${EFFECTS[effect].kind === 'penetration' ? `+${Math.abs(v)} penetration` : `${v > 0 ? '+' : ''}${v}`}. ${EFFECT_TEXT[effect]}`);
    if (p.recipients?.length) lines.push(`Recipients: ${p.recipients.map((r) => combat.combatants.get(r.combatantId)?.name).filter(Boolean).join(', ')}.`);
    await post(source.actor, EFFECT_NAMES[effect], lines);
}

/* ------------------------------ expiry ------------------------------ */

/** Called when a turn starts (the active GM window): effects whose SOURCE starts a later turn, or whose source/target left, end */
import { endsAt } from '../rules/tactical/effects.mjs';
export async function sweepTactical(combat) {
    if (!combat?.started || !game.users.activeGM || game.user !== game.users.activeGM) return;
    const started = { combatantId: combat.combatant?.id, round: combat.round };
    const present = new Set(combat.combatants.map((c) => c.id));
    const ended = [];
    await change((state) => {
        state.effects = state.effects.filter((e) => {
            const why = endsAt(e, started, present);
            if (why) ended.push({ e, why });
            return !why;
        });
        return state;
    }, combat);
    await (await import('../combat/frenzy.mjs')).frenzyTurnStart(combat);
    await (await import('../combat/warp-lock.mjs')).warpLockTurnStart(combat);
    await sweepFields(combat);
    await deadZoneFatigue(combat, applyFatigue);
    for (const { e, why } of ended) {
        const src = combat.combatants.get(e.sourceCombatantId);
        const tgt = combat.combatants.get(e.targetCombatantId);
        await chat({ content: `<div class="dh-ui dh-card"><p>${esc(EFFECT_NAMES[e.effect])} on ${esc(tgt?.name ?? 'a removed combatant')} ends (${why === 'expired' ? `the next turn of ${esc(src?.name ?? 'its source')} begins` : 'a participant left the combat'}).</p></div>` });
    }
}

export function registerTactical() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'tactical-answer' && data.userId === game.user.id) waiting.get(data.opId)?.(data);
        if (!isExecutor()) return;
        if (data?.type === 'tactical-ask') handleAsk(data);
        if (data?.type === 'tactical-apply') runOnce({ id: data.opId, kind: data.type, label: data.action }, () => apply(data));
    });
    registerScreech({ isExecutor, runOnce });
    import('../combat/frenzy.mjs').then((m) => m.registerFrenzy());
    import('../combat/talent-healing.mjs').then((m) => m.registerNeverDie());
    import('../combat/flagellant.mjs').then((m) => m.registerFlagellant());
    import('../combat/inspire.mjs').then((m) => m.registerInspire());
    import('../combat/banishment.mjs').then((m) => m.registerBanishment());
    import('../combat/corruption.mjs').then((m) => m.registerCorruption());
    import('../combat/warp-instability.mjs').then((m) => m.registerWarpInstability());
    import('../combat/force-weapon.mjs').then((m) => m.registerForceWeapon());
    import('../combat/fear-request.mjs').then((m) => m.registerFearRequest());
    import('../combat/cover-up.mjs').then((m) => m.registerCoverUp());
    import('../ui/subtlety-panel.mjs').then((m) => m.registerSubtlety());
}
export { tacticalFor, tacticalById };
