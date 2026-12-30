/**
 * Haywire fields (Core Rulebook p. 147, table 5-4), pure: the level of a d10, its decay, the effects on tests and movement, overlap and Fatigue booking.
 * Levels in strength order: minor < major < dead. Insignificant (1-2) has no effect and is never kept as a field.
 *   3-4 minor   5-6 major   7-8 dead zone   9-10 prolonged dead zone (a dead zone for d5 intervals, then major, then minor)
 * Decay step by step, one step per interval: dead -> major -> minor -> end. An interval runs until the start of the next turn of the initiative anchor.
 */
export const LEVELS = Object.freeze(['minor', 'major', 'dead']);
export const RANK = Object.freeze({ minor: 1, major: 2, dead: 3 });

export function levelOfRoll(d10) {
    const n = Number(d10);
    if (n >= 9) return { level: 'dead', prolonged: true };
    if (n >= 7) return { level: 'dead', prolonged: false };
    if (n >= 5) return { level: 'major', prolonged: false };
    if (n >= 3) return { level: 'minor', prolonged: false };
    return { level: null, prolonged: false };
}

/** The levels of the intervals of a field: [] for none, e.g. roll 8 -> dead, major, minor; roll 10 with d5 = 2 -> dead, dead, major, minor */
export function timeline({ roll, d5 = 1 }) {
    const { level, prolonged } = levelOfRoll(roll);
    if (!level) return [];
    const tail = level === 'dead' ? ['dead', 'major', 'minor'] : level === 'major' ? ['major', 'minor'] : ['minor'];
    return prolonged ? [...Array.from({ length: Math.max(1, Math.floor(Number(d5) || 1)) - 1 }, () => 'dead'), ...tail] : tail;
}

export const levelAtStep = (steps, step) => steps?.[step] ?? null;

/** One step forward when the anchor's turn begins in a LATER round than the last step (idempotent: a repeated call in the same round does nothing) */
export function advance(field, round) {
    if (round === undefined || round === null || round <= field.lastRound) return field;
    return { ...field, step: field.step + 1, lastRound: round };
}
export const isOver = (field) => field.step >= (field.steps?.length ?? 0);
export const currentLevel = (field) => (isOver(field) ? null : field.steps[field.step]);

export const newField = (p) => ({ v: 1, id: p.id, combatUuid: p.combatUuid, sceneId: p.sceneId, center: p.center, radiusM: p.radiusM, roll: p.roll, d5: p.d5 ?? null, steps: timeline({ roll: p.roll, d5: p.d5 ?? 1 }), step: 0, lastRound: p.round ?? 0, anchorCombatantId: p.anchorCombatantId ?? null, sourceTokenUuid: p.sourceTokenUuid ?? null, regionUuid: p.regionUuid ?? null });

/** Only the strongest level counts at a place (no addition); equal or weaker fields change nothing. */
export function strongest(levels) {
    return (levels ?? []).filter(Boolean).sort((a, b) => RANK[b] - RANK[a])[0] ?? null;
}

/** The effect on tests: minor -10, major -20 on technology-dependent actions, one malus per roll however many sources apply; dead: the technology fails */
export function testMalus(level, technologyAffected) {
    if (!level || !technologyAffected) return 0;
    return level === 'minor' ? -10 : level === 'major' ? -20 : 0;
}

/** Servo-armour base movement: minor -1, major -3, dead zone 1 (never below 1) */
export function servoMovement(base, level) {
    const b = Math.max(0, Number(base) || 0);
    if (level === 'minor') return Math.max(1, b - 1);
    if (level === 'major') return Math.max(1, b - 3);
    if (level === 'dead') return 1;
    return b;
}

/** Fatigue of the dead zone: at most one per organ bearer and combat round; `booked` is the set of "<actor>:<round>" keys, returned extended */
export function bookFatigue(booked, actorId, round) {
    const key = `${actorId}:${round}`;
    const set = new Set(booked ?? []);
    if (set.has(key)) return { booked: [...set], fatigue: 0 };
    set.add(key);
    return { booked: [...set], fatigue: 1 };
}

/**
 * Technology of an item from STRUCTURED data (no name matching): { kind: 'weapon', class, type, qualities: [..], override } -> 'affected' | 'unaffected' | 'unknown'.
 * A local override (`affected` / `unaffected`) always wins; unknown means "the GM decides". Low-Tech and Primitive weapons are not affected; las, bolt,
 * plasma, melta, power, chain, shock, force (a field weapon: the GM decides, never "Force = Power Field") ...
 */
const AFFECTED_TYPES = new Set(['las', 'solid projectile', 'bolt', 'plasma', 'melta', 'power', 'chain', 'shock', 'flame', 'launcher']);
const UNAFFECTED_TYPES = new Set(['low-tech', 'grenades/missiles', 'explosives']);
export function techOf(item) {
    if (item?.override === 'affected' || item?.override === 'unaffected') return item.override;
    if (item?.kind !== 'weapon') return 'unknown';
    const type = String(item.type ?? '').trim().toLowerCase();
    if ((item.qualities ?? []).some((q) => String(q).toLowerCase().startsWith('primitive'))) return 'unaffected';
    if (UNAFFECTED_TYPES.has(type)) return 'unaffected';
    // Force and Exotic weapons are not classed by their type: "Force" is not "Power Field", the GM (or a local override) decides
    return AFFECTED_TYPES.has(type) ? 'affected' : 'unknown';
}

/**
 * What a Haywire level does to ONE roll that uses technology (pure). `tech`: 'affected' | 'unaffected' | 'unknown' (techOf). Never two maluses for one roll.
 * @returns {{ modifier: number, level: string|null, note: string }} note '' when nothing applies
 */
export function effectOnTest(level, tech) {
    if (!level || tech === 'unaffected') return { modifier: 0, level: null, note: '' };
    if (tech === 'unknown') return { modifier: 0, level, note: `Haywire (${level}) is active here. Whether this technology is affected is for the GM to decide; nothing was applied.` };
    if (level === 'dead') return { modifier: 0, level, note: 'Haywire Dead Zone: technology does not work here. The GM rules on the roll.' };
    return { modifier: testMalus(level, true), level, note: `Haywire ${level}: ${testMalus(level, true)} on technology tests (one malus per roll).` };
}
