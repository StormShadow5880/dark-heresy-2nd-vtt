/**
 * Passive bonuses of equipment (Imperium Maledictum, pp. 143-151) as optional, named degrees of success on a test (pure).
 * An IM "+n EG" (Erfolgsgrade) is a bonus on the DEGREES, not on the target number: it changes the result of a SUCCESSFUL test and never the
 * target (rules/degrees.mjs; a failed test stays failed). The DH2 skill list has no Fortitude or Discipline: the IM tests are mapped to the
 * characteristic test that the DH2 rules use for the same thing (Fortitude -> Toughness, Discipline (Fear) -> Willpower), Stealth is the same skill.
 * Every bonus is chosen in the roll dialog (the conditions need a human judgement: gas, standing still, approval of the GM), never applied silently.
 * Psy Focus (IM +1 EG Psychic Mastery vs DH2 +10 Focus Power), the gas mask and the photo visor need advantage/disadvantage or an automatic
 * success and are not part of this module.
 */
import { toRuleDegrees } from './degrees.mjs';

export const ITEM_BONUSES = Object.freeze([
    { id: 'filtration-plugs', item: 'Filtration Plugs', degrees: 2, test: { char: 'toughness' }, condition: 'Nur gegen schädliche Gase, die Filter wirken beim Atmen durch die Nase. Kein Schutz vor Sauerstoffmangel.', page: 144 },
    { id: 'cameleoline-cloak', item: 'Cameleoline Cloak', degrees: 2, test: { skill: 'stealth' }, condition: 'Nur wenn du dich in deinem Zug nicht bewegt hast. Bewegung oder ein lautes Geräusch beendet den Effekt.', page: 143 },
    { id: 'holy-icon', item: 'Holy Icon', degrees: 1, test: { char: 'willpower' }, condition: 'Nur Furchtproben und nur mit Freigabe der SL (ausreichender Glaube).', page: 148 },
]);

const norm = (s) => String(s ?? '').trim().toLowerCase();

/** The bonuses the character can choose for this test: the item is owned and the test fits. `itemNames`: names of the owned items */
export function applicableItemBonuses(itemNames = [], { skillKey = null, charKey = null } = {}) {
    const owned = new Set(itemNames.map(norm));
    return ITEM_BONUSES.filter((b) => owned.has(norm(b.item)) && ((b.test.skill && b.test.skill === skillKey) || (b.test.char && !skillKey && b.test.char === charKey)));
}

/** Adds the chosen degrees to a successful result; a failed test is left alone (and says so). Each bonus counts once, a second selection of the same id is ignored. */
export function applyItemBonuses(result, chosen = [], available = ITEM_BONUSES) {
    const out = { ...result, ruleDos: result.ruleDos, notes: [] };
    const seen = new Set();
    for (const id of chosen) {
        const b = available.find((x) => x.id === id);
        if (!b || seen.has(id)) continue;
        seen.add(id);
        if (!result.success) { out.notes.push(`${b.item}: +${b.degrees} EG ohne Wirkung, der Test ist fehlgeschlagen`); continue; }
        out.dos += b.degrees;
        out.notes.push(`${b.item}: +${b.degrees} Erfolgsgrade (IM S. ${b.page})`);
    }
    out.ruleDos = out.success ? toRuleDegrees(out.dos) : 0;
    return out;
}
