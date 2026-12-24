# Effects in the compendia: survey (state of the audit run)

Counts come from the pack sources (`src/packs/*`): items per pack, items whose description contains numbers or words such as bonus / penalty / reduce / increase ("numeric text" = candidates for an automated effect, not yet checked one by one).

| Pack | Items | Numeric text | Effect data today |
|---|---:|---:|---|
| weapon-mods | 38 | 25 | `src/data/weapon-mod-effects.yml` (all 38 have an entry; 32 DH2 + 6 MRG as notes) |
| ammo | 88 | 6 | `src/data/ammo-effects.yml` (own model, rules/ammo-model.mjs) |
| psychic-powers | 115 | 60 | `src/data/psychic-effects.yml` (autoEffects; 10 Chrono powers deliberately off, unconfirmed) |
| talents | 122 | 66 | rule modules (`talentPlan`), not yet in the data form |
| cybernetics | 34 | 24 | none |
| tools | 65 | 35 | partly `src/data/im-equipment.yml` (IM equipment) |
| attack-specials | 40 | 21 | rule modules (names) |
| traits | 41 | 18 | partly Active Effects (Warp Speed, Possession) |
| armour | 48 | 15 | AP values only |
| armour-mods | 5 | 5 | none |
| consumables / drugs | 39 | 11 | partly `im-equipment.yml` |
| gear | 65 | 15 | partly `im-equipment.yml` |
| weapons | 180 | 15 | stats only; specials as nested items |
| mrg-curios / mrg-services | 211 | 22 | text only (other system) |
| aptitudes, tables, loot-tables | 34 | 0 | not applicable |

## Done in this run: item effects as data (`src/data/item-effects.yml`, `rules/item-effects.mjs`)
Test bonuses (`test-bonus`: skill / speciality / characteristic, optional condition) for 9 DH2 tools, 7 cybernetics and 2 traits, written into `system.effects` at build time and offered in the roll dialog (no condition = pre-ticked, with condition = ticked by hand). The data comes only from the compendium texts (`verified: derived`). Not covered (needs craftsmanship levels, actor-level derivation or another system): Bionic Arm / Legs / Senses / Cerebral Implants, Synthmuscle (Unnatural Strength), AP of cybernetics (already in `armourPoints`), the IM / MRG items (Success Levels) and everything whose text names no test.

### Item sheets: read-only effects panel
Every item sheet of the types weapon modification, cybernetic, tool, gear, backpack, armour, armour modification, consumable, drug, trait, weapon, force field, talent and attack special shows "Effects (read only)": the effect list with the origin (compendium definition of the name / the item's own list / custom / none) and a hint where the rules live in code (talents, attack specials). Ammunition and psychic powers keep their own panels. Code: `rules/item-effect-view.mjs`, `templates/item/partial/effects-panel.hbs`.

### Armour pass (this run)
Armour and fields: `equipped: true` test bonuses (Mould Suit, Power Field x2, Refractor Field) and notes for the rules that need the damage / defence calculation (Flak vs Blast, Obsidian Plate, Icon of the Just, Rosarius, Flare Shield, Conversion Field, Displacer Field, power armour traits). Consumables / drugs (durations and after-effects need a status system), gear and the MRG / IM items (Success Levels) and talents / attack specials (rules in code) are NOT converted: converting them needs new mechanics or a test net for the current code first.

Proposed order for the next packages (each: inventory of the items, effect data file, engine hook, characterisation test): cybernetics, armour + armour modifications, tools and gear, consumables and drugs, traits, then talents (moving the existing `talentPlan` rules into data).
Nothing is changed in these packs yet.

### Cybernetics by craftsmanship (data)
`test-bonus` has an optional `quality: [Poor|Common|Good|Best]`: the bonus counts only for that craftsmanship of the owned item. Entered from core p.180-182 (checked in the rules review): Bionic Arm (Good/Best +10 Agility for delicate work, Best +10 Strength), Bionic Legs (Good/Best +20 Agility to jump), Bionic Senses (Poor -20, Good/Best +10 Awareness), Bionic Respiratory System (Poor -20 Stealth, -10 athletics), Cerebral Implants (Good/Best +20 Logic and Lore), Synthmuscle (Best -10 Agility). Best = Good (interpretation, stated in the book for Best only where it adds something). Everything else (Poor Arm halving Agility and -5 WS/BS, Poor Legs movement, Sprint, Unnatural traits, stat loss of Common Cerebral) is a note: the sheet has no roll hook for these. Bonuses on characteristic tests reach the roll dialog of characteristic / skill tests only, not the attack roll.
