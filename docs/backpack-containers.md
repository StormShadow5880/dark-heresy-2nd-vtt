# Backpack and Combat Vest as containers

Code: `rules/containers.mjs` (pure), `combat/container-state.mjs`, `actions/container-manager.mjs`, inventory in `sheets/actor/dossier-context.mjs` + `templates/actor/dossier/gear.hbs`. Not verified in a running Foundry: unit tests (`test/containers.test.mjs`), build.

## Rules as built
| | Backpack | Combat Vest |
|---|---|---|
| own weight | 2 kg (the weight of the item, counted once) | 2 kg |
| capacity | 30 kg | 15 kg |
| contents | up to the capacity NOT part of the normal load | count fully |
| taking out | Full Action (only in the own combat turn, booked through the action account) | Free Action (nothing booked) |
Only the equipped container is active, only one at a time (equipping one puts the other away; its contents stay assigned to it and count as normal load while it is not active). Stowing needs the active container and room (house rule: no overfilling, a refusal names the free weight); an equipped item has to be put away first; partial quantities split the stack, an identical stack on the other side is merged. Contents above the capacity (old data) count as normal load and are never deleted. Outside combat nothing is booked. A stowed item cannot be equipped (item update is refused, equip buttons and the HUD refuse), and gives no equipment bonus to tests.

## Data fields (for the compendium, maintained separately)
Item type `backpack`, `system.container = { kind: 'backpack' | 'combatVest', capacity: kg, exempt: boolean, retrieval: 'full' | 'free' }` and `system.weight` (own weight). Missing fields fall back to the kind (backpack 30 / exempt / full, combat vest 15 / counted / free). A `backpack` item without container data is not a container. `gear/Backpack/Slings` and `tools/Combat Vest` now both supply explicit container data. Their prices remain 20 and 100 Solar. The IM +4 ENC is reference only. Rebuilding packs does not convert legacy embedded tools or empty backpack copies. Check for these before migrating actors to avoid duplicate items.
Stowed items carry `system.backpack.stowedIn` = the container id (the old `inBackpack` flag is kept in step).

## Migration
At start (GM), once per actor (flag `backpackMigrated`): `hasBackpack` / `isCombatVest` / `weight.max` become ONE container; the items with `inBackpack` get `stowedIn`. The old fields stay untouched, nothing is deleted. Until it ran, the load calculation reads the old switches as a virtual container (one calculation). No duplicates:
- the character already owns a container item (from the compendium): the old items go into it, nothing is created;
- the character owns an old `backpack` item without container data (the former Backpack/Slings): it receives the container fields (weight 0 becomes 2 kg), it is not doubled;
- a vest and an old `tool` "Combat Vest": the tool is swapped for the container item (the same object, counted once); otherwise a container item is created (price 0, no Solar booked).
Idempotent: a second run changes nothing.

## Giving a container
A container is handed over (or copied by the GM) WITH everything stowed in it: the receiver gets the container first, then every piece as a copy pointing to the new container (new ids, `stowedIn` of the copies is set to the new container, never to the giver's one), then the giver loses contents and container. Any failure takes back everything created (rollback), a failure while removing from the giver gives the contents back with their ids. A single stowed item that is handed over arrives unlinked. Dropping a container on the ground is not built (no mechanic for it exists in the system).

## HUD interface (`game.dh.hud`, version 5)
`containers(actor)`, `retrieveItem(actor, itemId, qty?)` (Full Action for a backpack, free for a vest, books through the action account), `isStowed(actor, itemId)`; `toggleWeapon` refuses a stowed weapon. The Argon module (separate repository, not reachable from this session) still has to display these.
