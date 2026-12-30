/**
 * The three tactical actions (house rules + Core Rulebook p. 396 for Binaric Screech). They are NOT part of `allCombatActions()` (that list feeds the attack dialog).
 * All three are Half Actions with the subtypes Attack AND Concentration. `setting` is the world switch; Binaric Screech needs the ability (NPC entry or PC talent).
 */
export const SCREECH_ABILITY = 'Binaric Screech';

export const TACTICAL_ACTIONS = Object.freeze([
    { id: 'interaction', name: 'Interaction Attack', type: ['Half'], subtype: ['Attack', 'Concentration'], tactical: true, setting: 'interaction', description: 'Compare a social or tricky influence with the target; on a win choose Distract or Hinder.' },
    { id: 'analysis', name: 'Analysis', type: ['Half'], subtype: ['Attack', 'Concentration'], tactical: true, setting: 'analysis', description: 'One test against a difficulty of the GM; on a success choose Weak Point, Predict Attack or Analyse Armour.' },
    { id: 'screech', name: SCREECH_ABILITY, type: ['Half'], subtype: ['Attack', 'Concentration'], tactical: true, setting: 'screech', ability: SCREECH_ABILITY, description: 'A Haywire field at a visible point up to 30 m; radius = Intelligence bonus in metres.' },
]);

export const tacticalByName = (name) => TACTICAL_ACTIONS.find((a) => a.name === name) ?? null;
export const tacticalById = (id) => TACTICAL_ACTIONS.find((a) => a.id === id) ?? null;

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Does the actor own the ability (a talent or trait item with this name)? NPC entry and PC talent are one ability, one button */
export const hasAbility = (itemNames = [], ability = SCREECH_ABILITY) => itemNames.some((n) => norm(n) === norm(ability));
