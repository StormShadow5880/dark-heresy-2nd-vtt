# Manufactorum 2.0: rules used

## Qualities (one table, `craftsmanship.mjs`)
| Quality | Price | Availability stage | Requisition modifier |
|---|---|---|---|
| Poor | ×½ (rounded up) | −1 | +10 |
| Common | ×1 | 0 | 0 |
| Good | ×2 | +2 | −20 |
| Best | ×5 | +3 | −30 |

The requisition modifiers are Dark Heresy 2e table 5-2 (p. 141). Price multiplier and stage shift are the house rules of this project. Eleven stages (0 = Ubiquitous … 10 = Unique), clamped: never below 0 or above 10; an item that is Unique stays Unique. Example: 1000 Solar, Rare → Poor 500 Scarce / Common 1000 Rare / Good 2000 Extremely Rare / Best 5000 Near Unique (tested).

## Mechanical effects (derived, never added to the item; the stored quality is the only state)
* Melee: Poor −10 WS; Good +5 WS; Best +10 WS and +1 damage.
* Ranged: Poor makes the weapon Unreliable; Good makes it Reliable (or removes Unreliable); Best like Good and it cannot jam or overheat.
* Armour: Poor Max Agility −10; Good +10; Best +10 and +1 AP on the protected zones.
* Cybernetics: only the effects of the single implant; its quality only changes price and availability.
* Condition (intact / damaged / destroyed) is independent of quality.

**Assumptions (not in the data, flagged):** a Poor weapon that already has Reliable loses Reliable and gains no Unreliable. The Max Agility value is *derived* (`quality-effects.maxAgility`) but this system has no Max-Agility cap anywhere, so nothing enforces it yet.

## Trade mode
| Action | closed | orders | open |
|---|---|---|---|
| browse, preview quality, cancel an own open order | ✔ | ✔ | ✔ |
| new availability roll, place order, prepare a requisition, ask the GM | – | ✔ | ✔ |
| buy, sell, execute a requisition | – | – | ✔ |

Open without a GM counts as *orders*; closed never opens by itself; no active place = closed; a change of place or visit closes the trade and ends all exceptions. An exception (per character) raises that character's mode for this market and visit only.

## Requisition
Uses the item's **original** availability (not the house-shifted stage) and the quality's official modifier (table 5-2). One request per character, item, quality and visit. Success issues a once-release bound to character + item + quality + quantity + market visit (a plain GM release has none of these). "Replace the Weak Flesh" keys on the internal background id `background.adeptus-mechanicus` (stored in `bio.backgroundId`); characters made before that fall back to the data name.

## Selling (unchanged mechanics)
list price → quality → regular sale discount (half) → pushes → location factor → condition; real stored quality and condition.
