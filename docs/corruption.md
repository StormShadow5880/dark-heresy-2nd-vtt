# Corruption Track, Malignancies and Mutations

Rules: Core Rulebook p. 290-292 (Tables 8-14, 8-15, 8-16), as given by the project owner. Not checked in Foundry.

## What the system does
- **Tests:** every 10 Corruption points a Willpower test (Malignancy), every 30 a test against two characteristics (Mutation); the modifier follows the track at that value (0 up to 30, -10 up to 60, -20 up to 90, -30 up to 99). The printed track puts the first mutation at 31; the text says every 30. The text decides WHEN, the table decides the modifier.
- **Skipped thresholds** are all done, one by one, Malignancy before Mutation. A fall and a later rise do not repeat tests (the highest value reached counts); a character that is already corrupted when the system sees it for the first time gets no tests back.
- **100 Corruption:** Damned. The GMs get a notice, nothing is removed.
- **Open tests** are a flag on the character (they survive a reload). The test is claimed by the GM client before anything is rolled, so a double click or a second GM does not roll twice.
- **Malignancy:** failed Willpower test, roll on Table 8-15; an entry the character has is rolled again.
- **Mutation:** the player picks two different characteristics that were not used before; both are tested at +0; a failure of either is ONE mutation (Table 8-16). Both characteristics are used up, passed or not.
- **Dark Soul:** at a mutation test the player may pass automatically: no characteristic is used up, a Malignancy is rolled at once (no test) and 1d10 Corruption is booked (which may open new tests).
- **Items:** every Malignancy and Mutation is an embedded item (with its source and the rolls). Characteristic losses (Palsy, Dark-hearted, Morbid, Wasted Frame, Poor Health, Malign Sight, Razor Fangs; Swollen Brute +10) are ONE Active Effect with the dice rolled once and kept. Traits that follow the Corruption Bonus (Multiple Arms, Unnatural Senses, Quadruped, Flyer) are updated when Corruption changes. Deleting the item takes its effect and traits with it. Nothing is removed when Corruption falls.
- **Display:** the Corruption row of the sheet shows the state (Tainted, Soiled ...) with a colour, the number of open tests and a tooltip; the skull button opens the window with the open tests, the used characteristics, the Malignancies and Mutations.

## The tables
Tables 8-15 and 8-16 are copyrighted and are NOT in the repository. The GM imports them from a JSON file (Corruption window, "Import the private tables"): `{ "8-15": [{ "name", "text", "min", "max" }], "8-16": [...] }`. They are stored in a journal entry that only GMs own. Without them a test stays open and says so.

## Not automated (the text is on the item, apply by hand)
Malignancies: Ill-fortuned, Skin Afflictions, Night Eyes, Witch-mark, Fell Obsession, Irrational Nausea, Night Terrors, Distrustful, Ashen Taste, Bloodlust, Blackouts, Strange Addiction.
Mutations: the unarmed attacks of Razor Fangs, Serpentine Tail, Bone-Blades and Warp Gaze; Deathsight, Cursed Fleshmetal, Searing Blood, Witch-Curse (psyker trait, power), Cannibalistic Urge, Corrupted Flesh, It Will Not Die!, Warp Regeneration; the movement change of Swollen Brute; Willpower for any test (Warp Made Manifest).
Also not built: the Mutant background ("may always fail"), the SL choice of an entry (the GM can add the item by hand), the Exorcised start Malignancy.

## Tests
`test/corruption-track.test.mjs` (thresholds, acceptance cases, mutation choice, table re-roll, effects). The Foundry parts (cards, claim, items, effect) are not tested outside Foundry.
