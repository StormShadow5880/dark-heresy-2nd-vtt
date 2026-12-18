# Foundry test checklist

The automated tests cover the rule modules. The parts below have only run against stubbed Foundry objects, so they are listed here once
instead of in every feature doc. Tick off a line after a check in a real world (GM and player login).

- **Character creator:** persistence after a restart, pack lookups, chat roll messages, window layout.
- **Unarmed attack:** table row, attack and damage buttons, virtual weapon in the whole attack flow (not in the inventory), dialog row, card button, socket for players, Fatigue on a real target.
- **Ammunition:** reload dialog and nested items, sheet line (loaded ammunition, reserve), effect list on the ammunition sheet, hit card notes, effects written into the compendium items by the build, old characters with loaded ammunition.
- **Combat talents:** attack dialog (disabled actions, talent boxes, two-weapon section), second attack and its card, Fate spending, direct damage on a real target, world option and notice, Inescapable Attack and Killing Strike in both modes, Hand selects of the Combat tab, warning dialog.
- **Tactica Imperialis:** window, dialogs, scene preparation and Combat Tracker row in a real world with GM and player login, real compendium, two GMs at once, dragging the window to the compact width.
- **Opposed melee (retired mode):** setting, card, free defence in a real combat, Feint and Defensive Stance records, socket answers, change of the setting while a card is open.
- **Codex sheets:** window sizes and look.
- **Opposed exchange:** the power test flow after a reload.
- **Elite advances:** panel, dialogs, whispered request, chat card, Untouchable Fellowship display, two GM clients at once.
- **Origin special rules:** dialogs, chat cards, sheet buttons, socket path.
- **Movement:** the movement track in a real combat.
- **Skill characteristic:** dialog, live base display, chat card, GM dropdown.
- **Weapon butt:** buttons, dialog list, card, NPC panel.
- **Action account:** reaction state across a reload, defeated combatant, navigating the tracker backwards.
- **Visual effects:** how the animations look.
- **Psychic targeting:** template circle, line of sight on the canvas backend.
- **Patrons and rest log:** a player client must not see documents with ownership NONE (see the checks in `patrons.md` and `rest-and-clock.md`).
- **Manufactorum, services, curios, starting Solar:** the list in `macharian-requisition-guide.md`.
- **Character sheet in German:** switch the Foundry language to German and open every tab (overview, skills, combat, gear, talents, psychic, advancement, biography): no raw key `DH2.Sheet.…` may appear, texts with placeholders (fatigue, ammunition, armour zone tooltips) read correctly. Texts that come from the rules code (fatigue state, condition and effect texts, advancement details) are still English.
- **NPC sheet:** open an NPC as GM and as player: the GM sees the notes field and the text is kept after closing; the player does not see it; overview shows trained skills; no Fate, Encumbrance, Origin Bonuses; the skills tab starts on *Trained / Known*.
- **GM note on items:** open a Macharius item as GM (the GM note is there, folded) and as player (no note field); typing in the note and closing the sheet keeps the text; a player saving the sheet does not erase it.
- **Enemy compendium and threat level:** store an NPC (copy and move), folder Faction / Role appears in the compendium *Gegner*, the Tactica finds it; NPC header shows the threat level read-only, *not validated* for an old value, *Validate on NPC* turns it green; typing a value by macro `actor.update({'system.threatLevel': 5})` is refused; a locked compendium shows the notice.
- **Manufactorum item card:** click the info icon in the detail view (not in the list) as GM and as player: the item sheet opens, the row is not selected by the list click; a player without access to the compendium gets the notice instead of an error.
- **Treasure board:** as GM select two NPC tokens (one with a loaded weapon), open the board (token tools, sack icon), *New treasure board*, *Add from selected tokens*, *Add amount*: lines appear grouped by token, the weapon without ammunition and an ammunition line below it. The player does NOT see the draft. *Open for everyone*: the board opens at the player, who marks lines and enters money (more than the pool is refused); two players mark the same line: *disputed*, closing is blocked until the GM decides. Split a stack. Close: items are in the inventories (weapon and ammunition separately, no duplicate ammunition), Solar is booked once, the chat card and the log entry exist. Close twice quickly: nothing is given twice. A player cannot mark for another player's character. Switch the module off: no sack icon.
- **Loot tables:** the compendium *Loot tables* has six tables (Tables folder). Open an NPC as GM: below the GM notes the loot type list shows the suggestion; choose two types and reload the sheet: the choice stays. On the treasure board select NPC tokens and click *Roll random loot*: lines *<token> (random)* and Solar appear (Troop 1 roll, Master 3 per type); rolling nothing says so.
- **Points table:** import the 20 reference profiles (Threat analysis tab), analyse an NPC with a role: the *Points table* block shows base value + points per criterion and a value; *Use this value* fills the final TV; validating that value is stamped *estimate*; without a role the block says so; the calibration shows the points deviation.
