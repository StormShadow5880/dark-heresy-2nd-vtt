/**
 * Treasure board: wear of looted gear (HOUSE RULE, not from a rulebook; thresholds are settings). Pure, no Foundry.
 * Per defeated enemy the GM picks a wear level: clean (nothing), worn (armour and weapons may drop one craftsmanship step),
 * shot (armour always drops one step, weapons with a higher chance). Never below Poor. Items without craftsmanship stay untouched.
 */
export const LEVELS = Object.freeze(['clean', 'worn', 'shot']);
const STEPS = ['best', 'good', 'common', 'poor'];

/** Defaults of the settings: percent-like d10 thresholds (a d10 roll at or below the value wears the item) */
export const DEFAULT_WEAR = Object.freeze({ armourWorn: 3, armourShot: 10, weaponWorn: 3, weaponShot: 5, shotOverkill: 5 });

/** Suggested level from the remaining wounds at death (wounds.value is the REMAINING wounds): `overkill` below zero or more = shot */
export function suggestLevel(woundsValue, overkill = DEFAULT_WEAR.shotOverkill) {
    const v = Number(woundsValue);
    return Number.isFinite(v) && v <= -Math.abs(overkill) ? 'shot' : 'worn';
}

/** One step lower, keeping the writing of the stored value (Common / common); null when it cannot go lower */
export function lowerCraft(value) {
    const key = String(value ?? '').toLowerCase();
    const i = STEPS.indexOf(key);
    if (i < 0 || i === STEPS.length - 1) return null;
    const next = STEPS[i + 1];
    return /^[A-Z]/.test(String(value)) ? next[0].toUpperCase() + next.slice(1) : next;
}

/**
 * Wears the data of ONE item (changes `data.system.craftsmanship`).
 * @param die () => 1..10
 * @returns {{ from: string, to: string, level: string } | null} what happened (null = unchanged)
 */
export function wearItem(data, level, settings = DEFAULT_WEAR, die = () => 1 + Math.floor(Math.random() * 10)) {
    if (!['armour', 'weapon'].includes(data?.type) || !LEVELS.includes(level) || level === 'clean') return null;
    const from = data.system?.craftsmanship;
    const to = lowerCraft(from);
    if (!to) return null;
    const limit = Number((data.type === 'armour' ? (level === 'shot' ? settings.armourShot : settings.armourWorn) : (level === 'shot' ? settings.weaponShot : settings.weaponWorn)));
    if (!(limit >= 10 || die() <= limit)) return null;
    data.system = { ...data.system, craftsmanship: to };
    return { from, to, level };
}

/** Wears the item lines of ONE enemy (ammunition and other types are skipped); marks `line.wear`. Returns how many changed. */
export function wearLines(lines, level, settings, die) {
    let n = 0;
    for (const l of lines) {
        if (l.kind !== 'item' || !l.data || l.wear) continue;
        const r = wearItem(l.data, level, settings, die);
        if (r) { l.wear = r; n += 1; }
    }
    return n;
}

/** The GM takes the wear back: the original craftsmanship returns, the marker goes */
export function unwearLine(line) {
    if (!line?.wear) return false;
    line.data.system = { ...line.data.system, craftsmanship: line.wear.from };
    line.wear = null;
    return true;
}
