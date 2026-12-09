# Psychic discipline trees (draft)

Status: **draft**. The paths between the powers were read from the diagrams of the rulebook by eye; the rulebook scans, the extracted
page texts and the diagram images are copyrighted and are **not** part of this repository.

## What it does

- **Window "Psychic Disciplines"** (Psychic tab: icon next to "Psychic Disciplines"; Development tab: "Discipline trees" next to "Spend EP"; Spend EP, tab "Psychic Powers": "Discipline trees"): five tabs, graph and list, state of every power
  (Learned / Available / GM confirms / Locked / Not in the compendium, always with icon and text, never colour alone), the reasons one by
  one and a "Learn" button that opens the normal "Spend EP" confirmation. On a narrow window the list replaces the graph.
- **Purchase check** (`powerPrerequisiteCheck`, used by the catalogue and by `purchaseAdvancement`): Psy Rating 1 or more, the way through
  the tree, and the explicit prerequisites of the power (characteristics, Psy Rating, skill ranks, talents) - all checked separately.
  Prices and costs are taken from the compendium; there is no second EP bookkeeping.

## Rules used

1. Without Psy Rating 1 a power cannot be bought (before this change the purchase only had to be confirmed). The GM can override.
2. The first power of a discipline is reachable at once; its other prerequisites and its price still apply.
3. Every other power needs a **complete** way from the first power with every power on it learned. Several ways in are alternatives: one
   complete way is enough. A learned neighbour without the way up to it does not count.
4. A way that only exists over an uncertain line is never a sure way: the row shows "GM confirms" and the purchase has to be confirmed.
5. Powers named in a prerequisite text ("Smite", "Iron Arm OR Endurance") are covered by the way; they are not checked a second time.
6. Learned powers stay learned, nothing is removed when values change.
7. Raising the Psy Rating itself, using a power, Focus Power, Push and Warp events are separate functions and are not triggered by a
   purchase.

## Uncertain lines (Telepathy)

The diagram shows horizontal lines between Dominate, Mental Fortitude and Terrify and a join below them that can be read in more than one
way. Two readings (the draft file and the compendium) agree on: Mental Fortitude from Dominate, Terrify from Hallucination, Puppet
Master from Dominate or Terrify. Only one reading has: Mental Fortitude from Terrify, Terrify from Mental Fortitude, Puppet Master from
Mental Fortitude. These three are drawn dashed and never open a way by themselves.
All other horizontal lines end at a power with a single neighbour and are unambiguous.

## Checked against the supplied material

- 46 powers (45 from the book + the house-rule power Seal Wounds, child of Shape Flesh), names, costs and explicit prerequisites match the compendium (automatic test `psychic-tree.test.mjs`).
- **Vortex of Doom** cost was 500 in the compendium; the diagram and the entry both say 400: corrected.
- Typos in two prerequisites ("Endurace", "Spontanous Combustion") corrected; they made the check unreadable.
- Compendium prerequisites use short forms ("T 30", "WP 40"): they are read as characteristics, "Psy rating 5" as a rating, "Psyniscience rank 2" as a skill rank (1 = known, 2 = +10).

## Not done / open

- The rule "powers only between sessions" is not enforced (the system has no session state for this).
- The raising of the Psy Rating (200 x target rating) is not part of this feature.
- No screenshots: the window has not been looked at in Foundry yet.
- Edges and power details stay unconfirmed until compared with the printed errata.
