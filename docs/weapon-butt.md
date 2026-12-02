# Weapon Butt (melee attack with a Basic ranged weapon)

Source: the rule as given for this feature (Core Rulebook p. 159-160 improvised weapon / rifle butt, p. 150 Unbalanced and Weapon Training); **not checked against the book in this environment.** Code: `rules/weapon-butt.mjs`, `Acolyte#weaponButt`, `Acolyte#resolveItem`. Tests: `test/weapon-butt.test.mjs`.

## What it is
A **derived, virtual melee weapon** that points to the wielded weapon. It is never stored (no second inventory item, the weapon is not changed), uses no ammunition and exists only for Basic weapons (class Basic); Pistol, Heavy, built-in blades and other cases get no profile.

| Value | Weapon Butt |
|---|---|
| Attack | Weapon Skill (the weapon counts as a Melee weapon, range 1) |
| Damage | 1d10 − 2 + Strength Bonus (the melee damage rules add the bonus exactly once) |
| Type / Pen | Impact / 0 |
| Qualities | Primitive (7), Unbalanced |
| Training | Weapon Training (Low-Tech); without it the general −20 of an untrained weapon (modifier "untrained (Weapon Training Low-Tech)"). Training for the ranged weapon does not replace it. |

Nothing of the ranged profile (damage, Scatter, ammunition, ranged modifiers) is carried over. The character counts as armed (not an Unarmed Attack).

## Use
- Combat tab, overview and NPC weapon panel: a **Weapon Butt** button next to Attack/Damage of every equipped Basic weapon (also for NPCs). It starts the normal attack dialog with the butt selected.
- The normal attack dialog of a Basic weapon lists both profiles (the weapon and its Weapon Butt); the shot stays unchanged.
- Everything after that is the regular melee flow: target required, melee range, action account, attack card ("<Weapon> (Weapon Butt)", modifiers listed), defence (DH2 mode: Evasion; optional mode: the existing comparison), hit location, armour, Toughness, damage. Primitive (7) works on the damage dice through the central rule.
- Unbalanced: **no Lightning Attack** (Swift Attack stays possible); **−10 when parrying with this profile** (`weaponParryModifier`).

## Not done / open
- **Parrying with the Weapon Butt** is not offered as a defence choice (no rule given for it): the −10 is stored in the profile and applies if that is ever added.
- No two-weapon attack with a Weapon Butt (the section is hidden for it).
- Feral World's Low-Tech Primitive change is not applied to the butt.
- The open rule of the optional melee mode (failed single tests, several hits) is not touched.
- Untested in Foundry: the buttons, the dialog list, the card, the NPC panel.
