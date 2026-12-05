/**
 * Visual effects: which action gets which animation (pure, no Foundry, no Sequencer).
 *
 * Every asset is a Sequencer database key of JB2A Free (module "JB2A_DnD5e", checked against its file dev/dist/animations_flat.json,
 * version 0.9.4). A slot lists CANDIDATES: the first one that the installed database knows is used, so an older or newer JB2A
 * version does not break anything, and a missing asset only drops that part of the effect.
 *
 * To add an effect (Bolter, Autogun, melee, Barrage, Storm, healing ...): add an entry to EFFECTS and a rule to EFFECT_RULES.
 */

export const REQUIRED_MODULES = { sequencer: 'sequencer', jb2a: 'JB2A_DnD5e' };

/**
 * kind: 'projectile' (source -> target, then an impact on a hit), 'area' (at a point, sized to a radius in metres) or 'aura' (on the caster)
 */
export const EFFECTS = {
    laser: {
        label: 'Las weapon (red energy beam)',
        kind: 'projectile',
        muzzle: ['jb2a.muzzle_flash.single.01.yellow'],
        shot: ['jb2a.lasershot.red', 'jb2a.lasershot.orange'],
        impact: ['jb2a.impact.007.orange', 'jb2a.impact.005.orange', 'jb2a.impact.001.blue'],
    },
    psychicBolt: {
        label: 'Psychic Bolt (warp energy)',
        kind: 'projectile',
        shot: ['jb2a.eldritch_blast.purple', 'jb2a.magic_missile.purple', 'jb2a.energy_beam.normal.bluepink.02'],
        impact: ['jb2a.impact.003.blue', 'jb2a.impact.001.blue'],
    },
    psychicBlast: {
        label: 'Psychic Blast (warp explosion)',
        kind: 'area',
        shot: ['jb2a.eldritch_blast.purple', 'jb2a.magic_missile.purple'],
        ring: ['jb2a.magic_signs.circle.02.illusion.complete.dark_purple', 'jb2a.magic_signs.circle.02.illusion.complete.purple'],
        burst: ['jb2a.explosion.04.blue', 'jb2a.explosion.02.blue', 'jb2a.explosion.01.orange'],
    },
    // Psychic Barrage: a volley of bolts
    psychicBarrage: {
        label: 'Psychic Barrage (volley of warp bolts)',
        kind: 'projectile',
        shot: ['jb2a.magic_missile.purple', 'jb2a.eldritch_blast.purple'],
        impact: ['jb2a.impact.003.blue', 'jb2a.impact.001.blue'],
    },
    // Psychic Storm: crackling energy
    psychicStorm: {
        label: 'Psychic Storm (warp lightning)',
        kind: 'projectile',
        shot: ['jb2a.chain_lightning.primary.blue', 'jb2a.energy_beam.normal.bluepink.02'],
        impact: ['jb2a.impact.002.blue', 'jb2a.impact.001.blue'],
    },
    // A power without damage that works on one target (Dominate, Terrify ...): a thread of will from the psyker to the target
    psychicMind: {
        label: 'Psychic power on a target (thread of will)',
        kind: 'projectile',
        shot: ['jb2a.energy_strands.range.standard.purple.01', 'jb2a.energy_beam.normal.bluepink.02'],
        impact: ['jb2a.icon.horror.purple', 'jb2a.impact.003.blue'],
    },
    // A power the psyker works on himself or his surroundings (no target): a sigil of the discipline under the psyker
    psychicSelf: {
        label: 'Psychic power on the psyker (sigil and flash)',
        kind: 'aura',
        cast: ['jb2a.cast_generic.02.blue', 'jb2a.cast_generic.01.yellow'],
    },
    // A power that takes effect in an area without damage (domes, fields, wards): the sigil of the discipline at the chosen point
    psychicZone: {
        label: 'Psychic power on an area (sigil at the point)',
        kind: 'area',
        cast: ['jb2a.cast_generic.02.blue', 'jb2a.cast_generic.01.yellow'],
    },
};

/**
 * The sigil (JB2A magic circle) of a discipline: its school and colours. A power outside these gets the plain flash only.
 * Only JB2A Free keys that exist; the first candidate of the installed database is used.
 */
export const DISCIPLINE_SIGIL = {
    telepathy: ['enchantment.complete.pink', 'enchantment.complete.dark_pink'],
    divination: ['divination.complete.blue', 'divination.complete.dark_blue'],
    astropath: ['divination.complete.dark_blue', 'divination.complete.blue'],
    pyromancy: ['evocation.complete.red', 'evocation.complete.dark_red'],
    telekinesis: ['transmutation.complete.yellow', 'transmutation.complete.dark_yellow'],
    biomancy: ['necromancy.complete.green', 'necromancy.complete.dark_green'],
    chrono: ['conjuration.complete.yellow', 'conjuration.complete.dark_yellow'],
    'sanctic daemonology': ['abjuration.complete.blue', 'abjuration.complete.dark_blue'],
    'malefic daemonology': ['necromancy.complete.dark_green', 'necromancy.complete.green'],
    'void frost': ['abjuration.complete.dark_blue', 'abjuration.complete.blue'],
    minor: ['illusion.complete.purple', 'illusion.complete.dark_purple'],
};

/** Sequencer keys of the sigil of a discipline (candidates, best first); the default is the illusion circle */
export function sigilFor(discipline) {
    const parts = DISCIPLINE_SIGIL[String(discipline ?? '').trim().toLowerCase()] ?? DISCIPLINE_SIGIL.minor;
    return parts.map((p) => `jb2a.magic_signs.circle.02.${p}`);
}

/**
 * Which animation a psychic power gets, from its type and what it works on (pure).
 * @param {object} i { attackType, hasDamage, kind ('self'|'single'|'barrage'|'storm'|'blast'|'unspecified'), hasTarget, hasPoint }
 * @returns {'psychicBolt'|'psychicBarrage'|'psychicStorm'|'psychicBlast'|'psychicMind'|'psychicSelf'|'psychicZone'|null}
 */
export function powerEffectFor({ attackType = '', hasDamage = false, kind = 'unspecified', hasTarget = false, hasPoint = false } = {}) {
    const type = String(attackType).toLowerCase().replace(/-/g, ' ');
    if (hasDamage) {
        if (type === 'psychic blast') return 'psychicBlast';
        if (type === 'psychic barrage') return 'psychicBarrage';
        if (type === 'psychic storm') return 'psychicStorm';
        return 'psychicBolt';
    }
    if (hasPoint || kind === 'blast') return hasPoint ? 'psychicZone' : null;
    if (kind === 'self') return 'psychicSelf';
    if (hasTarget) return 'psychicMind';
    // no target and nothing chosen: the power is worked by the psyker himself
    return 'psychicSelf';
}

/** Rules: the first rule that matches decides. `attack` is { weapon: {type, name, class}|null, power: {attackType, name}|null } */
export const EFFECT_RULES = [
    { effect: 'laser', match: ({ weapon }) => String(weapon?.type ?? '').toLowerCase() === 'las' },
    { effect: 'psychicBolt', match: ({ power }) => ['psychic bolt', 'psychic-bolt'].includes(String(power?.attackType ?? '').toLowerCase()) },
    { effect: 'psychicBarrage', match: ({ power }) => String(power?.attackType ?? '').toLowerCase() === 'psychic barrage' },
    { effect: 'psychicStorm', match: ({ power }) => String(power?.attackType ?? '').toLowerCase() === 'psychic storm' },
    { effect: 'psychicBlast', match: ({ power }) => String(power?.attackType ?? '').toLowerCase() === 'psychic blast' },
];

/** @returns {string|null} key of EFFECTS, or null if the action has no effect */
export function effectFor(attack) {
    return EFFECT_RULES.find((rule) => rule.match(attack ?? {}))?.effect ?? null;
}

/** First candidate the database knows, or null */
export function resolveAsset(candidates, exists) {
    for (const key of candidates ?? []) {
        try {
            if (exists(key)) return key;
        } catch {
            // an unknown key is simply not available
        }
    }
    return null;
}

/** Diameter of a blast in grid squares: radius and grid distance are in the same unit (metres) */
export function blastDiameterInSquares(radius, gridDistance) {
    const r = Number(radius);
    const g = Number(gridDistance);
    if (!Number.isFinite(r) || r <= 0 || !Number.isFinite(g) || g <= 0) return null;
    return (2 * r) / g;
}

/**
 * Does a result of the attack card deserve an impact animation? Only if damage was really applied: a miss, a prevented hit or a
 * successful evasion shows none.
 */
export function showsImpact(entry) {
    if (!entry || entry.state !== 'done') return false;
    if (entry.outcome?.missed) return false;
    const r = entry.result;
    if (!r) return false;
    // applyHits() returns the hits that were really applied: none left means everything was prevented
    return Array.isArray(r.hits) && r.hits.length > 0;
}

/** World settings with an audio file per effect (empty = silent). The impact sound plays with the impact of a real hit. */
export const SOUND_SETTINGS = {
    laser: { key: 'vfx-sound-laser', name: 'Sound: Las weapon shot' },
    psychicBolt: { key: 'vfx-sound-psychicBolt', name: 'Sound: Psychic Bolt' },
    psychicBlast: { key: 'vfx-sound-psychicBlast', name: 'Sound: Psychic Blast explosion' },
    impact: { key: 'vfx-sound-impact', name: 'Sound: impact of a hit' },
};
export const SOUND_VOLUME_SETTING = 'vfx-sound-volume';

/** A usable audio path from a setting value, or '' */
export const cleanSoundPath = (value) => (typeof value === 'string' && /\.(ogg|oga|mp3|wav|flac|webm|m4a|aac)$/i.test(value.trim()) ? value.trim() : '');
