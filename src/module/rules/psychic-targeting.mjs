import { isUnconfirmed } from './source-status.mjs';
/**
 * Targets of a psychic power (pure rules). The starting target or point is fixed BEFORE the Focus Power Test; the test is rolled once, then
 * the defences and effects follow. This file describes WHAT a power targets and checks what can be checked before the roll.
 *
 * Structured model (`system.targeting`, all optional): { kind, count, range, shape, radius }
 *   kind   'self' | 'single' | 'barrage' | 'storm' | 'blast'   (empty = not defined)
 *   count  number or formula (informational: the number of hits of Barrage / Storm comes from the power and the degrees of success)
 *   range  formula (empty = the range of the power, `system.range`)
 *   shape  'circle' (the only area shape the project knows)
 *   radius formula in metres (blast); empty = `system.special.blast`
 *   radiusMax  formula in metres: the psyker CHOOSES the radius up to this maximum (blast without a fixed radius)
 *   exit       true: a second point (e.g. the exit of a gate) is chosen, within the range of the power
 *   entryRange formula in metres: range of the FIRST point when it differs from the range of the power
 * Values that are not in the data are NOT invented: for a power without kind the kind is derived only where the project has evidence
 * (the attack type of attack powers, which the attack automation uses already, and "opposed" which needs exactly one opponent);
 * everything else stays 'unspecified' and is marked as a manual rules check.
 */
export const KINDS = Object.freeze(['self', 'single', 'barrage', 'storm', 'blast']);
export const KIND_TEXT = Object.freeze({ self: 'Self', single: 'Single target', barrage: 'Psychic Barrage', storm: 'Psychic Storm', blast: 'Psychic Blast (area)', unspecified: 'Not defined' });

const ATTACK_KIND = { 'psychic bolt': 'single', 'psychic-bolt': 'single', 'psychic barrage': 'barrage', 'psychic storm': 'storm', 'psychic blast': 'blast' };
const filled = (v) => v !== undefined && v !== null && v !== '';

/** @returns {{kind:string, source:'data'|'derived'|'none', known:boolean, count:any, range:any, shape:string, radius:any, open:string[]}} */
export function targetingOf(power) {
    // unconfirmed content: no targeting rules, the GM checks (see rules/source-status.mjs)
    if (isUnconfirmed(power)) return { kind: 'unspecified', source: 'none', known: false, count: null, range: undefined, shape: undefined, radius: undefined, open: [] };
    const system = power?.system ?? {};
    const data = system.targeting ?? {};
    let kind = KINDS.includes(data.kind) ? data.kind : null;
    let source = kind ? 'data' : 'none';
    if (!kind) {
        const type = ATTACK_KIND[String(system.attackType ?? '').toLowerCase()];
        const attack = String(system.subtype ?? '').includes('Attack');
        if (type && (type !== 'single' || attack)) {
            kind = type;
            source = 'derived';
        } else if (system.target?.isOpposed) {
            kind = 'single';
            source = 'derived';
        }
    }
    const radius = filled(data.radius) ? data.radius : system.special?.blast;
    const open = [];
    if (kind === 'blast' && !filled(radius) && !filled(data.radiusMax)) open.push('radius');
    if (kind === 'blast' && filled(data.shape) && data.shape !== 'circle') open.push('shape');
    return { kind: kind ?? 'unspecified', source, known: !!kind, count: data.count ?? null, range: filled(data.range) ? data.range : system.range, shape: filled(data.shape) ? data.shape : kind === 'blast' ? 'circle' : '', radius: filled(radius) ? radius : null, radiusMax: filled(data.radiusMax) ? data.radiusMax : null, exit: data.exit === true, entryRange: filled(data.entryRange) ? data.entryRange : null, open };
}

/** The distance rule: a hard limit */
export function rangeCheck({ distance, maxRange }) {
    if (!(Number(maxRange) > 0)) return { status: 'unknown', text: 'No range known for this power, so the distance is not checked.' };
    if (!Number.isFinite(distance)) return { status: 'unknown', text: 'The distance could not be measured.' };
    return distance <= maxRange ? { status: 'ok', text: `In range (${distance} of ${maxRange} m).` } : { status: 'fail', text: `Too far: ${distance} m away, the power reaches ${maxRange} m.` };
}

/**
 * @param {object} i { targeting, target:{id,name}|null, point:{x,y}|null, distance:number|null, maxRange:number, los:'clear'|'blocked'|'unknown',
 *   manual:boolean (GM resolves without token / without the checks), isGM:boolean, opposed:boolean }
 * @returns {{kind, known, origin:{type:'self'|'token'|'point'|'manual'|'none', id?:string, name?:string, point?:object}, checks:{id,status:'ok'|'fail'|'unknown'|'manual',text}[], blocking:boolean, manual:boolean, open:string[]}}
 */
export function planTargets({ targeting, target = null, point = null, distance = null, maxRange = 0, los = 'unknown', manual = false, isGM = false, opposed = false } = {}) {
    const t = targeting ?? { kind: 'unspecified', known: false, open: [] };
    const checks = [];
    const add = (id, status, text) => checks.push({ id, status, text });
    let origin = { type: 'none' };
    const needsPlace = ['single', 'barrage', 'storm', 'blast'].includes(t.kind) || (t.kind === 'unspecified' && opposed);
    const manualOk = !!manual && !!isGM;

    if (t.kind === 'self') {
        origin = { type: 'self' };
        add('target', 'ok', 'The psyker is the target.');
    } else if (needsPlace) {
        // an area is centred on a point the psyker chose and confirmed; a targeted token is only a preset for it
        if (t.kind === 'blast') {
            if (point) origin = { type: 'point', point };
        } else if (target) origin = { type: 'token', id: target.id, name: target.name };
        if (origin.type === 'none') {
            if (manualOk) {
                origin = { type: 'manual' };
                add('target', 'manual', 'No token: the GM decides who is affected.');
            } else add('target', 'fail', t.kind === 'blast' ? 'Pick the centre of the area on the map.' : 'Target a token first (select it, press T).');
        } else {
            add('target', 'ok', origin.type === 'point' ? 'Centre picked.' : `Target: ${origin.name}.`);
            const r = rangeCheck({ distance, maxRange });
            add('range', r.status, r.text);
            if (los === 'clear') add('los', 'ok', 'Clear line of sight.');
            else if (los === 'blocked') add('los', 'fail', 'No line of sight.');
            else add('los', 'unknown', 'Line of sight unclear: the GM has the final word.');
        }
    } else {
        add('target', 'manual', 'No targeting rules for this power: the GM checks targets, range and sight.');
    }
    if (t.open?.length) add('data', 'manual', `Not in the power's data (${t.open.join(', ')}): the GM sets it.`);

    // the manual GM resolution never reports a check as passed that was not made
    const final = manualOk ? checks.map((c) => (c.status === 'fail' ? { ...c, status: 'manual', text: `${c.text} (GM decision, not checked)` } : c)) : checks;
    return { kind: t.kind, known: t.known, origin, checks: final, blocking: final.some((c) => c.status === 'fail'), manual: manualOk && (checks.some((c) => c.status === 'fail') || origin.type === 'manual'), open: t.open ?? [] };
}

/** The lines that are not "ok" as notes for the card */
export const targetingNotes = (plan) => (plan?.checks ?? []).filter((c) => c.status !== 'ok').map((c) => `${c.status === 'manual' ? 'Manual rules check' : c.status === 'unknown' ? 'Not checked' : 'Problem'}: ${c.text}`);

/** What is stored with the cards (a snapshot, the rules of that moment) */
export function originSnapshot({ plan, pr, roll, success, radius = null }) {
    return { kind: plan?.kind ?? 'unspecified', origin: plan?.origin ?? { type: 'none' }, manual: !!plan?.manual, pr: Number(pr) || 0, roll: roll ?? null, success: !!success, radius, checks: (plan?.checks ?? []).map((c) => ({ id: c.id, status: c.status })) };
}

/**
 * Psychic Phenomena: independent of the success of the test. Pushing beyond the free rating triggers them (except on a double roll,
 * which is handled below), and a double (11, 22, ... 99) triggers them without pushing.
 */
export function phenomenaTriggered({ available, pr, rollTotal }) {
    const double = /^(.)\1+$/.test(String(rollTotal));
    return Number(available) < Number(pr) ? !double : double;
}

/**
 * A further target of a Barrage / Storm (the first hit always strikes the starting target, which was checked before the roll):
 * the distance to the first target and the range of the power are hard limits; the line of sight to the target is checked as far as the
 * canvas can tell. Not clear (blocked or unknown) needs an explicit decision of the GM, never a silent approval.
 * @returns {{ok:boolean, hard:string[], los:'clear'|'blocked'|'unknown', needsGm:boolean, checks:{id,status,text}[]}}
 */
export function furtherTargetCheck({ name, distanceFromAttacker, distanceFromFirst, maxRange = 0, spreadRange, los = 'unknown' }) {
    const checks = [];
    const hard = [];
    if (Number(maxRange) > 0) {
        const r = rangeCheck({ distance: distanceFromAttacker, maxRange });
        checks.push({ id: 'range', status: r.status, text: `${name}: ${r.text}` });
        if (r.status !== 'ok') hard.push(r.status === 'fail' ? r.text : `${name}: the distance could not be measured.`);
    } else checks.push({ id: 'range', status: 'unknown', text: `${name}: no range known, not checked.` });
    if (Number.isFinite(distanceFromFirst) && distanceFromFirst <= spreadRange) checks.push({ id: 'spread', status: 'ok', text: `${name}: ${distanceFromFirst} m from the first target (up to ${spreadRange} m).` });
    else {
        checks.push({ id: 'spread', status: 'fail', text: `${name}: more than ${spreadRange} m from the first target.` });
        hard.push(`${name} is not within ${spreadRange} m of the first target.`);
    }
    checks.push({ id: 'los', status: los === 'clear' ? 'ok' : los === 'blocked' ? 'fail' : 'unknown', text: los === 'clear' ? `${name}: clear line of sight.` : los === 'blocked' ? `${name}: no line of sight.` : `${name}: line of sight could not be checked.` });
    return { ok: !hard.length && los === 'clear', hard, los, needsGm: !hard.length && los !== 'clear', checks };
}

/**
 * A second point (exit of a gate) was chosen and checked like the first one: its checks join the plan (prefixed), the plan blocks if one fails.
 * The exit point is stored on the origin.
 */
export function withExitPoint(plan, exitPlan, point) {
    const extra = (exitPlan?.checks ?? []).map((c) => ({ ...c, id: `exit-${c.id}`, text: `Exit: ${c.text}` }));
    const checks = [...(plan?.checks ?? []), ...extra];
    return { ...plan, origin: { ...(plan?.origin ?? {}), exit: point ?? null }, checks, blocking: checks.some((c) => c.status === 'fail'), manual: !!plan?.manual || !!exitPlan?.manual };
}

/** The chosen radius against the maximum of the data: { ok, text } */
export function radiusChoice({ chosen, max }) {
    const value = Number(chosen);
    if (!(value > 0)) return { ok: false, text: 'Enter a radius above 0.' };
    if (Number(max) > 0 && value > Number(max)) return { ok: false, text: `At most ${max} m.` };
    return { ok: true, text: '' };
}
