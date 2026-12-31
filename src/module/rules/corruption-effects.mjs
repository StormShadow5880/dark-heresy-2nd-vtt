/**
 * What a Malignancy or Mutation does by itself (pure). Only what can be computed without a doubt: a loss or gain of a characteristic (rolled ONCE, then
 * kept) and traits that follow the Corruption Bonus. Everything else stays the text of the item (the GM and the player apply it); `auto: false` entries
 * are listed in docs/corruption.md. Matched by the name of the table entry, lower case.
 */
import { corruptionBonus } from './corruption-track.mjs';

/** stat: characteristic -> number or dice ("-1d10"); traits: { name, base | cb | cbHalf } (level = base, or CB times `cb`, or half CB rounded up) */
export const ENTRY_EFFECTS = {
    palsy: { stat: { agility: '-1d10' } },
    'dark-hearted': { stat: { fellowship: '-1d10' } },
    morbid: { stat: { intelligence: '-1d10' } },
    'wasted frame': { stat: { strength: '-1d10' } },
    'poor health': { stat: { toughness: '-1d10' } },
    'malign sight': { stat: { perception: '-1d10' } },
    'swollen brute': { stat: { strength: 10, toughness: 10 }, note: 'The Agility bonus is reduced by 1 for movement: not calculated, the GM applies it.' },
    'razor fangs': { stat: { fellowship: '-1d5' }, note: 'The unarmed attack (1d5+CB Rending, Pen 2) is not created.' },
    'bestial hide': { traits: [{ name: 'Natural Armour', base: 2 }] },
    'unnatural arms': { traits: [{ name: 'Multiple Arms', cb: 1 }] },
    'sightless orbs': { traits: [{ name: 'Blind', base: 0 }, { name: 'Unnatural Senses', cb: 10 }] },
    'excessive legs': { traits: [{ name: 'Quadruped', cbHalf: true }] },
    wings: { traits: [{ name: 'Flyer', cb: 2 }] },
    'serpentine tail': { traits: [{ name: 'Crawler', base: 0 }], note: 'The unarmed tail attack (1d10 Impact) is not created.' },
    'the warp made manifest': { traits: [{ name: 'Daemonic', cb: 1 }, { name: 'Fear', base: 2 }, { name: 'From Beyond', base: 0 }, { name: 'Warp Instability', base: 0 }], note: 'Willpower in place of any other characteristic is not automated.' },
};

export const effectOf = (name) => ENTRY_EFFECTS[String(name ?? '').trim().toLowerCase()] ?? null;

/** The level of a trait at this Corruption total */
export function traitLevel(spec, corruption) {
    const cb = corruptionBonus(corruption);
    if (spec.cbHalf) return Math.ceil(cb / 2);
    if (spec.cb) return cb * spec.cb;
    return Number(spec.base) || 0;
}

/**
 * The plan of an entry: the characteristic changes (dice rolled here, once) and the traits.
 * @param dice {(formula: string) => number} rolls "1d10" (positive total)
 */
export function entryPlan(name, { corruption = 0, dice = () => 0 } = {}) {
    const fx = effectOf(name);
    if (!fx) return { auto: false, stat: {}, traits: [], note: '' };
    const stat = {};
    for (const [k, v] of Object.entries(fx.stat ?? {})) {
        if (typeof v === 'number') stat[k] = v;
        else { const m = /^(-?)(\d+d\d+)$/.exec(v); stat[k] = (m[1] ? -1 : 1) * dice(m[2]); }
    }
    return { auto: true, stat, traits: (fx.traits ?? []).map((t) => ({ name: t.name, spec: t, level: traitLevel(t, corruption) })), note: fx.note ?? '' };
}
