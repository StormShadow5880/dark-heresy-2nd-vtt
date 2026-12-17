# Macharian Requisition Guide (MRG) – Import 2.0

Integration of the import package `DM_MRG_Import_2_0` into Dark Maledictum. **Not merged, not published.** The package is not for public distribution.
The English original texts (`system.description`, `flags.dark-heresy-2nd.mrg.handbook`) are kept as delivered; DM house rules are kept apart from them
(`conversion`, `effectDM`, the section "Dark Maledictum · Hausregeln und Importhinweise"). No translated rule text.

## What was installed

| Pack | Content | Count |
|---|---|---|
| `mrg-items` | equipment (weapons, armour, gear, tools, medicae, augmetics, mods …) | 159 |
| `mrg-curios` | the curios of the D100 table (pages 8–9) | 100 |
| `mrg-services` | services (travel, messages, hired staff, medicae, research) | 111 |
| `mrg-tables` | RollTable "Macharius – Kuriositäten" (1d100, results 1–100) | 1 |

Source files: `src/packs/mrg-*/mrg.yml`, `src/data/mrg-start-solar.json`, manifest entries in `src/system.json`. The installer (`import/import.mjs`, checks the
SHA-256 sums) was run with `--apply`; a second run changes nothing (0 new files, 0 new pack entries) and stops on any difference to the installed files. The folder `import/` itself is not part of the commit.
The pack build keeps the delivered `_id`s (it only makes ids where none exist); a test pins them (`test/mrg-import.test.mjs`).

Not imported (as ordered): vehicles, origin items, equipment packages, random encounters.

## Integration

* **Shop (Manufactorum).** `mrg-items` is part of the catalogue like every system pack: location, world profile, eleven availability stages, tags, GM release and
  `tradable` apply unchanged. 68 records are `tradable: true` (action `stage`, fixed price, stage Common / Scarce / Rare); the other 91 (`hold`) stay locked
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

## Reconciliation cases (reported only, not imported)

`docs/mrg-import/abgleich.json` holds the eight deferred candidates with texts. Existing entry in the system compendia / MRG data:

| MRG | Existing | Remark |
|---|---|---|
| Grav Chute (500, Rare) | tools: Grav Chute (Rare) | same name, existing has no price |
| Ration Pack (10, Common; 1 Enc per 10) | consumables: Ration Pack (Plentiful) | stage differs |
| De-tox (30, Common) | consumables: De-Tox (Rare) | stage differs |
| Stimm (40, Common) | consumables: Stimm (Average) | stage differs |
| Lascutter (3000, Rare) | tools: Lascutter (Average) | existing is a tool, MRG has a weapon profile |
| Autocannon (9000, Rare) | weapons: Autocannon (Very Rare) | stage differs |
| Amputator Rounds (price needed) | ammo: Amputator Shells (Extremely Rare) | possible variant |
| Suspensor (Support) (500, Exotic) | weapon-mods: Suspensors (Extremely Rare) | possible variant, GM release |

Decision for the table: update the existing entries or keep both. Until then nothing was changed.

## Open rule decisions / deviations

1. The 91 `hold` records (incl. the three profile weapons, the Honour Guard armour, Scare Gas Grenade `3 * SB`) are not buyable. The profile selector is ready and works as soon as the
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

* Open the Manufactorum: the 68 goods are listed, hold goods are not; a place with `-none-` blocks purchases; a stage matrix result for Rare/Scarce/Common.
* Release one hold weapon (flag) in the test world: profile selector, one purchase, the item has the chosen profile and the unchanged magazine.
* Services tab: fixed booking (once even with a double click and two GM clients), quote only as GM, blocked disabled, world-bound services only on the right world.
* Curios tab (GM): roll D100, hand to a character; no price in the shop.
* Creator: finish a Warrior (300 Solar), a Sage (500), a Fanatic (0 + note); open the character: log entry `creator-start-solar`.
* Compendium search finds the four packs; the build shows "Compiled pack mrg-*".
