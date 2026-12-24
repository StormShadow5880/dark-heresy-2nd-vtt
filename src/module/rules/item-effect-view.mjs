/**
 * Read-only view of the effects of an item (pure): what the item sheet shows, where the list comes from and whether the item has effect data at all.
 * Weapon modifications use rules/weapon-mod-model.mjs, ordinary items rules/item-effects.mjs; ammunition and psychic powers have their own panels;
 * talents and attack specials still have their rules in the system code (by name), which the view says openly.
 */
import * as WM from './weapon-mod-model.mjs';
import * as IE from './item-effects.mjs';

export const CODE_RULED = Object.freeze(['talent', 'attackSpecial']);
/** Item types whose sheet shows the panel */
export const SHOWN_TYPES = Object.freeze(['weaponModification', 'cybernetic', 'tool', 'gear', 'backpack', 'armour', 'armourModification', 'consumable', 'drug', 'trait', 'weapon', 'forceField', 'talent', 'attackSpecial']);
export const OWN_PANEL = Object.freeze(['ammunition', 'psychicPower']);
const SCOPE = 'dark-heresy-2nd';

/**
 * @returns {null | { source: 'compendium'|'item'|'custom'|'none'|'code', rows: {text, manual, verified}[] }}
 * null = the sheet has its own panel (or the type has no effects)
 */
export function effectView(item, { wmDefaults = new Map(), itemDefaults = new Map() } = {}) {
    if (!item || OWN_PANEL.includes(item.type) || !SHOWN_TYPES.includes(item.type)) return null;
    if (CODE_RULED.includes(item.type)) return { source: 'code', rows: [] };
    const weaponMod = item.type === 'weaponModification';
    const model = weaponMod ? WM : IE;
    const defaults = weaponMod ? wmDefaults : itemDefaults;
    const own = Array.isArray(item.system?.effects) ? item.system.effects : [];
    const list = model.effectsOf(item, defaults);
    let source = 'none';
    if (item.flags?.[SCOPE]?.customEffects) source = 'custom';
    else if (defaults.has(item.name)) source = 'compendium';
    else if (own.length) source = 'item';
    return { source, rows: list.map((e) => ({ text: model.describe(e), manual: e.op === 'manual', verified: e.verified ?? '' })) };
}
