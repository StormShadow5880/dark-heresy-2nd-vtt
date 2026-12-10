# Argon combat HUD adapter

Optional surface for the module **Argon - Combat HUD** (Enhanced Combat HUD, `enhancedcombathud`, needs Argon Core). Without that module nothing of this runs: the system only registers a listener for the hook `argonInit`, which Argon fires itself.

## What it shows

| Part | Content |
| --- | --- |
| Portrait | name, Wounds, Fate and Fatigue (Fate and Fatigue only when the actor has them) |
| Drawer | all characteristics and skills; a click rolls with `actor.rollCharacteristic()` / `actor.rollSkill()` (specialist skills once per speciality) |
| Panel Weapons | drawn weapons, a click calls `actor.rollItem()` (the usual attack dialog) |
| Panel Psychic powers | all psychic powers, `actor.rollItem()` |
| Panel Reactions | Dodge and Parry via `actor.rollSkill()`; in a combat the title shows the Reactions left (from the action account, only when that module is on) |

Supported actor types: `acolyte`, `npc`. The rules are not changed: no new rolls, no new settings; the Dark Heresy 2E mode and the opposed melee mode work as before.

**Argon's action counters are not used.** DH2 counts Half and Full Actions (action account, `docs/action-account.md`); Argon counts action / bonus action / reaction. The system keeps counting in its own dialog, the HUD buttons only start the usual dialogs.

## Code

- `src/module/argon/argon-init.mjs`: hook and Argon classes (built inside the hook, because they extend Argon classes).
- `src/module/rules/argon-view.mjs`: pure data selection (`test/argon-view.test.mjs`).
- Texts: `DH2.Argon.*` in `src/lang/en.json` and `de.json`.

## Tested / not tested

- Tested with `node --test`: the data selection (`argon-view`).
- **Not run in Foundry:** the Argon classes (`ARGON.PORTRAIT.PortraitPanel`, `ARGON.DRAWER.DrawerPanel`, `ARGON.MAIN.ActionPanel`, `ARGON.MAIN.BUTTONS.*`) and the `CoreHUD.define…` calls follow the Argon API as known from other adapters and are not checked against an installed Argon. To check in Foundry:
  1. Activate Argon Core and select a token in a combat: does the HUD appear and the "no adapter" warning disappear?
  2. Portrait shows Wounds/Fate/Fatigue; the drawer rolls characteristics and skills.
  3. Weapon and psychic buttons open the attack dialog; Dodge/Parry roll.
  4. Argon Core settings/console: look for `Dark Heresy 2e | Argon adapter could not be registered`.
