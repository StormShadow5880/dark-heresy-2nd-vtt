# Loot damage, critical damage of NPCs and the death record

Which rule is **official** and which is a **house rule** is marked on every section.
Official sources: Core Rulebook (DH2) p. 132 (True Grit), p. 141–142 (repair, Tech-Use), p. 227, 232 (critical damage), p. 380 (enemy roles).
Everything else here is a house rule of this system and can be switched off (world settings, GM).

## 1. Critical damage of NPC roles

The role is the existing NPC type (`system.type`: `troop`, `elite`, `master`). No new classification exists.
The calculation is `rules/npc-critical.mjs` (pure, tested), used by the damage assignment, the NPC sheet and the Tactica Imperialis (`criticalProfile`).

| Role | Rule | Source |
| --- | --- | --- |
| Troop | dies at the first point of **real critical damage** (setting *Troop instant death*, on by default). No critical table, no injury; the excess damage is still calculated and logged. A non-lethal knock-out stays possible. | house rule |
| Elite | like a player character. True Grit only with the talent. | official |
| Master | like an Elite **plus automatic True Grit** (setting *Master always has True Grit*, on by default). Never counted twice together with the talent; shown on the NPC sheet and in the damage breakdown; no talent is copied onto the actor. | house rule |

**0 wounds is not critical damage.** An enemy with exactly 0 wounds left is still alive (a Troop too). Only damage *beyond* 0 wounds is critical damage.

**True Grit** (official, p. 132): new critical damage is reduced by the effective Toughness Bonus (including unnatural), minimum 1, once per damage event. It never reduces critical damage the target already had. Righteous Fury effects that bring no real critical damage are not reduced.

Examples (wounds left / reduced damage / Toughness Bonus → new critical damage):

| Wounds / damage / TB | Troop | Elite (no talent) | Master (True Grit) |
| --- | --- | --- | --- |
| 5 / 5 / 4 | alive, 0 wounds, no critical damage | same | same |
| 5 / 6 / 4 | dies (1 critical) | 1 | 1 |
| 3 / 9 / 5 | dies (6 critical) | 6 | 1 |
| 3 / 13 / 5 | dies (10 critical) | 10 | 5 |
| 0 / 3 / 4 | dies (3 critical) | 3 | 1 |

## 2. Death record (house rule)

A real death of an NPC token writes a small, versioned record to the token: `flags.dark-heresy-2nd.deathRecord` (public part: id, event, round, role, cause class, hit zone, numbers, status, loot state).
The **secret part** (full record, D100 rolls of the loot damage) lives in the GM-only journal *Dark Heresy: death records (GM only)*, because token flags are readable by every client.

* Only on real death — not at 0 wounds, unconscious, stunned or deactivated. The first lethal hit counts; a record is never overwritten.
* Indirect causes: bleeding → chain weapon, burning → flame, poison, mental, psychic explosion. Others: the GM sets the cause by hand.
* Undo of the damage invalidates the record; loot not yet distributed is locked or rolled back, distributed items stay and are not duplicated. A revived token that dies again gets a new record (new `deathId`).
* The record lives and dies with the token. There is no growing archive and nothing is stored on the base actor.

## 3. Condition of items (house rule)

Independent from craftsmanship, jam, ammunition:

| State | Usable | Repairable | Sale value |
| --- | --- | --- | --- |
| intact | yes | – | 100 % |
| damaged | **no** | yes | 30 % |
| destroyed (scrap) | **no** | no | 5 % |

Stored as item flag `condition` (`{ version, state, cause }`); missing = intact. A damaged or destroyed item cannot attack, is not worn as armour, gives no equipment bonus (active effects are suppressed), cannot be loaded as a magazine and is hidden from the Argon HUD / auto weapon choice. Nothing is deleted; the item can be repaired and works again.

## 4. Loot damage when salvaging (house rule)

When the GM salvages a dead enemy to the treasure board, **one D100 per item (original stack)** decides its condition. The source gear of the dead token is not changed. The roll is stored with a stable origin key, so reopening, reloading, splitting or re-adding never rolls again.

| Cause | intact | damaged | destroyed |
| --- | --- | --- | --- |
| Poison, mental | 01–100 | – | – |
| Melee | 01–80 | 81–95 | 96–100 |
| Projectile | 01–75 | 76–95 | 96–100 |
| Laser | 01–70 | 71–95 | 96–100 |
| Chain | 01–60 | 61–90 | 91–100 |
| Bolt | 01–50 | 51–85 | 86–100 |
| Flame | 01–40 | 41–80 | 81–100 |
| Explosion | 01–30 | 31–75 | 76–100 |
| Plasma | 01–25 | 26–70 | 71–100 |
| Melter | 01–10 | 11–40 | 41–100 |

The table is one configuration (`rules/loot/damage-table.mjs`).
The **cause** comes from the structured data of the weapon (type, damage type, area specials), never from names. A specific weapon kind beats the damage type.

**Zones.** A single hit endangers only the gear of the hit zone (head, arms, body, legs; a two-handed weapon counts once, multi-zone armour once). If the zone cannot be told, the GM decides. **Area attacks** (blast, grenades, flamer, area psychic powers) endanger all carried gear, each item once.

**Never damaged:** Solar/currency, mission or protected items (`lootProtected: true`), abstract items, talents/traits/skills/powers, non-lootable items. Damage only ever makes an item worse, never better.
**Ammunition and stacks:** a loaded weapon and its ammunition are separate lines; one roll per original stack; split halves keep the state; stacks of different condition never merge.

## 5. Salvage dialog and corrections

Modes: automatic (default), manual, take over without damage. One compact overview for all enemies, one click when everything is known. For enemies killed before this system the cause is set in the overview. The GM can override the final state of any line later (marked *set by the GM*). Players only see what the GM released.

## 6. Repair (official p. 141–142 with house adaptions)

Tech-Use test (the native roll dialog, craftsmanship modifier shown): Poor +10, Common 0, Good −20, Best −30.
Success → intact. Failure by 1–3 degrees → stays damaged. Failure by 4 or more → destroyed. Destroyed items cannot be repaired. No extra material or time cost.
The result is recomputed by the GM client from the dice total and the target on the card; a card counts once. Start: wrench icon or context menu *Repair* in the inventory of the owner (a GM may repair any item). Repair by another character (tech-priest): the owner picks a helper character in the repair dialog; the helper's player must accept and then rolls Tech-Use with their own character. The executor GM keeps a grant (30 min, one use, in memory) and applies the result only with a valid grant; a GM restart drops open offers.

## 7. Trade

The Manufactorum keeps its price logic. The condition factor (1.00 / 0.30 / 0.05) is applied **once** to the regular sale price (after the location factor), then rounded up to whole Solar. No extra malus; the sale list shows the factor separately, a destroyed item is labelled *scrap*. The treasure board tooltip shows an estimated price per piece (regular offer at a neutral location, condition included; the real offer depends on location and buyer search). Nothing is repaired automatically when buying, selling or giving; stacks of different condition never merge.

## 8. Data hygiene

| Data | Kept |
| --- | --- |
| Death record (token) and its secret part | until the token is deleted (maintenance removes orphans after confirmation) |
| Board import | snapshot of everything needed, independent of the source token |
| GM loot log | existing journal, at most 100 compact entries (name, state, cause, manual corrections) |
| Duplicate protection (origin keys) | as long as the record exists |

The maintenance (system settings → *Death records and loot data*, GM only) counts records, processed enemies, stored logs, orphaned references and the size; it previews and asks before removing. Valid records, open boards and duplicate protection are never removed, nor loot that was not salvaged.

## 9. Tactica Imperialis

`criticalProfile({ role, hasTalent, settings })` returns `{ role, instantDeath, trueGrit, trueGritSource }` from the same function the damage uses. No new threat formula was added. Possible extensions: weight *Troop dies at first critical* as lower durability, or *Master True Grit* as extra toughness in the points table.

## 10. Preview

`img/treasure-board-preview.png` was rendered from the real HTML builder and compiled CSS in an isolated browser page — **not from a running Foundry** (no icons font, no item images). It shows the two-column board, the filter bar with live counts, the condition badges (amber = damaged, red = destroyed), a claim and a dispute.
