/**
 * Party overview and group tests (pure, no Foundry).
 *
 * Project feature of this software. There is NO rule of the rulebook behind "group test" here: every selected character rolls one
 * ordinary test against the same test and the same modifier; the card only counts and lists the individual results. What the group
 * result means (e.g. "the group succeeds if more than half succeed") is for the GM to decide and is not calculated.
 */
export const MAX_MODIFIER = 60;

const whole = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0);
const pct = (value, max) => (Number(max) > 0 ? Math.max(0, Math.min(100, Math.round((Number(value) / Number(max)) * 100))) : 0);

/** One row of the overview from plain numbers (the Foundry side collects them from the actor) */
export function partyRow(d) {
    return {
        id: d.id,
        name: d.name,
        img: d.img,
        wounds: { value: whole(d.wounds?.value), max: whole(d.wounds?.max), pct: pct(d.wounds?.value, d.wounds?.max) },
        fatigue: { value: whole(d.fatigue?.value), max: whole(d.fatigue?.max), over: whole(d.fatigue?.max) > 0 && whole(d.fatigue?.value) > whole(d.fatigue?.max) },
        fate: { value: whole(d.fate?.value), max: whole(d.fate?.max) },
        corruption: whole(d.corruption),
        insanity: whole(d.insanity),
        solar: whole(d.solar),
        xp: whole(d.xp),
        conditions: [...(d.conditions ?? [])],
        owner: d.owner ?? '',
    };
}

/** The modifier of a test: a whole number between −60 and +60 (the same limit as the roll dialogs) */
export function clampModifier(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(-MAX_MODIFIER, Math.min(MAX_MODIFIER, Math.trunc(n)));
}

/** The target number of one character: the value of the test plus the modifier, never below 0 */
export function targetNumber(base, modifier) {
    const b = Number(base);
    if (!Number.isFinite(b)) return null;
    return Math.max(0, Math.trunc(b) + clampModifier(modifier));
}

/** Degrees with a sign: success positive, failure negative */
export const signedDegrees = (r) => (r.success ? r.dos : -r.dof);

/**
 * @param results {{name: string, success: boolean, dos: number, dof: number}[]}
 * @returns counts and the best / worst result (all that share the value)
 */
export function summarise(results) {
    const list = results.filter((r) => r && typeof r.success === 'boolean');
    const succeeded = list.filter((r) => r.success).length;
    const extreme = (pick) => {
        if (!list.length) return [];
        const value = pick(...list.map(signedDegrees));
        return list.filter((r) => signedDegrees(r) === value).map((r) => r.name);
    };
    return {
        total: list.length,
        succeeded,
        failed: list.length - succeeded,
        allSucceeded: list.length > 0 && succeeded === list.length,
        noneSucceeded: list.length > 0 && succeeded === 0,
        best: extreme(Math.max),
        worst: extreme(Math.min),
    };
}

/**
 * What a test key means: `char:<key>`, `skill:<key>` (a plain skill) or `spec:<skill>.<speciality>` (exactly this speciality of a
 * specialist skill: skill and speciality are two parts of one id, so no other or similarly named speciality is ever taken).
 */
export function parseTest(key) {
    const [kind, ref] = String(key ?? '').split(':');
    if ((kind === 'char' || kind === 'skill') && ref) return { kind, key: ref };
    if (kind === 'spec') {
        const [skill, spec, ...rest] = String(ref ?? '').split('.');
        if (skill && spec && !rest.length) return { kind, key: `${skill}.${spec}`, skill, spec };
    }
    return null;
}

/** The value of the test for one character; null = not available (nothing else is used instead) */
export function targetOf(actor, test) {
    if (test.kind === 'char') {
        const c = actor.system.characteristics?.[test.key];
        return c ? { base: c.total, label: c.label } : null;
    }
    if (test.kind === 'spec') {
        // exactly this speciality, taken by this character; no other or similarly named one. How untrained specialities are handled is not
        // implemented in the system: the test is not available then.
        const skill = actor.system.skills?.[test.skill];
        const spec = skill?.isSpecialist ? skill.specialities?.[test.spec] : null;
        return spec?.taken ? { base: spec.current, label: `${skill.label}: ${spec.label}` } : null;
    }
    const s = actor.system.skills?.[test.key];
    return s && !s.isSpecialist ? { base: s.current, label: s.label } : null;
}
