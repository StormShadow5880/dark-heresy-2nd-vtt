
/**
 * The melee rules of the world. The optional "Dark Maledictum - Opposed Melee" mode is retired: melee is always played by the Dark Heresy 2E
 * rules (Dodge and Parry use the Reaction of the round). A stored 'opposed' value of the old world setting is ignored.
 * The code of the opposed mode (rules/opposed-melee.mjs and the branches that ask for mode === 'opposed') stays for now but is never reached.
 */
export const meleeRulesMode = () => 'dh2';

