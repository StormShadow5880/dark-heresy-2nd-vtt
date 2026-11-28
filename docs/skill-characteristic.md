# Characteristic of a skill test

**Before:** every skill row had a dropdown (`system.skills.<skill>.characteristic`, the options are the `characteristics` list of the skill in `template.json`). It changed the characteristic **permanently** and every test, the sheet value and the target number used it. Nothing else read it: aptitudes, XP costs and prerequisites never depend on it (tested).

**Data:** `template.json` lists per skill the characteristics in the order of the skill list; the first is the standard (it equals the stored default for every skill, tested), the others are the alternatives the skill list names. Dodge and Parry list none. These lists come from the system data; they were not compared with the printed book here.

**Now (`rules/skill-characteristic.mjs`):**
- The sheet shows the standard characteristic. Players have no dropdown.
- The roll dialog of a skill test has a *Characteristic* choice, the default preselected: standard, listed alternatives (marked "listed alternative") and the other characteristics (marked "GM decision", not presented as listed). The base follows the choice in the dialog. The choice counts for this roll only; nothing is stored on the actor.
- Base = total of the chosen characteristic (with fatigue and effects, as on the sheet) + the unchanged rank bonus of the skill; all modifiers, Fate options and origin bonuses work as before. Rank, aptitudes, XP costs and prerequisites are untouched.
- The chat card names `Skill (Characteristic)` and, when it is not the standard, a note ("listed alternative, this test only" / "decision of the GM" / "GM override").
- **Existing stored deviations** (a stored characteristic that differs from the first listed one) are **kept untouched** as a *GM override*: shown with `*` on the sheet, preselected in the dialog and marked "GM override". Only the GM sees the old dropdown (labelled as override) to change or reset it.
- GM-resolved relationship tests roll elsewhere with the standard value; a chosen alternative is not used there (a notice says so).

Untested in Foundry: dialog, live base display, chat card, GM dropdown.
