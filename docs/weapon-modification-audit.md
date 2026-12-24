# Weapon modifications: state and open decisions

Not verified in a real Foundry world. The book (DH2 core p. 162-165) is not available to this project: nothing below was compared with it.

## Built
- `rules/weapon-mod-rules.mjs`: 4 slots, 1 sight, no duplicates, compatibility for all 32 modifications (written from the `upgrades` text of the compendium), self fitting (Trade (Armourer)), self removing (Tech-Use), external fitting/removing, test modifier, real chance. Tests: `test/weapon-mod-rules.test.mjs`.
- Dialog (`actions/weapon-mods-manager.mjs`): slots (n/4, sights), installed modifications with effect text, compatible modifications of the inventory with the real chance, modifications that do not fit (with the reason), collapsible rules text.
- Self fitting: risk dialog, roll, result dialog (a Fate Point can re-roll a failure), consequences only after the accepted result. Failure destroys one piece; 2+ degrees of failure add Unreliable (or remove Reliable); the damage is permanent and noted in the weapon flag `modDamage`.
- External fitting/removing: confirmation text, no test, no payment, no approval, chat log.
- Removing by test: success returns the piece (onto the stack of the same modification), failure destroys it.
- The same action is never run twice (guard against repeated clicks); removing deletes first, then returns.

## Decided by the table (checked against the book)
- Availability modifiers: core p. 141, table 5-1 (now in `rules/market/acquisition.mjs`; the VERIFY note there remains only for craftsmanship). Ubiquitous = automatic (kept as a high number), Unique -60 / GM decides.
- Sights: Red-Dot, Telescopic, Preysense, Photo Sight, Omni-Scope. Targeter takes no sight slot.
- Degrees of failure: core p. 24, `1 + tens(roll) - tens(target)`. `rules/degrees.mjs` already has this as `ruleDof = toRuleDegrees(dof)` (the shown `dof` is the plain tens difference, the rule count adds 1). The fitting test uses `ruleDof`, so nothing global changed; a test checks 46/49/50/60 against 45.
- Compact (core p. 162): weight, clip, range halved, damage -1, penetration unchanged, -20 to find the hidden weapon (narrative). Forced removal is a separate special rule and is NOT the same as disassembly (not built yet).
- Silencer and Warpleech Canister exclude each other, both ways. Every route (self, external, dealer) goes through the same check; the bypass skips only the skill test.

## House rule (Dark Maledictum, decided by the table)
Fitting, removing and repairing a WEAPON: Trade (Armourer) +10 or Tech-Use +-0, the availability modifier of the modification on top (repairs: none). Both skills are allowed; the dialog preselects the better chance and the player may change it. Other items are still repaired with Tech-Use only. Tests: `test/weapon-mod-rules.test.mjs`.

## Where the effects live (one source)
- `src/data/weapon-mod-effects.yml`: one entry per modification (the build stops if a modification has no entry or an entry has no modification). Written into the compendium item as `system.effects`.
- `src/module/rules/weapon-mod-model.mjs`: the vocabulary (add / mul / flag / special-remove / manual, `when` conditions) and the calculation. The code never looks at modification names.
- An installed copy takes the definition of its NAME from the compendium, so a correction in the yml reaches every installed copy after the next build. A GM's own item uses its own `system.effects`; to make a copy keep its own list even though a compendium item of that name exists, set the flag `flags.dark-heresy-2nd.customEffects`.
- A modification that is not automated yet carries a `manual` entry: its text is shown in the dialog as a note.
- To change or add an effect: edit the yml, `npm test` (checks completeness and validity), `npm run build`.
- Consumers: attack / damage / penetration / specials (`rules/weapon-modifiers.mjs`), range (`rules/range.mjs`), weight (`documents/item.mjs`), clip size (`actions/ammo-manager.mjs`).

## Open
- Compact clip: the book says "halved", not how it rounds: rounds up (open). Clip already above the new maximum when Compact is fitted is not reduced.
- Forced removal of Compact: rule text needed.

## Overview of all 32 modifications (text from the compendium; nothing invented)
State: DONE = automated, TEXT = description only. Plan: P permanent, S situational (action), A activatable (sheet/HUD), C charges/consumption, N narrative (stays text).

| Modification | Effect (compendium) | State | Plan |
|---|---|---|---|
| Auxiliary Grenade Launcher | fire launcher OR weapon; 45 m, grenade Dam/Pen, indirect; no reload in combat | TEXT | A: second attack profile with a loaded grenade |
| Backpack Ammo Supply | clip x5, no reload in combat | TEXT | P: clip x5; S: block reload in combat |
| Compact | see above | DONE (damage, range, weight, clip) | N: -20 concealment |
| Custom Grip | +5 BS/WS for the owner, -5 for others | DONE (+5; the -5 for others needs an owner notion) | P |
| Deactivated Safety Features | ready another weapon / draw an item in the same action | TEXT | S: action cost |
| Expanded Magazine | clip +half, rounded up | TEXT | P: clip |
| Exterminator | half action, counts as Standard Attack with a flamer | TEXT | A: extra attack profile |
| Fire Selector | swap ammo types without reloading, holds 3 | TEXT | A: ammo switch |
| Fluid Action | Semi-Auto counts +1 DoS; reload +Half Action | DONE (+1 DoS, was already automated by name, now data) | P: reload cost |
| Forearm Weapon Mounting | range -1/3 | DONE (range) | P |
| Melee Attachment | counts as a spear in melee | TEXT | A: melee profile |
| Modified Stock | aim +2 (half) / +4 (full) | DONE | S |
| Mono | loses Primitive, penetration +2 (not with power field active) | DONE (the power-field case is not checked) | S |
| Motion Predictor | +10 BS Semi/Full Auto | DONE | S |
| Omni-Scope | preysense + red-dot + telescopic | DONE (range part only) | S: red-dot, darkness |
| Photo Sight | no darkness penalties | TEXT | S (needs the darkness model: declined earlier) |
| Pistol Grip | one hand without -20, range halved | DONE (range) | S: the one-hand penalty |
| Preysense Sight | no darkness penalties, +20 Perception in the dark | TEXT | S (darkness model) |
| Quick-Release | reload reduced by a Half Action (min Half) | TEXT | P: reload cost |
| Red-Dot Laser Sight | +10 BS single shot | DONE | S |
| Reinforced | weight +20%, +1 damage improvised, destroyed only on 41+ | TEXT | P: weight; S: improvised use |
| Sacred Inscriptions | +10 to Pinning tests | TEXT | S |
| Silencer | hearing tests -20, half distance | TEXT | N |
| Suspensors | Auto-stabilized, always braced | TEXT | P: trait |
| Targeter | final BS penalty reduced by 10 | DONE (ranged) | S |
| Telescopic Sight | ignores long/extreme range penalties with a full-action aim | DONE | S |
| Tox Dispenser | Toxic (2) for one round, 10 uses | DONE (Activate uses 1 of 10 charges and gives Toxic (2); switch off by hand; Refill) | A + C |
| Tripod/Bipod | braced anywhere, 90 degree arc | TEXT | A: braced state |
| Truesilver Gilding | Parry bonus vs Daemonic = 5 x WP bonus | TEXT | S |
| Truesilver Weaving | upgrades ammunition, one clip at a time | TEXT | C: per clip |
| Vox-Operated | fire / mode / ammo by voice | TEXT | N |
| Warpleech Canister | Crippling (2) vs Daemonic, 40 rounds | DONE (Activate; Crippling (2) only against a target with the Daemonic trait; each round fired uses 1 of 40, given back on a refund/re-roll; Refill) | S + C |

Please confirm the plan column (and say which rows to skip) before the effects are built; then they are built in packages (permanent, situational, activatable, charges).

## Charges and active mode
Effects `charges` (max, unit activation | round) and `special-add` with `when: { active, targetTrait }`. The state (active, charges left) is the flag `modState` on the installed item (registered in `rules/state-flags.mjs`, pure logic in `rules/weapon-mod-state.mjs`). Buttons "Activate / Deactivate" and "Refill" are in the modification dialog. A refill has no cost: the book text gives none. The target trait is read from the target's traits at the attack; without a known target Warpleech does not apply.

## Not built yet
- Activatable profiles (Auxiliary Grenade Launcher, Exterminator, Melee Attachment, Fire Selector), the "braced" state (Suspensors, Tripod/Bipod), darkness (Photo Sight, Preysense: declined), action costs and reload cost (Deactivated Safety Features, Quick-Release), Sacred Inscriptions and Truesilver Gilding (tests the sheet does not roll), Reinforced improvised damage: they stay as notes.

- Manufactorum: "assembled (100 %)" and "kit (75 %, +30 acquisition)" (separate package: catalogue, price, availability stage, stock key, cart line).
- Opening the dialog by context menu or by dropping a modification on a weapon.
- The existing "undo" mechanic was not identified in the code.

## Manufactorum: assembled / kit (deferred, design)
Not built: it changes price, availability, stock and the order flow of the market and cannot be tried without Foundry. Design that fits the code: the cart line already carries a variant suffix (`variant#profile`, `manufactorum-window.mjs`); a purchase mode `kit` | `assembled` for weapon modifications would ride on it. One pure function `applyPurchaseMode(entry, mode)` (kit: price x0.75, base stage three stages easier = +30 on the acquisition scale, variant `kit` so availability and stock are separate) used by the window, `order-service.mjs` (`resolveLines`) and `availability-service.mjs`; after an "assembled" purchase a dialog picks the weapon and `installMod(..., { external: true })` fits it without a test; a kit goes to the inventory.

## Rules check against the book (second opinion, GPT, checked with the PDFs and Living Errata v1.1/1.2)
Taken over: craftsmanship modifiers (table 5-2, p.141): Poor +10, Common 0, Good -20, Best -30 (was Good -10, now fixed, no longer unverified); Fluid Action: the extra degree only for the Semi-Auto Burst (was also Swift Attack and Suppressing Fire, fixed); Compact clip rounds up (p.22), as built; Targeter reduces the final penalty by 10, at most to 0 (interpretation), as built; Warpleech: charges per round fired, as built; assembly fails at 2+ degrees: Unreliable / loss of Reliable, as built.
Confirmed as house rules (not in the book): Armourer +10 / Tech-Use as a free choice for fitting and removal, the kit price of 75 %, the stage-easier kit purchase. Book: fitting = Trade (Armourer), removal = Tech-Use, +30 to the acquisition test when the buyer fits it himself.
Still open (not stated in the book): forced removal of Compact (halves range and clip again, damage -2; whether on top of -1 is unclear), whether a failed regular removal counts as forced removal, Warpleech with too little fluid for a whole burst.
