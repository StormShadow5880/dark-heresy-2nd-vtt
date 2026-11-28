/**
 * Elite Advances bought after the character creation (pure, no Foundry).
 *
 * Source: Dark Heresy 2E Core Rulebook (Inquisitor p. 89, Psyker p. 90, Untouchable p. 91). Nothing here was checked against the book in this
 * environment; the rule texts are the ones given for this feature and the stored texts of rules/elite-advances.mjs.
 *
 * An Elite Advance is bought with XP and needs the consent of the GM. The creation wizard may grant one for free (the Mystic role, the
 * Psyker choice of the wizard): that path is separate and unchanged; this module is only used for later purchases.
 * Definitions have stable ids, the checks are data, the display names are never used for logic.
 */

export const ELITE_FLAG = 'eliteAdvances';
export const REQUEST_FLAG = 'eliteRequests';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * prerequisites: automatic checks. kinds:
 *   characteristic { key, min }       total of the characteristic (before fatigue)
 *   lacks-advance  { advance }        the character does not own this Elite Advance
 *   lacks-trait    { trait }          the character has no item of this trait
 * narrative: a condition of the story that only the GM can judge (never derived from values)
 * grants: what is given (applied exactly once). manual: effects the system cannot calculate, shown at the purchase.
 */
export const ELITE_DEFS = [
    {
        id: 'inquisitor',
        name: 'Inquisitor',
        source: 'Core Rulebook p. 89',
        cost: 1000,
        prerequisites: [{ id: 'influence', kind: 'characteristic', key: 'influence', min: 75, text: 'Influence 75' }],
        narrative: 'The appointment as an Inquisitor needs an edict or a comparable event in the game and the consent of the GM (a decision of the story, not a value).',
        choice: { id: 'forbiddenLore', label: 'Forbidden Lore speciality' },
        grants: [
            { kind: 'talent', name: 'Peer', spec: 'Inquisition' },
            { kind: 'skill', skill: 'forbiddenLore', choice: 'forbiddenLore' },
            { kind: 'aptitude', name: 'Leadership' },
        ],
        manual: ['The exclusive Inquisitor talents become available, they are NOT free: buy them with Spend EP.'],
        available: true,
    },
    {
        id: 'psyker',
        name: 'Psyker',
        source: 'Core Rulebook p. 90',
        cost: 300,
        prerequisites: [
            { id: 'willpower', kind: 'characteristic', key: 'willpower', min: 40, text: 'Willpower 40' },
            { id: 'no-untouchable', kind: 'lacks-advance', advance: 'untouchable', text: 'Not an Untouchable' },
        ],
        narrative: null,
        choice: null,
        grants: [
            { kind: 'trait', name: 'Psyker' },
            { kind: 'aptitude', name: 'Psyker' },
            { kind: 'psy-rating' },
            { kind: 'corruption-unsanctioned', formula: '1d10+3' },
        ],
        manual: [
            'Psychic powers and further Psy Rating are bought with their own rules, no power is free.',
            'The kind of psyker (Bound / Unbound) is not changed: set it by hand. A psyker without the Adeptus Astra Telepathica background is not sanctioned.',
            'Adepta Sororitas: the Corruption gain may be replaced by Insanity (gain − 1) by the player; this is not offered here, settle it with the GM.',
        ],
        available: true,
    },
    {
        id: 'untouchable',
        name: 'Untouchable',
        source: 'Core Rulebook p. 91',
        cost: 300,
        prerequisites: [
            { id: 'no-psyker-trait', kind: 'lacks-trait', trait: 'Psyker', text: 'No Psyker trait' },
            { id: 'no-psyker', kind: 'lacks-advance', advance: 'psyker', text: 'Not a Psyker' },
        ],
        narrative: null,
        choice: null,
        grants: [{ kind: 'talent', name: 'Resistance', spec: 'Psychic Powers' }],
        derived: ['Fellowship counts as half (rounded up) in the effective value; the stored value is not changed.'],
        manual: [
            'For anyone with a Psy Rating or the Psyniscience skill, the Fellowship of the Untouchable counts as 1.',
            'Psychic powers and Warp abilities can not affect him positively.',
            'Psychic Phenomena are ignored automatically; +30 to tests to resist Perils of the Warp.',
            'The FAQ: an Untouchable is NOT immune to Corruption in general.',
            'The follow-up talents are bought with their own prerequisites and costs, they are not free.',
        ],
        available: true,
    },
    // listed so that the player sees them, but not bought here: the effects are not stored reliably enough
    { id: 'sister-of-battle', name: 'Sister of Battle', source: 'expansion data (book and page not stored)', cost: 750, prerequisites: [], grants: [], manual: [], available: false, reason: 'The prerequisites and effects of this advance are not stored reliably: it is not part of the purchase flow.' },
    { id: 'astropath', name: 'Astropath', source: 'expansion data (book and page not stored)', cost: 300, prerequisites: [], grants: [], manual: [], available: false, reason: 'The prerequisites and effects of this advance are not stored reliably: it is not part of the purchase flow.' },
];

export const defOf = (id) => ELITE_DEFS.find((d) => d.id === id) ?? null;

/** The Elite Advance of the data that matches a stored display name (the legacy `bio.elite` text of old characters) */
export const idOfName = (name) => ELITE_DEFS.find((d) => norm(d.name) === norm(name))?.id ?? null;

/**
 * The state of the character that the checks need.
 * @returns snapshot { totals, owned:Set, traits:Set, talents:Set, aptitudes:Set, psyRating, xpAvailable, background, forbiddenLore:{key:{label,taken,advance}} }
 */
export function snapshotOf({ totals = {}, flagList = [], bioElite = '', traits = [], talents = [], aptitudes = [], psyRating = 0, xpAvailable = 0, background = '', forbiddenLore = {} } = {}) {
    const owned = new Set((flagList ?? []).map((a) => a.id));
    const legacy = idOfName(bioElite);
    if (legacy) owned.add(legacy);
    return {
        totals,
        owned,
        traits: new Set((traits ?? []).map(norm)),
        talents: new Set((talents ?? []).map(norm)),
        aptitudes: new Set((aptitudes ?? []).map(norm)),
        psyRating: num(psyRating),
        xpAvailable: num(xpAvailable),
        background,
        forbiddenLore,
    };
}

export const toKey = (label) =>
    String(label ?? '')
        .trim()
        .replace(/[^A-Za-z0-9 ]/g, '')
        .split(/\s+/)
        .filter(Boolean)
        .map((w, i) => (i === 0 ? w.charAt(0).toLowerCase() + w.slice(1) : w.charAt(0).toUpperCase() + w.slice(1)))
        .join('');

/** Normalises and checks the choice of the player for an advance */
export function readChoice(def, choice) {
    if (!def.choice) return { ok: true, value: null };
    const raw = String(choice?.[def.choice.id] ?? '').trim();
    if (!raw) return { ok: false, error: `Choose a ${def.choice.label}.` };
    if (raw.length > 60) return { ok: false, error: `${def.choice.label} is too long.` };
    return { ok: true, value: raw };
}

/**
 * Checks one advance against the state of the character.
 * Each line: { id, text, status: 'met' | 'unmet' | 'gm' | 'conflict', detail }. 'gm' = decided by the GM (never automatic).
 * canRequest: every automatic line is met (the GM line and the choice are separate); the XP are one of the automatic lines.
 */
export function evaluate(def, snap, choice = {}) {
    const lines = [];
    const owned = snap.owned.has(def.id);
    lines.push({ id: 'not-owned', text: `Does not own ${def.name}`, status: owned ? 'unmet' : 'met', detail: owned ? 'The character already has this Elite Advance.' : '' });
    for (const p of def.prerequisites ?? []) {
        let ok = false;
        let detail = '';
        if (p.kind === 'characteristic') {
            const v = num(snap.totals?.[p.key]);
            ok = v >= p.min;
            detail = `${v} of ${p.min}`;
        } else if (p.kind === 'lacks-advance') {
            ok = !snap.owned.has(p.advance);
            detail = ok ? '' : `The character is already ${defOf(p.advance)?.name ?? p.advance}.`;
        } else if (p.kind === 'lacks-trait') {
            ok = !snap.traits.has(norm(p.trait));
            detail = ok ? '' : `The character has the ${p.trait} trait.`;
        }
        lines.push({ id: p.id, text: p.text, status: ok ? 'met' : 'unmet', detail });
    }
    // conflicts with data that already exists (never reset, never doubled): shown, the purchase is blocked
    if (def.id === 'psyker') {
        if (snap.traits.has(norm('Psyker')) && !owned) lines.push({ id: 'psyker-data', text: 'No existing Psyker data', status: 'conflict', detail: 'The character already has the Psyker trait without the Elite Advance. Resolve it by hand, nothing is reset.' });
        else if (snap.psyRating > 0 && !owned) lines.push({ id: 'psyker-data', text: 'No existing Psy Rating', status: 'conflict', detail: `The character already has Psy Rating ${snap.psyRating}. Resolve it by hand, nothing is overwritten.` });
        const sanctioned = snap.traits.has(norm('Sanctioned'));
        if (!sanctioned && norm(snap.background) === norm('Adeptus Astra Telepathica')) {
            lines.push({ id: 'sanctioned', text: 'Sanctioned trait', status: 'conflict', detail: 'The background is Adeptus Astra Telepathica but the character has no Sanctioned trait. Add the trait first (or decide that the character is not sanctioned); the background alone does not grant it later.' });
        }
    }
    lines.push({ id: 'xp', text: `${def.cost} XP available`, status: snap.xpAvailable >= def.cost ? 'met' : 'unmet', detail: `${snap.xpAvailable} available` });
    if (def.choice) {
        const c = readChoice(def, choice);
        lines.push({ id: 'choice', text: def.choice.label, status: c.ok ? 'met' : 'unmet', detail: c.ok ? c.value : c.error });
    }
    if (def.narrative) lines.push({ id: 'narrative', text: def.narrative, status: 'gm', detail: 'Decided by the GM at the approval.' });
    lines.push({ id: 'gm', text: 'Consent of the GM', status: 'gm', detail: 'Nothing is spent or changed before the GM approves.' });
    const blocking = lines.filter((l) => l.status === 'unmet' || l.status === 'conflict');
    return {
        lines,
        canRequest: blocking.length === 0,
        // everything except the choice (the choice is asked when the request starts)
        canStart: blocking.every((l) => l.id === 'choice'),
        errors: blocking.map((l) => `${l.text}: ${l.detail || 'not met'}`),
    };
}

/**
 * What the purchase would do, without doing it. The corruption roll is given (rolled once by the caller) or null.
 * @returns {{ cost, items: {kind,name,spec?}[], skipped: string[], skill: object|null, psy: {rating}|null, corruption: number, corruptionPending: boolean, manual: string[], derived: string[] }}
 */
export function plan(def, snap, choice = {}, corruptionRoll = null) {
    const out = { cost: def.cost, items: [], skipped: [], skill: null, psy: null, corruption: 0, corruptionPending: false, manual: [...(def.manual ?? [])], derived: [...(def.derived ?? [])] };
    for (const g of def.grants ?? []) {
        if (g.kind === 'trait' || g.kind === 'talent' || g.kind === 'aptitude') {
            const label = g.spec ? `${g.name} (${g.spec})` : g.name;
            const have = g.kind === 'trait' ? snap.traits : g.kind === 'talent' ? snap.talents : snap.aptitudes;
            if (have.has(norm(label))) out.skipped.push(`${label} is already there: not given twice`);
            else out.items.push({ kind: g.kind, name: g.name, spec: g.spec ?? null, label });
        } else if (g.kind === 'psy-rating') {
            out.psy = { rating: snap.traits.has(norm('Sanctioned')) ? 2 : 1 };
        } else if (g.kind === 'corruption-unsanctioned') {
            if (!snap.traits.has(norm('Sanctioned'))) {
                if (corruptionRoll && Number.isInteger(corruptionRoll.total)) out.corruption = corruptionRoll.total;
                else out.corruptionPending = true;
            }
        } else if (g.kind === 'skill') {
            const c = readChoice(def, choice);
            if (!c.ok) continue;
            const key = toKey(c.value);
            const existing = snap.forbiddenLore?.[key];
            if (existing?.taken && num(existing.advance) >= 1) out.skipped.push(`Forbidden Lore (${existing.label}) is already known: not given twice`);
            else out.skill = { skill: g.skill, key, label: existing?.label ?? c.value, isNew: !existing, rank: 1 };
        }
    }
    return out;
}

/** The effective Fellowship of an Untouchable: half, rounded up (the stored value is never changed) */
export const untouchableFellowship = (total) => Math.ceil(num(total) / 2);

/** Is this character an Untouchable (the flag of a purchase, or the old `bio.elite` text)? */
export const isUntouchable = (flagList, bioElite) => (flagList ?? []).some((a) => a.id === 'untouchable') || idOfName(bioElite) === 'untouchable';

/* ---- requests (stored on the actor) ---- */

export const STATUS = ['pending', 'applying', 'approved', 'declined', 'cancelled'];

export function newRequest({ id, actorId, userId, userName, def, choice, note = '', now = Date.now() }) {
    return { id, actorId, userId, userName, advance: def.id, name: def.name, cost: def.cost, choice: choice ?? {}, note, status: 'pending', requestedAt: now, decidedAt: null, decidedBy: null, reason: '', result: null };
}

/** May this user ask for the advance of this actor? The owner of the character, or a GM. */
export const mayRequest = ({ isGM, isOwner }) => !!(isGM || isOwner);
/** Only a GM decides */
export const mayDecide = ({ isGM }) => !!isGM;

/** A pending request for the same advance already exists */
export const hasPending = (requests, advance) => (requests ?? []).some((r) => r.advance === advance && ['pending', 'applying'].includes(r.status));
