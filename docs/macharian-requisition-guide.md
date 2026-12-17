# Macharian Requisition Guide (MRG) – Import 2.0

Integration of the import package `DM_MRG_Import_2_0` into Dark Maledictum. **Not merged, not published.** The package is not for public distribution.
The English original texts (`system.description`, `flags.dark-heresy-2nd.mrg.handbook`) are kept as delivered; DM house rules are kept apart from them

**Short descriptions:** `system.description` of the MRG entries is a short text in the style of the Dark Heresy 2 entries (what the item is, its special rule, the house-rule notes). The full handbook text stays unchanged in `flags.dark-heresy-2nd.mrg.handbook`. The goods texts are written by hand in `scripts/mrg/descriptions/<pack>.json`; `scripts/mrg/condense.py` writes them into the pack sources (curios and services are built from the data of the entry).
(`conversion`, `effectDM`, the section "Dark Maledictum · Hausregeln und Importhinweise"). No translated rule text.

## Language and text format

All labels, names and notes are English (pack labels "Macharius • Equipment / Curios / Services / Tables"). The item sheet shows `system.description` as **plain text**, so the HTML of
the package was converted to text (headings and paragraphs separated by blank lines; the shop shows the line breaks) and the German labels and house-rule notes were translated
(`scripts/mrg/localize.py`, idempotent). The English book text is unchanged. Service categories are "Voidship Travel", "Hirelings" and "Research".

## Where the goods live (official compendia) and the origin field

The goods of the package are part of the official compendia, one file `mrg.yml` per pack (own `_id`s):

| Item type | Pack |
|---|---|
| weapon | Weapons (39) |
| armour | Armour (10) |
| tool | Tools (17) |
| consumable, drug | Drugs and Consumables (26) |
| cybernetic | Cybernetics (7) |
| ammunition | Ammo (3) |
| weaponModification | Weapon Mods (6) |
| gear (books, servo-skulls, clothing, harnesses, medicae packs) | **Gear** (new pack, 54) |
| armourModification | **Armour Mods** (new pack `armour-mods`, 5) |

Gear and armour modifications had no pack of their own and are different item types from the tools, so they got new packs. Curios, services and the D100 table keep their own
packs (`mrg-curios`, `mrg-services`, `mrg-tables`; tabs of the Manufactorum depend on them).

**`system.origin`** (new field of every item, template `itemDescription`): where the item comes from. Written by the pack build from evidence in the item
(`scripts/item-origin.cjs`), a value in the pack source wins; nothing is guessed:

| Value | Meaning | Items now |
|---|---|---|
| `dh2` | Dark Heresy 2nd edition books (source "DH2 - n", "PG n CB/EI/EO/EB", "Core Rulebook p. n"; psychic powers "EWI n" / "EBY n", **inferred** from the abbreviation as Enemies Within / Enemies Beyond - please confirm) | 343 |
| `mrg` | Macharian Requisition Guide | 167 |
| `house` | house rule (psychic power "House rule") | 1 |
| `im` | Imperium Maledictum (reserved; set `origin: im` in the pack source of an item taken from it; none yet) | 0 |
| `unknown` | no printed source in the data (most armour, tools, traits, aptitudes, specials, weapon mods, ammo, 59 ammo entries are "generated from the weapon data of this system"), psychic powers "RT", "TNP", "ToF", "ITS", a bare "DH n" (could be the first edition) or no source | 370 |

`system.source` (page text, read by the creator) is not changed. Existing world items have an empty `origin` until they are replaced from the compendium.
`system.origin` is a selector in the header of the item sheet (next to the source), so it can be set by hand.

**Safe for existing data:** the generated `_id`s of all existing compendium items are unchanged (the build counter ignores documents with their own `_id`; snapshot test
`test/pack-ids.test.mjs`, also checked against the real build). **Changed UUIDs:** the compendium UUID of the MRG goods moved from `Compendium.dark-heresy-2nd.mrg-items.Item.<id>` to
the new pack (same `<id>`). A world that already stored such a UUID (dropped items keep their own data; Manufactorum availability rolls, releases or history keys that name the old
UUID) would not find them; there was no migration (not needed in a world that has not used the import). Do **not** run `import/import.mjs` again: it would create `mrg-items` again.

## What was installed

| Pack | Content | Count |
|---|---|---|
| *(official compendia)* | the 167 goods (159 package records + the 8 reconciliation entries) sit in the compendia of their type, see below | 167 |
| `mrg-curios` | the curios of the D100 table (pages 8–9) | 100 |
| `mrg-services` | services (travel, messages, hired staff, medicae, research) | 111 |
| `mrg-tables` | RollTable "Macharius – Curios" (1d100, results 1–100) | 1 |

Source files: `src/packs/mrg-*/mrg.yml`, `src/data/mrg-start-solar.json`, manifest entries in `src/system.json`. The installer (`import/import.mjs`, checks the
SHA-256 sums) was run with `--apply`; a second run changes nothing (0 new files, 0 new pack entries) and stops on any difference to the installed files. The folder `import/` itself is not part of the commit.
The pack build keeps the delivered `_id`s (it only makes ids where none exist); a test pins them (`test/mrg-import.test.mjs`).

Not imported (as ordered): vehicles, origin items, equipment packages, random encounters.

## Integration

* **Shop (Manufactorum).** The MRG goods are part of the catalogue like every system pack item: location, world profile, eleven availability stages, tags, GM release and
  `tradable` apply unchanged. 71 records are `tradable: true` (action `stage`, fixed price, stage Common / Scarce / Rare); the other 96 (`hold`, incl. the 8 reconciliation entries) stay locked
  (`access: none`) – **no blanket release**. Price 0 / missing = not buyable (never free). `-none-` = no purchase. Locks are decided again on the executor GM
  (`order-service.mjs`, unchanged logic). The packs `mrg-curios` and `mrg-services` are skipped by the shop catalogue.
* **Trade tags.** Only the hints of the package that mean the same as an existing tag are mapped (`food, tools, technology, medicine, clothing, protectiveClothing,
  electronics, augmentation`); everything else stays with the cautious automatic classification. An own tag list on an item always wins.
* **Profiles.** Combat Blade (One-handed / Two-handed), Deluge Fluid Cannon (High Pressure / High Volume) and Seismic Cannon (Long / Short Wave) have two profiles
  that exist as lines of the DM section in the description. The shop offers a profile selector; the purchase is **one** purchase (`purchaseId`), price and magazine
  do not change, no second item, no refill. The values are applied to the created item (`rules/market/mrg.mjs`: damage, damage type, DS, range, special). The
  profile is written to `flags.dark-heresy-2nd.mrg.profile`. Strength Bonus is **not** added a second time (the DM damage already contains it; no IM bonuses).
* **Honour Guard Armour.** Stored values 6 on every zone, `mrg.rearAP = 3` (from behind 3 instead of 6, sideways 6, the GM decides the direction before the hit).
  Not automated.
* **Services (own tab "Services").** A service is a transaction: Solar leave the account, no item, no stock, no resale. 93 `fixed` are charged automatically, 10 `quote` only
  by the GM with the price they name, 8 `blocked` never. Trade must be open at the place; a service bound to a world (Hive, Forge, Agri, Death, Feral, Feudal,
  Shrine World) is only offered where the location's world type is exactly that. The booking id is the order id: repeated requests or two GM clients book once
  (account log, `runOnce`, executor queue). History kind "Service" (no undo, since nothing is created).
* **Curios.** Only by D100 roll or by choice of the GM (tab "Curios", GM only); the item is copied to the selected character. Price 0, `tradable: false`, no trade.
* **Starting Solar.** `src/data/mrg-start-solar.json` (shipped with the system): the eight roles (Assassin 300, Chirurgeon 500, Desperado 400, Hierophant 400, Mystic 100,
  Sage 500, Seeker 200, Warrior 300) **replace** the empty account once when the creation is finished; written together with a log entry (`creator-start-solar`).
  Role change, abort, re-opening and old characters change nothing (the character is only made once). Roles without an entry (Fanatic, Penitent, Ace, Crusader)
  get 0 and a note "the GM decides" in the biography.

## Compatibility with the current data model

* Item types in the package: gear, weapon, consumable, tool, armour, cybernetic, weaponModification, armourModification, drug, ammunition – all exist in `template.json`.
* `armourModification` is **not** in `TRADABLE_TYPES` (changing that list would also change what can be sold); all 5 such records are `hold` anyway.
* No migration of characters, worlds or existing items. The existing compendia are unchanged. Names: no duplicate with the existing compendia (test).
* Weights were not taken from IM carrying load (no `weight` set).

## Reconciliation cases (decided: own entries marked "(MRG)")

The eight candidates exist already in the system compendia, with other prices or stages. Decision of the table: **keep the existing entries untouched** and add the MRG versions as
**own, locked entries** named `… (MRG)` in the compendium of their type (`hold`, `tradable: false`, flag `existingCandidate` names the existing entry; nothing is bought, nothing existing is
changed). The original report with the texts stays in `docs/mrg-import/abgleich.json`.

| MRG entry | Existing entry | MRG vs existing |
|---|---|---|
| Grav Chute (MRG) | tools: Grav Chute | 500 Rare vs 2000 Rare |
| Ration Pack (MRG) | consumables: Ration Pack | 10 Common vs 10 Plentiful (1 Enc per 10) |
| De-tox (MRG) | consumables: De-Tox | 30 Common vs 50 Rare |
| Stimm (MRG) | consumables: Stimm | 40 Common vs 50 Average |
| Lascutter (MRG) | tools: Lascutter | weapon profile 3000 Rare vs tool 170 Average |
| Autocannon (MRG) | weapons: Autocannon | same profile, 9000 Rare vs 4500 Very Rare |
| Amputator Rounds (MRG) | ammo: Amputator Shells | price rule x3 (no base price), Rare vs Extremely Rare |
| Suspensor (Support) (MRG) | weapon-mods: Suspensors | 500 Exotic vs 3000 Extremely Rare, GM release |

Open: whether the GM later releases one of them (`tradable: true`) or replaces the existing entry; the shop shows both names, so the duplicate is visible on purpose.

## Open rule decisions / deviations

1. The 99 `hold` records (91 of the package + the 8 reconciliation entries) (incl. the three profile weapons, the Honour Guard armour, Scare Gas Grenade `3 * SB`) are not buyable. The profile selector is ready and works as soon as the
   GM sets `tradable: true` on such an item; nothing was released in bulk.
2. Quote services: the price is named by the GM when booking (also for "Treating Disease 25–125" and "Augmetic Installation 300 + augmetic"); a player request to the GM is not built.
3. Services cannot be undone from the history (nothing was created). A refund is a manual Solar booking of the GM.
4. The creator has **no** purchases (the kit comes from the background), so `creatorSpentSolar` is 0; the hook (`env.creatorSpentSolar`) is in place.
5. Background texts of services and curios can contain GM information; the packs are visible to players like every compendium. Check visibility before release
   (compendium permissions in Foundry).
6. "Two-handed" of the Combat Blade is a grip profile (damage/DS); the weapon-hand logic of the sheet is not changed.
7. Services of Medicae: test and typical result (IM) are texts only (`testIM`, `outcomeIM`), no DM effect, no automation (28 pairs, tested for presence).
8. The source check says: automated field check and text samples, no word-for-word proofreading, no confirmation of the house rules, no test in a Foundry world.

## Manual checks in a Foundry test world

* Open the Manufactorum: the 71 goods are listed, hold goods are not; a place with `-none-` blocks purchases; a stage matrix result for Rare/Scarce/Common.
* Release one hold weapon (flag) in the test world: profile selector, one purchase, the item has the chosen profile and the unchanged magazine.
* Services tab: fixed booking (once even with a double click and two GM clients), quote only as GM, blocked disabled, world-bound services only on the right world.
* Curios tab (GM): roll D100, hand to a character; no price in the shop.
* Creator: finish a Warrior (300 Solar), a Sage (500), a Fanatic (0 + note); open the character: log entry `creator-start-solar`.
* Compendium search finds the four packs; the build shows "Compiled pack mrg-*".
