# Party overview and group tests (GM)

Project feature of this software. **There is no rulebook rule behind the group test**: nothing here is quoted from the Dark Heresy rules.

## Party overview
Scene controls (token tools) → "Party overview" (GM only). One row per player character (an acolyte with a player owner; the button "Show all acolytes" lists every acolyte): Wounds (bar), Fatigue (bold when above the limit), Fate, Corruption, Insanity, Solar, free EP, conditions, owning player. The name opens the sheet. The window follows the characters (changed values, conditions). Nothing is changed in it.

## Group test
Tick the characters, choose a characteristic or a plain skill and a modifier (limited to ±60), "Roll". Every character rolls one ordinary test (own value + modifier, never below 0; the same check as every other test, with dice animation). One chat card lists target, roll and degrees per character, how many succeeded, and the best and worst result (all that share it). Characters that cannot take the test are listed as skipped.

What the group result means ("the group succeeds if …") is **not calculated**; the card says so. Specialist skills: a **speciality** is chosen by skill + speciality ("Common Lore: Imperium", id `spec:commonLore.imperium`) from the specialities that at least one shown character has taken. Every character is tested with exactly this speciality; a character that has not taken it is listed as "not available" – no similar speciality and no untrained value is used (the system has no rule for untrained specialities).

**Visibility:** the Foundry roll modes (public, GM roll, blind GM roll, self roll) are offered, preset with the current setting. The single rolls, the summary and the card are ONE chat message with one visibility (whisper recipients and `blind`); the rolls travel with the message (no separate public dice animation); an unknown mode fails closed (GMs only). Players that are not recipients get no message, no roll and no dice animation. The card is never updated afterwards (nothing to leak later).

## Limits
- Not run in Foundry; logic and process are tested without Foundry (`test/party.test.mjs`).
- Whether a hidden roll shows nothing on a player's screen (dice animation of Dice So Nice, chat log) has to be checked in Foundry.

## Manual test in Foundry
1. As GM open the overview from the token tools: player characters appear with the right values; change wounds on a sheet → the row follows; add Burning → the condition appears.
2. Tick two characters, Agility, +10 → one card, two lines, targets = Agility total + 10, dice shown; summary counts match.
3. Choose a skill one character has untrained: its own `current` value is used.
4. Modifier 500 → card shows +60. Nobody ticked → warning, no card.
5. As a player the tool button is not visible.
6. Speciality: two characters, one has Common Lore (Imperium), the other not → the second is listed as not available.
7. Blind GM roll: log in as a player in a second window: no card, no dice.
