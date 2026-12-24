# Weapon modifications: state and open decisions

Not verified in a real Foundry world. The book (DH2 core p. 162-165) is not available to this project: nothing below was compared with it.

## Built
- `rules/weapon-mod-rules.mjs`: 4 slots, 1 sight, no duplicates, compatibility for all 32 modifications (written from the `upgrades` text of the compendium), self fitting (Trade (Armourer)), self removing (Tech-Use), external fitting/removing, test modifier, real chance. Tests: `test/weapon-mod-rules.test.mjs`.
- Dialog (`actions/weapon-mods-manager.mjs`): slots (n/4, sights), installed modifications with effect text, compatible modifications of the inventory with the real chance, modifications that do not fit (with the reason), collapsible rules text.
- Self fitting: risk dialog, roll, result dialog (a Fate Point can re-roll a failure), consequences only after the accepted result. Failure destroys one piece; 2+ degrees of failure add Unreliable (or remove Reliable); the damage is permanent and noted in the weapon flag `modDamage`.
- External fitting/removing: confirmation text, no test, no payment, no approval, chat log.
- Removing by test: success returns the piece (onto the stack of the same modification), failure destroys it.
- The same action is never run twice (guard against repeated clicks); removing deletes first, then returns.

## Open decisions (need the table's answer, nothing was invented)
1. **Availability modifiers** (`rules/market/acquisition.mjs`) are marked "VERIFY" in the project (recalled, not from a file). The tests of this feature use them.
2. **Sights**: Red-Dot, Telescopic, Preysense, Photo Sight, Omni-Scope count as sights. Targeter does not. Please confirm.
3. **Degrees of failure**: "1 degree" = a failure by less than ten, "2 or more" = by ten or more (shown degrees + 1, as `rules/degrees.mjs`).
4. **Silencer / Warpleech Canister** exclude each other (from the text "without a silencer").
5. **Compatibility** is as written in the compendium text; modifications with unclear text (e.g. Backpack Ammo Supply, Targeter) are as listed there.
6. **Effects that are automated today**: Compact (penetration -1; the text says damage -1: mismatch), Mono, Red-Dot Laser Sight, Custom Grip, Modified Stock, Motion Predictor. All other modifications show their description only (no mechanical effect): Auxiliary Grenade Launcher, Backpack Ammo Supply, Deactivated Safety Features, Expanded Magazine, Exterminator, Fire Selector, Fluid Action, Forearm Weapon Mounting, Melee Attachment, Omni-Scope, Photo Sight, Pistol Grip, Preysense Sight, Quick-Release, Reinforced, Sacred Inscriptions, Silencer, Suspensors, Targeter, Telescopic Sight, Tox Dispenser, Tripod/Bipod, Truesilver Gilding/Weaving, Vox-Operated, Warpleech Canister.
7. **Preview of value changes** is not built: only the effect text is shown (most effects are not numbers).

## Not built yet
- Manufactorum: "assembled (100 %)" and "kit (75 %, +30 acquisition)". The market keys items by compendium uuid and craftsmanship variant; a kit needs its own price, availability stage (+30 = three stages easier), stock key and cart line. This touches catalogue, row view, availability store and order flow and should be one separate package.
- Opening the dialog by context menu or by dropping a modification on a weapon (only the wrench button exists).
- Existing "undo" mechanic: not identified in the code, so not integrated.
