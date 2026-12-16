/**
 * Tactica Imperialis: features of a creature from a plain snapshot of its game data (pure). The Foundry side builds the snapshot.
 * A feature the data does not carry is `null` (unknown), never 0. Passive effects count once, alternative attacks are not added up.
 */
import { FEATURES } from './threat.mjs';

/** DOCUMENTED reference defender for the expected damage (house rule): armour 4, Toughness Bonus 3 */
export const REFERENCE_DEFENDER = Object.freeze({ armour: 4, toughnessBonus: 3 });

const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

/** Average, maximum and unparsed rest of a damage formula such as "1d10+5" ("2d10" / "12" / "1d10+SB" -> unparsed token) */
export function parseDamage(formula, bonuses = {}) {
    const text = String(formula ?? '').replace(/\s+/g, '').toUpperCase();
    if (!text) return null;
    let avg = 0;
    let max = 0;
    let ok = true;
    for (const part of text.match(/[+-]?[^+-]+/g) ?? []) {
        const sign = part.startsWith('-') ? -1 : 1;
        const body = part.replace(/^[+-]/, '');
        const dice = body.match(/^(\d*)D(\d+)$/);
        if (dice) {
            const n = Number(dice[1] || 1);
            const s = Number(dice[2]);
            avg += sign * (n * (s + 1)) / 2;
            max += sign * n * s;
        } else if (/^\d+(\.\d+)?$/.test(body)) {
            avg += sign * Number(body);
            max += sign * Number(body);
        } else if (isNum(bonuses[body])) {
            avg += sign * Number(bonuses[body]);
            max += sign * Number(bonuses[body]);
        } else ok = false;
    }
    return ok ? { avg, max } : null;
}

const has = (list, re) => (list ?? []).filter((n) => re.test(String(n.name ?? n)));

/**
 * @param s snapshot: { characteristics: {ws,bs,s,t,ag,wp: total}, bonus: {S,T,Ag}, wounds, armour: [values] | null, weapons: [{name, damage, penetration, attackBonus, type: 'melee'|'ranged', skill, rof: {single,burst,full}}],
 *                      evasion: number|null, traits: [{name, level}], talents: [{name}], effects: [name], psyRating, movement: number|null, unnatural: number }
 */
export function extractFeatures(s) {
    const f = {};
    for (const [area, names] of Object.entries(FEATURES)) f[area] = Object.fromEntries(names.map((n) => [n, null]));
    const weapons = (s.weapons ?? []).map((w) => ({ w, dmg: parseDamage(w.damage, { SB: s.bonus?.S, S: s.bonus?.S, TB: s.bonus?.T }), skill: isNum(w.skill) ? Number(w.skill) : null, pen: isNum(w.penetration) ? Number(w.penetration) : 0 }));
    // OFFENSE: the best single weapon (alternative attacks are not added up) against the documented reference defender
    let best = null;
    for (const x of weapons) {
        if (!x.dmg || x.skill === null) continue;
        const hit = Math.max(0, Math.min(95, x.skill + (Number(x.w.attackBonus) || 0))) / 100;
        const soak = Math.max(0, REFERENCE_DEFENDER.armour - x.pen) + REFERENCE_DEFENDER.toughnessBonus;
        const expected = hit * Math.max(0, x.dmg.avg - soak);
        if (!best || expected > best.expected) best = { expected, hit, max: x.dmg.max, pen: x.pen, rof: x.w.rof };
    }
    if (best) {
        f.offense.expectedDamage = best.expected;
        f.offense.hitChance = best.hit;
        f.offense.maxDamage = best.max;
        f.offense.penetration = best.pen;
    }
    // DEFENSE
    if (isNum(s.wounds)) f.defense.wounds = Number(s.wounds);
    if (Array.isArray(s.armour) && s.armour.length) f.defense.armour = s.armour.reduce((a, b) => a + Number(b || 0), 0) / s.armour.length;
    if (isNum(s.bonus?.T)) f.defense.toughnessBonus = Number(s.bonus.T);
    if (isNum(s.evasion)) f.defense.evasion = Number(s.evasion);
    // ECONOMY: the highest number of attacks of one turn (single weapon), reactions and extra actions from traits / talents
    const names = [...(s.traits ?? []), ...(s.talents ?? [])];
    const extra = new Set(has(names, /(extra|additional|bonus) (action|attack)|swift attack|lightning attack|multiple attacks|double (strike|attack)/i).map((n) => String(n.name).toLowerCase()));
    if (best?.rof) f.economy.attacksPerRound = Math.max(1, Number(best.rof.full) || 0, Number(best.rof.burst) || 0, Number(best.rof.single) || 1);
    f.economy.extraActions = extra.size;
    f.economy.reactions = new Set(has(names, /(extra|additional) reaction|lightning reflexes|step aside|counter ?attack/i).map((n) => String(n.name).toLowerCase())).size;
    // SPECIAL: distinct traits (each once), distinct active effects, regeneration, fear, psy rating
    const traitNames = new Set((s.traits ?? []).map((t) => String(t.name ?? '').toLowerCase()).filter(Boolean));
    f.special.traitCount = traitNames.size;
    f.special.activeEffects = new Set((s.effects ?? []).map((e) => String(e).toLowerCase())).size;
    f.special.regeneration = has(s.traits, /regenerat/i).length ? 1 : 0;
    const fear = (s.traits ?? []).find((t) => /^fear/i.test(String(t.name ?? '')));
    f.special.fear = fear ? Number(fear.level) || 1 : 0;
    if (isNum(s.psyRating)) f.special.psyRating = Number(s.psyRating);
    // MOBILITY
    if (isNum(s.movement)) f.mobility.movement = Number(s.movement);
    f.mobility.control = new Set(has(names, /grapple|entangle|stun|paraly|immobil|pin(ning)?|bind|snare|hold/i).map((n) => String(n.name).toLowerCase())).size;
    f.mobility.flying = has(s.traits, /^flyer|^hover|^fly/i).length ? 1 : 0;
    // what could not be evaluated: abilities of the creature that the method does not read
    const unevaluated = [...traitNames].filter((t) => !/fear|regenerat|flyer|hover|fly|unnatural|natural|armour|size|brutal/i.test(t)).slice(0, 12);
    return { features: f, unevaluated };
}
