/**
 * One opposed test as one exchange on one chat card (pure rules; the Foundry side is actions/opposed-exchange.mjs).
 *
 * The exchange is plain data (stored in a flag of the chat message) and every change is a pure function that returns a new exchange:
 *   initiator rolls and confirms -> opponent rolls and confirms -> evaluation -> (GM decision when needed) -> done.
 * Fate rerolls append a new roll; earlier rolls stay in the list (superseded), the last roll of the current round is the valid one.
 * Rule variants (stored when the exchange starts): 'dh2' = the general opposed test of the DH2 core rules, p. 24 (order in
 * rules/psychic-opposed.mjs), 'action' = the existing rule of an action (Feint, Knock Down): the attacker wins when his test succeeds and
 * the opponent does not succeed with at least as many degrees. The optional opposed melee mode is NOT part of this (own card).
 */
import { psychicOpposedWinner, reasonText } from './psychic-opposed.mjs';

import { canTalentReroll } from './reroll-offers.mjs';
export const SIDES = ['initiator', 'opponent'];
export const TIMEOUT = Object.freeze({ roll: 90000, confirm: 30000 });
export const VARIANT_TEXT = Object.freeze({ dh2: 'DH2 core rules, opposed test (p. 24)', action: 'Rule of the action (target wins ties)' });
const other = (side) => (side === 'initiator' ? 'opponent' : 'initiator');

/** A side. `check` (optional) is a roll that was made already (the test of the power, the feint): it is shown at once and confirmed. */
export function makeSide({ uuid, name, label, target, bonus = 0, modifiers = [], check = null, unnaturalKey = null, talentReroll = null }) {
    const side = { unnaturalKey, uuid, name, label, target: Number(target) || 0, bonus: Number(bonus) || 0, modifiers: [...modifiers], rolls: [], confirmed: false, preset: false };
    // a talent that allows one free re-roll of a failed roll (Strong Minded): { label }
    if (talentReroll) side.talentReroll = { label: String(talentReroll.label ?? 'Talent'), used: false };
    if (check) {
        side.rolls.push(rollRecord(check, { round: 1, source: 'preset', target: side.target }));
        side.confirmed = true;
        side.preset = true;
    }
    return side;
}

/** The part of a rollCheck result that is kept */
export function rollRecord(check, { round = 1, source = 'roll', target = null } = {}) {
    const total = check.total ?? check.roll?.total;
    return {
        round,
        source,
        total: Number(total),
        target: Number(target ?? check.target ?? 0),
        success: !!check.success,
        dos: Number(check.dos) || 0,
        dof: Number(check.dof) || 0,
        ruleDos: Number(check.ruleDos) || 0,
        ruleDof: Number(check.ruleDof) || 0,
        json: check.json ?? check.roll?.toJSON?.() ?? null,
    };
}

export function createExchange({ id, kind, title, subtitle = '', variant = 'dh2', initiator, opponent, consequence = null, now = 0 }) {
    return {
        id, kind, title, subtitle,
        variant: variant === 'action' ? 'action' : 'dh2',
        round: 1,
        rev: 0,
        updatedAt: now,
        sides: { initiator: makeSide(initiator), opponent: makeSide(opponent) },
        gm: null,
        consequence: consequence ? { win: consequence.win ?? '', lose: consequence.lose ?? '', pending: true, applied: false } : null,
    };
}

export const validRoll = (ex, side) => [...ex.sides[side].rolls].reverse().find((r) => r.round === ex.round) ?? null;

/** Result of the comparison by the rule variant stored in the exchange */
export function evaluate(ex) {
    if (ex.gm?.decision === 'winner') return { winner: ex.gm.winner, reason: 'gm', decidedBy: 'The GM has ruled.' };
    const a = validRoll(ex, 'initiator');
    const d = validRoll(ex, 'opponent');
    if (!a || !d) return { winner: null, reason: null };
    if (ex.variant === 'action') {
        const win = a.success && !(d.success && d.dos >= a.dos);
        return { winner: win ? 'initiator' : 'opponent', reason: 'action', decidedBy: win ? 'The deed succeeded and nobody matched it.' : a.success ? 'The opponent matched it, and the tie goes to them.' : 'The deed failed.' };
    }
    const v = psychicOpposedWinner(
        { success: a.success, degrees: a.ruleDos, bonus: ex.sides.initiator.bonus, roll: a.total },
        { success: d.success, degrees: d.ruleDos, bonus: ex.sides.opponent.bonus, roll: d.total },
    );
    return { winner: v.winner === 'attacker' ? 'initiator' : v.winner === 'defender' ? 'opponent' : 'none', reason: v.reason, decidedBy: reasonText(v.reason) };
}

/** 'awaiting-roll' | 'awaiting-decision' | 'awaiting-gm' | 'done' | 'void' */
export function statusOf(ex) {
    if (ex.gm?.decision === 'void') return 'void';
    if (!validRoll(ex, 'initiator') || !validRoll(ex, 'opponent')) return 'awaiting-roll';
    if (!ex.sides.initiator.confirmed || !ex.sides.opponent.confirmed) return 'awaiting-decision';
    return evaluate(ex).winner === 'none' ? 'awaiting-gm' : 'done';
}
export const isFinal = (ex) => ['done', 'void'].includes(statusOf(ex));

/** Who has to act next: { side, what: 'roll'|'confirm' } or null */
export function nextStep(ex) {
    for (const side of SIDES) {
        if (!validRoll(ex, side)) return side === 'opponent' && !ex.sides.initiator.confirmed ? null : { side, what: 'roll' };
        if (!ex.sides[side].confirmed) return { side, what: 'confirm' };
    }
    return null;
}

/** The GM options when the exchange has no winner: nothing is decided silently */
export function gmOptions(ex) {
    if (statusOf(ex) !== 'awaiting-gm') return [];
    const options = [{ id: 'void', text: 'No result' }];
    if (!SIDES.some((s) => ex.sides[s].preset)) options.push({ id: 'reroll', text: 'Both roll again' });
    if (evaluate(ex).reason === 'tie') options.push({ id: 'initiator', text: `${ex.sides.initiator.name} wins` }, { id: 'opponent', text: `${ex.sides.opponent.name} wins` });
    return options;
}

/**
 * May this user do this? Checked on the authoritative side (GM client) as well as for the buttons.
 * @param {{action:'roll'|'fate'|'confirm'|'gm'|'applied'|'timeout', side?:string, user:{id:string,isGM:boolean}, ownerIds?:{initiator:string[],opponent:string[]}, fate?:number, decision?:string}} q
 */
export function can(ex, { action, side, user, ownerIds = {}, fate = 0, decision } = {}) {
    if (!ex || !user) return { ok: false, reason: 'This contest is gone.' };
    const status = statusOf(ex);
    const mine = (s) => !!user.isGM || (ownerIds[s] ?? []).includes(user.id);
    if (action === 'gm') {
        if (!user.isGM) return { ok: false, reason: 'Only the GM rules here.' };
        return gmOptions(ex).some((o) => o.id === decision) ? { ok: true } : { ok: false, reason: 'That ruling is not possible now.' };
    }
    if (action === 'applied') return mine('initiator') ? { ok: true } : { ok: false, reason: 'Not yours to do.' };
    if (action === 'timeout') return { ok: true };
    if (!SIDES.includes(side)) return { ok: false, reason: 'Unknown side.' };
    if (!mine(side)) return { ok: false, reason: 'That is not your character.' };
    if (['done', 'void', 'awaiting-gm'].includes(status)) return { ok: false, reason: 'The contest is over.' };
    const step = nextStep(ex);
    const s = ex.sides[side];
    if (action === 'roll') return step?.side === side && step.what === 'roll' ? { ok: true } : { ok: false, reason: 'It is not this side\'s turn to roll.' };
    if (!validRoll(ex, side) || s.confirmed) return { ok: false, reason: 'Nothing left to decide here.' };
    if (action === 'confirm') return { ok: true };
    if (action === 'talent') {
        if (s.preset) return { ok: false, reason: 'That roll belongs to the action itself.' };
        return canTalentReroll({ side: s, failed: !validRoll(ex, side)?.success }) ? { ok: true } : { ok: false, reason: 'The talent cannot be used now.' };
    }
    if (action === 'fate') {
        if (s.preset) return { ok: false, reason: 'That roll belongs to the action itself: use its own re-roll.' };
        return fate >= 1 ? { ok: true } : { ok: false, reason: 'The Emperor\'s favour is spent: no Fate Point left.' };
    }
    return { ok: false, reason: 'Unknown action.' };
}

const bump = (ex, now) => ({ ...ex, rev: ex.rev + 1, updatedAt: now });
const clone = (ex) => structuredClone(ex);

export function applyRoll(ex, side, record, now = 0, source = 'roll') {
    const next = clone(ex);
    next.sides[side].rolls.push({ ...record, round: ex.round, source });
    next.sides[side].confirmed = false;
    return bump(next, now);
}
/** The free re-roll of a talent: the new roll replaces the failed one, once */
export function applyTalentReroll(ex, side, record, now = 0) {
    const next = applyRoll(ex, side, record, now, 'talent');
    next.sides[side].talentReroll = { ...next.sides[side].talentReroll, used: true };
    return next;
}
export function applyConfirm(ex, side, now = 0) {
    const next = clone(ex);
    next.sides[side].confirmed = true;
    return bump(next, now);
}
/** GM decision: 'void' | 'reroll' | 'initiator' | 'opponent' */
export function applyGm(ex, decision, now = 0) {
    const next = clone(ex);
    if (decision === 'void') next.gm = { decision: 'void' };
    else if (decision === 'reroll') {
        next.round += 1;
        next.gm = null;
        for (const s of SIDES) next.sides[s].confirmed = false;
    } else next.gm = { decision: 'winner', winner: decision };
    return bump(next, now);
}
export function applyApplied(ex, now = 0) {
    const next = clone(ex);
    if (next.consequence) next.consequence = { ...next.consequence, pending: false, applied: true };
    return bump(next, now);
}

/** What a timeout may do (checked against the clock of the authoritative side): the roll of an absent player, the confirmation */
export function timeoutStep(ex, now) {
    if (isFinal(ex) || statusOf(ex) === 'awaiting-gm') return null;
    const step = nextStep(ex);
    if (!step) return null;
    const limit = step.what === 'roll' ? TIMEOUT.roll : TIMEOUT.confirm;
    return now - ex.updatedAt >= limit ? step : null;
}

const STATUS_TEXT = { 'awaiting-roll': 'The dice are waiting', 'awaiting-decision': 'Awaiting the verdict', 'awaiting-gm': 'A dead heat: the GM judges', done: 'Settled', void: 'No result' };
const degrees = (n) => `${n} degree${n === 1 ? '' : 's'}`;

export function rollText(r) {
    if (!r) return '';
    return `${r.success ? `Success, ${degrees(r.dos)}` : `Failure${r.dof ? `, ${degrees(r.dof)}` : ''}`}`;
}

/** Everything the card shows */
export function exchangeView(ex) {
    const status = statusOf(ex);
    const step = nextStep(ex);
    const ev = evaluate(ex);
    const final = status === 'done' || status === 'void';
    const sideView = (key) => {
        const s = ex.sides[key];
        const valid = validRoll(ex, key);
        return {
            key,
            name: s.name,
            label: s.label,
            target: s.target,
            bonus: s.bonus,
            valid: valid && { ...valid, text: rollText(valid), cls: valid.success ? 'is-success' : 'is-fail' },
            earlier: s.rolls.filter((r) => r !== valid).map((r) => ({ ...r, text: `${r.total} vs ${r.target} – ${rollText(r)}`, cause: r.source === 'fate' ? 'Fate burned for a re-roll' : r.source === 'talent' ? 'Talent re-roll' : '', old: r.round < ex.round ? 'earlier round' : 'replaced' })),
            confirmed: s.confirmed,
            canRoll: !final && status !== 'awaiting-gm' && step?.side === key && step.what === 'roll',
            canDecide: !final && status === 'awaiting-decision' && !!valid && !s.confirmed,
            canTalent: !final && status === 'awaiting-decision' && !!valid && !s.confirmed && !s.preset && canTalentReroll({ side: s, failed: !valid.success }),
            talentLabel: s.talentReroll?.label ?? '',
            canFate: !final && status === 'awaiting-decision' && !!valid && !s.confirmed && !s.preset,
            winner: final && ev.winner === key,
            waiting: !final && step?.side === key,
            modifiers: s.modifiers,
        };
    }
    const winnerName = ev.winner && ev.winner !== 'none' ? ex.sides[ev.winner].name : null;
    const consequence = ex.consequence;
    const consequenceText = !final || !consequence ? '' : ev.winner === 'initiator' ? consequence.win : ev.winner === 'opponent' ? consequence.lose : '';
    return {
        id: ex.id, kind: ex.kind, title: ex.title, subtitle: ex.subtitle,
        status, statusText: STATUS_TEXT[status], final, rev: ex.rev,
        variantText: VARIANT_TEXT[ex.variant],
        sides: [sideView('initiator'), sideView('opponent')],
        result: final ? { winnerName, void: status === 'void', text: status === 'void' ? 'No result' : `${winnerName} wins`, reason: ev.decidedBy ?? '' } : null,
        consequenceText,
        consequenceNote: final && consequence?.pending && ev.winner !== 'none' ? '' : '',
        gmOptions: gmOptions(ex),
        details: [
            ...SIDES.flatMap((k) => ex.sides[k].modifiers.map((m) => `${ex.sides[k].name}: ${m}`)),
            ...SIDES.map((k) => `${ex.sides[k].name}: ${ex.sides[k].label} ${ex.sides[k].target}, characteristic bonus ${ex.sides[k].bonus}`),
            ...(ev.decidedBy && status !== 'awaiting-roll' && status !== 'awaiting-decision' ? [`Verdict: ${ev.decidedBy}`] : []),
            `Rule: ${VARIANT_TEXT[ex.variant]}`,
        ],
    };
}
