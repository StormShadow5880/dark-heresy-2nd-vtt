# Tactica Imperialis (GM encounter planning)

GM only. Open it with the compass button in the token tools of the scene controls, with `game.dh.tactica.open()`, or with **Calculate threat** on the header of an NPC sheet.
Nothing in it needs a running combat. Branch: `claude/tactica-imperialis`.

## Inventory (what the code really uses)

| Topic | Result |
|---|---|
| Foundry | system.json: minimum 13, verified 14.369. ApplicationV2 + `DialogV2`, no core change, no Argon dependency. |
| UI pattern | Same as the Manufactorum: `ApplicationV2` with `_renderHTML` / `_replaceHTML`, dark colours `#1B1B1B / #242424 / #E5E1D8 / #C4A962`, inline CSS. |
| Localisation | `DH2.Tactica.*` in `src/lang/de.json` and `en.json`, written by `scripts/tactica/texts.mjs`; `test/tactica-lang.test.mjs` checks both languages and every key used by the code. |
| Spent XP | `actor.system.experience.used` (read from `_source`). Refunds of the XP rollback (`rules/xp-rollback.mjs`) already lower it. `experience.total` / `available` are not used. Missing / non-numeric = missing, a real 0 is accepted. |
| Player characters | actors of type `acolyte` with a player owner or assigned as `user.character`. Connected players: active non-GM users and their assigned character. |
| NPC fields | actor type `npc`: `system.faction`, `system.subfaction`, `system.type` (used as the role when it is `troop`, `elite` or `master`), `system.threatLevel` (the only TV field; `0` is the template default and means **unrated**). |
| Compendia | the system ships no actor pack. World actors and every readable Actor compendium are indexed with `getIndex({fields})`; full documents are loaded on demand. |
| Rights | all plans, GM values, group templates and imported reference profiles live in a **JournalEntry with default ownership NONE** (like the Manufactorum), flags `tactica-private` / `tactica`. A player's client never receives it; every read and write also checks `game.user.isGM`. |
| Token flags | `flags.dark-heresy-2nd.tactica` on created tokens holds only plan id, wave, entry UUID and copy index (no TV, no notes). |
| Combat | `combat.flags.dark-heresy-2nd.tacticaPlans` (registered in `rules/state-flags.mjs`). |

## Terms and origin of a value

- **TT (Threat Threshold)** = group budget. **TV (Threat Value)** = value of one NPC. **Troop, Elite, Master** = roles, set independently of the TV.
- Every TV shows its origin: *Rulebook* (only a value of the checked reference list), *Campaign* (an entry on the actor), *GM value* (separate, stored per UUID in the private journal), *Estimate*. A number alone never proves an official source.
- A **GM value** never changes the actor: the original value stays and can be restored (also for read-only compendia, the value is kept per UUID).

## Rule basis and house rules

Rule basis: Dark Heresy 2, core rulebook (English), chapter XII, p. 382-383, table 12-1 (factor by the average of spent XP, 14 levels), group TT = factor x number of PCs. The unrounded average decides the level.

**House rules (Dark Maledictum extensions, marked in the UI):** the fixed goal levels (Trivial 30, Light 50, Moderate 75, Balanced 100, Hard 120, Very hard 140, Extreme 160 percent of the group TT), commercial rounding of the final goal, the comparison limits (<40 trivial, >=40 light, >=65 moderate, >=85 balanced, >105 hard, >125 very hard, >150 extreme), waves, warnings, and the creature estimate.

## The method (one way, always the same)

1. Spent XP of the chosen characters -> average (unrounded) -> table level -> **factor** (table 12-1).
2. **Group TT** = factor x number of characters.
3. **Goal** = group TT x the percentage of the chosen level (fixed levels, no free percentage, no second mode, no circumstances); only the final result is rounded.
4. **Enemies**: the sum of the TV of the enemies against the goal. Utilisation refers to the goal, the real difficulty to the unchanged group TT; both are labelled. An unrated enemy (TV 0) makes the sum incomplete: no verdict.

Older plans (free percentage, table-level mode, circumstances) are mapped to the nearest fixed level when they are opened or imported, otherwise to *Balanced*; the circumstances value is dropped.

## GM guide

1. **Party**: tick the characters (All, None, Connected players, Last group, saved group templates). Spent XP, average, factor and group TT follow at once. A manual XP value only counts in the planner, is marked and can be reset. Wounds / fatigue can be shown; they never change the budget.
2. **Enemies**: search, filter (faction, type, role, TV range, source, favourites, own creatures, fits the rest) and add one copy with the plus button. The name opens a preview (sheet link, analysis). An enemy without TV stays unrated: the total reads e.g. "38 known points + 2 unrated enemies" and gets no verdict.
3. **Encounter**: choose the goal level. Waves (name, trigger: start, round X, manual); a round trigger only asks the GM, the wave is activated after confirmation. Planned total, active threat and reserve are shown apart.
4. **Save / open / duplicate / import / export / delete** in the menu. Loading shows what changed since saving; recalculating is a deliberate choice. Import checks format, version and numbers and never overwrites a plan of the same name.
5. **Prepare scene**: preview with scene, wave, placement and visibility (hidden by default). Only after confirming, tokens are created (compendium actors are imported into the folder *Tactica Imperialis* once). **Add to combat** adds each token exactly once; no combat is started and no initiative rolled.
6. **Combat Tracker**: a foldable GM-only row with group TT, start value, active TV, reserve and PC / NPC count. Every token counts on its own; defeated enemies are left out and counted again on return.

## Threat analysis (creature estimate)

Procedure for the table: [`tactica-enemy-guide.md`](tactica-enemy-guide.md).

Method (house rule, `threat.mjs` / `extract.mjs`): five areas (offence 30, defence 30, action economy 15, special abilities 30, mobility and control 10 percent, starting values). Features come from game data: expected damage of the best single weapon against a documented reference defender (armour 4, Toughness Bonus 3), hit chance, wounds, armour, evasion, attacks, extra actions, reactions, distinct traits and effects, regeneration, fear, psy rating, movement, control, flying. Missing fields are `null`, never 0; passive effects count once; alternative attacks are not added. Features are scaled by the range of the reference stock; per area the mean absolute difference is taken, then the weighted total distance. At least three comparable independent profiles (one per variant family) and 60 % covered feature weight are needed; the estimate is the similarity-weighted median TV of up to five profiles. **Masters**: with at least five Master references the estimate is a linear trend of TV over the power score (weighted mean of the scaled areas) of the Master profiles, which can exceed the neighbours' range; the range shown is the estimate plus or minus the residual of the fit. Without that, only references and manual rating are offered.

"Apply to encounter" changes only the plan; "Save as GM value" stores a separate value; "Reset to original" removes it. An estimate saved as a GM value is marked outdated when the actor's features change.

### Points table per role (second estimate)

`points.mjs`: TV = base value of the role + points per criterion (expected damage per round, wounds, armour + Toughness Bonus, traits, psy rating, fear, extra actions + reactions), each criterion scaled to the largest value of the references. Base values and points are **fitted to the imported official reference profiles** (non-negative least squares with a small ridge term; more of a criterion never lowers the TV), so nothing is invented. At least 10 official profiles and a set role are needed; criteria without data count 0 points. The analysis shows the value with the full breakdown (base + points per criterion) and a button to take it as the final TV; it does not replace the comparison estimate, both are shown. On the 20 core rulebook profiles, held out one by one, the mean deviation is about 2.4 TV (Troop 2.2, Elite 0.6, Master 3.4); the table was fitted to the same profiles, so this is optimistic.

### Calibration report

| Item | Result |
|---|---|
| Source | no official profile could be verified from the data that ships with the system (no actor compendium; `system.threatLevel` is only a campaign entry). `reference.mjs` is therefore **empty**; nothing was invented. |
| Sample size | 0 official profiles, 0 families. |
| Error per role | not measurable (Troop +-1 TV, Elite +-2 TV, Master +-15 % are targets only). |
| Missing data | profiles with TV, role and book page for the official NPCs; they can be imported in the *Threat analysis* tab (template included, incomplete profiles are rejected). |
| Verified by tests | the procedure (held-out validation without the whole variant family, tolerances, no estimate below the limits) runs on synthetic test data in `test/tactica-threat.test.mjs`; these numbers say nothing about real accuracy. |
| Known limits | movement and some special abilities are not readable from the actor data yet (reported as not evaluated); trait names are matched by keywords. |

## Enemy compendium and validated threat level

- **Enemy compendium** (`world.enemies`, label *Gegner* / *Enemies*): an Actor compendium of the **world** (not of the system, so a system update never touches your own creatures). Folders: Faction -> Role (Troop / Elite / Master; an NPC without a faction goes to *(no faction)*). The Tactica enemy database reads it like every readable Actor compendium. It is created on first use.
- **Store one NPC**: button *Store in enemy compendium* in the header of an NPC sheet (GM). Choose *Copy* (the NPC stays in the world) or *Move* (the world actor is deleted). An entry with the same name in the same folder asks before it is replaced. Nothing is changed until the button is used.
- **Store all**: `game.dh.enemyPack.storeAll()` copies every NPC of the world (existing entries are skipped); `game.dh.enemyPack.open()` opens the compendium.
- **Threat level on the NPC sheet**: shown in the header, **not editable**. It counts as *validated* only when the Tactica wrote it: in the *Threat analysis* tab the button **Validate on NPC** writes `system.threatLevel` plus the stamp `flags.dark-heresy-2nd.threatValidation = { tv, by, at }`. The stamp also records what backs the value: *rulebook* (checked reference profile), *estimate* (estimate of the tool) or *by hand* (the GM confirms it in a dialog); the header shows it. **One source**: a validated value beats the separate GM value, and validating removes the GM value, so header, plan and enemy database always show the same number. A value without a matching stamp (older campaign entries) is shown as *not validated*; a manual change of `system.threatLevel` (sheet, macro) is removed by the `preUpdateActor` hook with a notice. The GM value (separate, per UUID) of the analysis is unchanged by this.


- **Role of a new NPC** is empty (the template used to preset *troop*, which the tool could not tell from a real choice). An unset role means the estimate compares with all roles. Existing NPCs keep the value they have.
- **Defence feature**: the armour of the estimate no longer contains the Toughness Bonus (the sheet total is armour + Toughness Bonus + trait; the Toughness Bonus is its own feature).
