# Backpack and Combat Vest: carrying capacity

Code: `rules/containers.mjs` (pure), `combat/container-state.mjs`, `actions/container-manager.mjs`, the load in `documents/acolyte.mjs` (`_computeEncumbrance`), the display in `dossier-context.mjs` / `gear.hbs`. Not verified in a running Foundry: unit tests (`test/carry-capacity.test.mjs`, `test/containers.test.mjs`), build.

## Rule as built (capacity model)
An item of type `backpack` with `system.container` raises the carrying capacity of its owner while it is **equipped**:
| | Backpack | Combat Vest |
|---|---|---|
| own weight (`system.weight`) | 2 kg | 2 kg |
| raises the capacity by (`container.capacity`) | 30 kg | 15 kg |

- All gear counts as normal load; the own weight of the container counts once. Nothing is stowed in a container.
- Only one container is active (the first equipped one); equipping another puts the first away.
- Display: `current / capacity (capacity with the bonus) kg`, e.g. `42 / 60 (90) kg` in the inventory bar and the overview; the tooltip names the source. A container row in the inventory shows the chip `+30 kg` (green while worn).
- The maximum used for "encumbered" is the one with the bonus.
- A container is not removed by accident: a player who deletes it is asked once to confirm the final removal (`documents/item.mjs` `_preDelete`, dialog `DH2.Container.Delete*`), the GM is not asked. Handing it to another character works (the transfer deletes with `dhForce`). Putting it away (unequip) keeps it on the character.
- The earlier stow / take-out feature (Full / Free Action, capacity bar, drag and drop, HUD `containers()` / `retrieveItem()`) is removed. Items that an earlier version had stowed are released at start (the link `stowedIn` is cleared, nothing is deleted). The stow functions in `rules/containers.mjs` remain (tested, unused).

## Data fields (compendium)
Item type `backpack`, `system.weight` = own weight, `system.container = { kind: 'backpack' | 'combatVest', capacity: kg }`. `exempt` and `retrieval` are no longer read. Missing fields fall back to the kind. A `backpack` item without container data is not a container.

## Migration
At start (GM), once per actor (flag `backpackMigrated`): `hasBackpack` / `isCombatVest` / `weight.max` become ONE container item (equipped, price 0, no Solar booked). No duplicates: an existing container item is kept; an old `backpack` item without container data becomes the container; the old `tool` "Combat Vest" is swapped for the container item. The old fields stay untouched, nothing is deleted. Until it ran, the calculation reads the old switches as a virtual container.

## Own containers (ticket #11)
Separate from the backpack: the character can create any number of named containers at the bottom of the Gear tab (section "Containers", `+` creates, pencil renames, trash removes). Item type `storageLocation` (already in `template.json`; no weight).
- **No encumbrance:** what is stowed in an own container is not counted (`rules/containers.mjs` `load()`: `total` excludes it, `stored` shows it). The container weighs nothing and has no capacity limit.
- **Stow / take out:** the box button on a gear row (asks for the container if there are several, and the quantity for a stack), or drag and drop between the gear list and a container (own data type `application/x-dh-gear`). Taking out is free and books no action. A partial move splits the stack; an identical stack on the other side is merged. Link: `system.backpack.stowedIn` = id of the container.
- **In storage = not usable:** an item in a container cannot be equipped (`documents/item.mjs` `_preUpdate`), has no item effects (`carried()` in `combat/container-state.mjs`), cannot be braced. An equipped item has to be put away before it can be stowed. Backpacks, vests and containers cannot be stowed.
- **Removing a container:** the contents are carried again (link cleared), nothing is deleted.
- Not changed: the startup release only clears the old links into backpacks / vests, never into own containers.
Not verified in a running Foundry (tests: `test/own-containers.test.mjs`, `test/containers.test.mjs`).
