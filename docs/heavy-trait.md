# Heavy (X) — implementation notes (Dark Maledictum house rule)

Task and data: `docs/heavy-trait-claude.md` (data branch `codex/heavy-trait-data`). Not verified in a running Foundry: only unit tests, build and isolated reasoning.

## Data
- `system.heavy` (weapon, armour) = Strength Bonus needed; `system.heavyUnpowered` (armour) = Strength Bonus needed while the power supply is explicitly off. Missing / 0 = no rule. Never derived from class, name, weight or MRG text.
- `system.powered` (armour, `null` = unknown, `true`, `false`): persistent power switch. There is no power management for armour in the system (`rules/powered-device.mjs` lists lamps and suits by name, no power armour), so a switch is offered in the inventory row of an armour with `heavyUnpowered`. Putting the armour away does not switch it off. Unknown = the base value.
- The compendium values come from the data branch and are not changed. The catalogue (`catalog-service.mjs`, `rules/market/catalog.mjs`) carries both fields; the order and copy functions copy `system` as a whole, so the values survive buying, giving and copying.

## Rule (`rules/heavy.mjs`, actor side `combat/heavy-state.mjs`)
Effective Strength Bonus = `actor.characteristics.strength.bonus` read at the moment of the test (natural, Unnatural Strength, active powers like Iron Arm, implants, fatigue as calculated). Below X:
- worn armour: -20 to every Agility based test (skill tests whose characteristic is Agility, Agility tests, Dodge); highest requirement counts once (modifier `heavy`),
- melee weapon: -20 Weapon Skill with this weapon (attack and Parry with it, optional melee mode),
- ranged weapon: -20 Ballistic Skill with this weapon; ignored when braced (checkbox in the attack dialog), with active Suspensors (installed and on) or the talent Bulging Biceps.
Nothing is stored: the modifier is calculated before every test and shown as its own line `heavy`. The -30 of a Heavy weapon that is not braced is not part of this change (the system does not model it).

## Surfaces
Item sheet (field + status line), inventory row (chip `Heavy (X)` with tooltip, power switch), Manufactorum (chip in the list, line in the detail; the status with the chosen buyer, only the requirement without one), attack dialog (line, braced checkbox, modifier), skill dialog (note and modifier), defence choices (Dodge, Parry), Argon interface `game.dh.hud` version 4: `weapons(actor)[].heavy` and `heavyArmour(actor)`. The Argon module itself (separate repository) has to show them: open point.

## Existing items
`game.dh.heavy.offer({ always: true })` (GM) shows a preview and updates items with a unique compendium origin (`_stats.compendiumSource` / `flags.core.sourceId`). Protected: any stored value above 0 and an explicit 0 (flag `heavyManual`, set when a Heavy field is edited on the sheet). Unclear origin (name matches a rule item) is reported and skipped. It is offered once per world at start; running it again changes nothing. Limit: the schema fills a missing value with 0, so an old item that never had the field cannot be told from an explicit 0 except by the flag.

## Bracing and the -30 (DH2 core p. 144, 219; Bulging Biceps p. 123)
Code: `rules/bracing.mjs`, `actions/brace.mjs`, `combat/heavy-state.mjs`.
- A ranged weapon of class Heavy that is not supported: -30 to Ballistic Skill, Semi-Auto Burst and Full Auto Burst are disabled in the action list ("not braced"). Other fire modes remain.
- Supported by: Brace Heavy Weapon (Half Action through the action account, button in the inventory row; flag `bracedWeapon` = weapon id, only valid while that weapon is drawn), talent Bulging Biceps, worn armour with the data op `braced` (Auto-Stabilised: Heavy Power Armour, Adepta Sororitas Power Armour), active Suspensors, or the "braced" tick of the attack dialog.
- Moving the token ends the bracing (a 45 degree pivot is not tracked); putting the weapon away ends it too.
- Heavy (X) and a missing support never add up: an unsupported Heavy-class weapon takes only the -30; a supported ranged weapon ignores Heavy (X); a melee weapon keeps its own -20 (a Parry with it included, in the simple and the optional melee mode).
- Suppressing Fire is not blocked (the order names only Semi-Auto and Full Auto Burst). Initiative is unchanged.
- HUD interface version 5: `weapons()[].brace = { heavyClass, supported, braced, by, blocksAuto, canBrace, penalty }` and `braceWeapon(actor, weaponId)`.
