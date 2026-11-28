# Unarmed Attack

Source: Dark Heresy 2E Core Rulebook p. 228 (as given for this feature, **not checked against the book in this environment**); Unarmed Specialist p. 132.
Code: `rules/unarmed.mjs` (rules), `Acolyte#unarmedWeapon` (the virtual weapon), `rules/combat-resolution.mjs` / `actions/combat-resolution-manager.mjs` (Parry, re-roll), `rolls/assign-damage-data.mjs` (Fatigue). Tests: `test/unarmed.test.mjs`.

## What it is
- A row **Unarmed Attack** in the Combat tab under *Equipped Weapons*, always present, even with other weapons equipped. It is a **virtual weapon**, built from the character's traits and talents each time
  it is needed: never stored, no weight, no ammunition, nothing to equip, delete or duplicate. Loading, updates and old characters cannot make a second row. The attack button and the damage button work like those of other weapons
  (target, defence, hit zone, damage calculation). Also offered in the weapon list of the token bar attack.
- **Table:** Weapon Skill (value), damage `1d5−3+<current Strength Bonus>`, Impact, Pen 0. The Strength Bonus is **not** written into the formula: the melee damage rules add it once (tested), so no other weapon is affected.
- The former compendium weapon "Unarmed" (also 1d5−3) is not listed a second time in the table (the innate row replaces it); the item itself is untouched in the inventory.

## Rules
- **Fatigue:** when the damage *after* armour (reduced by penetration) and Toughness Bonus is at least the Toughness Bonus of the target (and above 0), the target gains **1 Fatigue**. It is applied by the existing damage application (`AssignDamageData`),
  once per hit and only for a hit that was not avoided; the damage calculation of the card shows it ("Unarmed: ... +1 Fatigue" or "no Fatigue").
- **−20 Weapon Skill** against a target that wields a Melee or Pistol weapon. The dialog row *Target armed (Melee / Pistol)?* shows what was detected (an acolyte with a Melee/Pistol weapon equipped = armed; an acolyte without = not armed)
  and lets the attacker choose *Yes (−20)* / *No*. A target whose state cannot be determined (an NPC or creature without weapon data, a target with Natural Weapons) is **unknown**: no modifier is applied until the attacker chooses. Not applied to every unarmed attack.
- **Parry:** the Parry number on the card is −20 for a defender who is known to be unarmed (an acolyte without an equipped weapon) against an attacker with a Melee weapon (not an unarmed attack). For other defenders the card says that the GM applies it if the defender is unarmed.
- No double armour and no Primitive for the plain attack (not in the section).

## Traits and talents
- **Natural Weapons** (trait): damage 1d10 (+ Strength Bonus), Primitive (7). The card notes that natural weapons cannot be used to Parry (not enforced).
- **Deadly Natural Weapons** (trait): as Natural Weapons without Primitive.
- **Unarmed Specialist** (talent): counts as Deadly Natural Weapons (also for a character with Natural Weapons, FAQ) and the damage may be **re-rolled**: a button *Re-roll damage* on the attack card of the open target row,
  for the attacker or a GM, **once** (claimed before rolling, a repeated message does nothing); the new roll replaces the old one, the modifiers stay, the first result is shown. Righteous Fury of the first roll is **not checked again** (the card says so: the GM decides).
- Several sources never stack: one profile, one source line.
- The texts come from the compendium entries (traits, talent); the 1d10 and Primitive (7) of Natural Weapons are the stored text of the trait.

## Open / untested
Not enforced: no Parry with natural weapons; Righteous Fury after a re-roll. **Untested in Foundry:** the table row, the attack and damage buttons, the virtual weapon in the whole attack flow (a weapon that is not in the inventory), the dialog row, the card button, the socket for players, the Fatigue application on a real target.
