/**
 * Psychic Phenomena and Perils of the Warp (pure helpers). The tables stay the compendium tables (`results` with a range and the text "Title: body");
 * this module only reads them: it picks the entry for a total, splits the title, notices that a result is the Perils entry, finds the tests the text
 * demands ("a Challenging (+0) Willpower Test") and turns the dice in the text into inline rolls. Nothing in the text is changed or invented.
 */
export const PHENOMENA = 'Psychic Phenomena';
export const PERILS = 'Perils of the Warp';
export const TABLES = Object.freeze({ phenomena: PHENOMENA, perils: PERILS });

/** "Dark Foreboding: A faint breeze ..." -> { title, body } (no colon in the first 60 characters: everything is the body) */
export function parseResult(text) {
    const t = String(text ?? '').replace(/\s+/g, ' ').trim();
    const i = t.indexOf(':');
    return i > 0 && i <= 60 ? { title: t.slice(0, i).trim(), body: t.slice(i + 1).trim() } : { title: '', body: t };
}

/** The entry for a total: below the first range the first entry, above the last the last (a modified roll can leave the table) */
export function pickResult(results = [], total) {
    const list = [...results].filter((r) => Array.isArray(r.range) && r.range.length >= 2).sort((a, b) => a.range[0] - b.range[0]);
    if (!list.length) return null;
    const n = Math.trunc(Number(total));
    if (!Number.isFinite(n)) return null;
    return list.find((r) => n >= r.range[0] && n <= r.range[1]) ?? (n < list[0].range[0] ? list[0] : list[list.length - 1]);
}

/** The result that sends the psyker on to the second table */
export const isPerils = (text) => /^perils of the warp\b/i.test(parseResult(text).title);

const CHARACTERISTICS = {
    'weapon skill': 'weaponSkill', 'ballistic skill': 'ballisticSkill', strength: 'strength', toughness: 'toughness', agility: 'agility',
    intelligence: 'intelligence', perception: 'perception', willpower: 'willpower', fellowship: 'fellowship',
};

/** The tests the text demands: "Challenging (+0) Willpower Test", "Hard (-20) Willpower Test" (the number of the book is used, the word is only a label) */
export function detectTests(body) {
    const out = [];
    const re = /\b([A-Z][a-z]+(?: [A-Z][a-z]+)?) \(([+\-−]\d+)\) (Weapon Skill|Ballistic Skill|Strength|Toughness|Agility|Intelligence|Perception|Willpower|Fellowship) Tests?\b/g;
    for (const m of String(body ?? '').matchAll(re)) {
        const modifier = Number(m[2].replace('−', '-'));
        const key = CHARACTERISTICS[m[3].toLowerCase()];
        if (key && !out.some((o) => o.key === key && o.modifier === modifier)) out.push({ key, modifier, label: `${m[3]} ${modifier >= 0 ? '+' : ''}${modifier}`, difficulty: m[1] });
    }
    return out;
}

/** Dice in an (already escaped) text become inline rolls: "1d5 Rounds" -> "[[/r 1d5]] Rounds". Plain numbers stay. */
export const withInlineRolls = (escaped) => String(escaped ?? '').replace(/\b(\d+d\d+(?:[+\-]\d+)?)\b/g, '[[/r $1]]');

/** The total of the table roll: 1d100 plus a modifier (Warp Conduit adds +30 to the Phenomena roll) */
export const tableTotal = (rolled, modifier = 0) => Math.trunc(Number(rolled) || 0) + Math.trunc(Number(modifier) || 0);

/** Favored by the Warp (DH2 core p. 127): "Roll twice for Psychic Phenomena and choose result." Both spellings of the name. */
export const hasFavoredByTheWarp = (itemNames = []) => itemNames.some((n) => /favou?redbythewarp/.test(String(n ?? '').toLowerCase().replace(/[^a-z]/g, '')));

/** The two rolls of the talent: both are kept, the player takes one of them (index 0 or 1); anything else is refused */
export function chooseOne(options, index) {
    const i = Number(index);
    return Array.isArray(options) && options.length >= 2 && Number.isInteger(i) && i >= 0 && i < options.length ? options[i] : null;
}
