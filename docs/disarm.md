# Disarm (talent, GRW 125)

Full Action, opposed Weapon Skill test (attack dialog, action "Disarm"). If the attacker wins:

1. The GM client moves the weapon the foe wields (Primary Hand, then Off Hand, then any wielded melee weapon) into a **container actor**
   "Dropped: <weapon>" (anyone may open it) and places a **marker token** with the weapon's picture next to the foe's token.
   Without a token of the foe only the container exists.
2. Natural weapons and weapons fixed to the body are not dropped. The system recognises them **by name** (natural, claws, bite, implant, bionic,
   built-in, integrated, mounted, servo-arm, fist, tentacle); a weapon with the item flag `dark-heresy-2nd.implanted` also counts. If the foe wields
   nothing droppable the card says so.
3. With **3 or more degrees of success** the chat card has a "Take the weapon" button for the winner. The button is pressed by the player and
   **validated on the GM client**: the user owns the fighter, the fighter is the winner of the test, the degrees, a **free hand** (one-handed weapon:
   one free hand; two-handed: both) and the weapon still lying there. The weapon is copied into the fighter's items, equipped and put into the free
   hand; container and marker vanish. Nothing is duplicated (one operation id, verified copy).
4. Without the take-over (fewer degrees, or later) the weapon can be moved on like any item between characters (the container is open to all).

Code: `rules/disarm.mjs` (pure), `combat/disarm-drop.mjs` (GM side), `rolls/action-data.mjs` (trigger). Tests: `test/disarm.test.mjs`.
Not automated: picking the weapon up later as an action (it costs an action at the table), "obviously in reach" checks for the marker.
