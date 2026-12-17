/**
 * Macharian Requisition Guide (MRG) data of the Manufactorum (pure, no Foundry).
 * The import package keeps the original texts in `system.description` and `flags.dark-heresy-2nd.mrg` (externalId, purchaseId, priceType, ...).
 * This module reads those flags and never changes them: weapon profiles, trade tags and the pack names.
 * HOUSE_RULE: the DM profiles of the MRG are conversions by the table (flag `conversion`), they are no book values of Dark Heresy.
 */
import { TRADE_TAGS } from './worlds.mjs';

export const MRG_PACKS = Object.freeze({ items: 'mrg-items', curios: 'mrg-curios', services: 'mrg-services', tables: 'mrg-tables' });
/** Packs whose items are NOT goods of the shop (they have a tab of their own, or are handed out by the GM only) */
export const MRG_NON_GOODS = Object.freeze([MRG_PACKS.curios, MRG_PACKS.services]);

export const mrgOf = (raw, scope = 'dark-heresy-2nd') => raw?.flags?.[scope]?.mrg ?? null;

/**
 * Trade tags from the `tagHint` of the package. ONLY the hints that mean the same as a trade tag are mapped; every other hint (weapons, books,
 * explosives, ...) returns null, so the cautious automatic classification of the catalogue decides. Nothing is invented.
 */
const HINT_TAGS = Object.freeze({
    food: ['food'],
    tools: ['tools'],
    technology: ['technology'],
    medicine: ['medicine'],
    protectiveClothing: ['protectiveClothing'],
    clothing: ['clothing'],
    electronics: ['electronics'],
    augmentation: ['augmentation', 'highTechnology'],
});
export const tagsFromHint = (hint) => {
    const tags = HINT_TAGS[hint];
    return tags && tags.every((t) => TRADE_TAGS.includes(t)) ? [...tags] : null;
};

/* -------------------------------------------- */
/*  Weapon profiles                             */
/* -------------------------------------------- */

const strip = (html) => String(html ?? '').replace(/<[^>]*>/g, '\n').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'");
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** "Spray, Shocking, Primitive (7)" -> { spray: true, shocking: true, primitive: 7 } (the keys of `system.special`) */
export function specialFromTraits(text) {
    const out = {};
    for (const part of String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
        const m = /^(.*?)\s*\((\d+)\)$/.exec(part);
        const name = (m ? m[1] : part).trim().replace(/[^A-Za-z0-9 -]/g, '');
        const key = name.split(/[\s-]+/).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join('');
        if (key) out[key] = m ? Number(m[2]) : true;
    }
    return out;
}

/**
 * The profile lines of an item description: `Name · Grip • 1d10 • Rending • DS 1 • Reliable` or `Name (Mode) • 1d10+4 • Impact • DS 0 • 40 m • Spray`.
 * @returns [{ id, label, damage, damageType, penetration, range (m) | null, special, hands }] in the order of the text
 */
export function parseProfiles(description) {
    const out = [];
    for (const line of strip(description).split('\n').map((l) => l.trim()).filter((l) => l.includes(' • '))) {
        const parts = line.split(' • ').map((p) => p.trim());
        if (parts.length < 4) continue;
        const [head, damage, damageType, ds, ...rest] = parts;
        const pen = /^DS\s+(\d+)$/.exec(ds);
        if (!pen || !/^\d*d\d+([+-]\d+)?$/i.test(damage)) continue;
        let range = null;
        if (rest.length && /^\d+\s*m$/.test(rest[0])) range = Number(rest.shift().replace(/\D/g, ''));
        const label = head.includes(' · ') ? head.split(' · ').pop().trim() : (/\(([^)]+)\)\s*$/.exec(head)?.[1] ?? head);
        out.push({ id: slug(label), label, name: head, damage, damageType, penetration: Number(pen[1]), range, special: specialFromTraits(rest.join(', ')), hands: /two-handed/i.test(label) ? 2 : null });
    }
    return out;
}

/**
 * The profiles an item can be bought with. Only a weapon with two or more distinct profile lines has a choice; the profile that matches the
 * stored values of the item is the primary (default) one. Every purchase is ONE purchase (purchaseId), whatever profile it takes.
 * @returns { choice: boolean, profiles: [...], primary: id|null }
 */
export function profilesOf(raw) {
    const profiles = raw?.type === 'weapon' ? parseProfiles(typeof raw.system?.description === 'object' ? raw.system.description?.value : raw.system?.description) : [];
    const unique = profiles.filter((p, i) => profiles.findIndex((q) => q.id === p.id) === i);
    if (unique.length < 2) return { choice: false, profiles: [], primary: null };
    const sys = raw.system ?? {};
    const same = (p) => p.damage === sys.damage && p.damageType === sys.damageType && p.penetration === Number(sys.penetration) && (p.range ?? Number(sys.range)) === Number(sys.range);
    return { choice: true, profiles: unique, primary: (unique.find(same) ?? unique[0]).id };
}

/**
 * The item data with the chosen profile. Copies; the clip, the loaded rounds, the price and every other value stay as they are (no duplicate item,
 * no refilled magazine). An unknown profile id changes nothing and returns null.
 */
export function applyProfile(data, raw, profileId) {
    const { choice, profiles, primary } = profilesOf(raw);
    if (!choice) return profileId ? null : data;
    const p = profiles.find((x) => x.id === (profileId ?? primary));
    if (!p) return null;
    const out = JSON.parse(JSON.stringify(data));
    out.system = { ...out.system, damage: p.damage, damageType: p.damageType, penetration: p.penetration, special: { ...p.special } };
    if (p.range !== null) out.system.range = p.range;
    out.flags = { ...(out.flags ?? {}) };
    const scope = out.flags['dark-heresy-2nd'] ?? {};
    out.flags['dark-heresy-2nd'] = { ...scope, mrg: { ...(scope.mrg ?? {}), profile: p.id, profileLabel: p.label } };
    return out;
}

/** Armour: the rear value of an item (flag `rearAP`), shown as a hint; the sheet calculates the facing by hand (GM decides the direction) */
export const rearArmourOf = (raw) => {
    const v = mrgOf(raw)?.rearAP;
    return Number.isFinite(Number(v)) && v !== null ? Number(v) : null;
};
