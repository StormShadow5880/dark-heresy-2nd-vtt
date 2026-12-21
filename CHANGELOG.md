# Changelog

All notable changes of the Dark Heresy 2nd Edition system for Foundry VTT.
Rules that were **taken over from Imperium Maledictum** are marked with **[IM]** and described in
[`docs/imperium-maledictum-imports.md`](docs/imperium-maledictum-imports.md). Search the repository for `IM-0` to find them.

## [1.9.0] – Unreleased

- **Fix: "Create Character" for players**: the button in the actors directory was hidden for players without the Foundry permission "create actors" (only the GM saw it). It is shown to everybody now; a player without that permission asks the GM window to create the character (owned by the player, only for the asking user, once per request) and waits for it; without a connected GM a clear message appears.
- **Fix: Servo Claw in the Manufactorum**: the Servo Claw (MRG, 3,000 Solar fixed price, availability Scarce) was a parked *hold* record; it is released for trade like the three released armour mods (single entry, no other *hold* record changed).
- **Tickets (new, module `module-tickets`)**: a ticket system inside Foundry (scene control: token tools, ticket icon; `game.dh.tickets.open(id?)`). Everybody creates tickets (bug, rules question, wish, task) with title, description, labels and `#12` links between tickets; version, scene, character and active modules are attached automatically. Status Open / In progress / Done / Dropped, priority and assignment (GM), comments (edit and delete your own), a full history of every change, archive instead of delete. **Smart tracking**: the filters *Mine* (created, assigned or watched), *All*, *Unread* (personal, per client), status, type, label and search (words or `#number`); watching a ticket (automatic for authors, assignees and commenters) gives a notice on new comments, status changes and assignments; the GM gets a notice for every new ticket; the tool button shows the unread count. One reducer (`rules/tickets/store.mjs`, tested) decides who may do what; the executor GM writes, all clients repaint live; drafts, focus and scroll survive. All tickets are readable by every player (there is no private ticket).
- **Treasure board: wear of the loot (house rule)**: when enemies are added (tokens or random loot) the GM picks per enemy *Clean / Worn / Shot to pieces* (suggestion: *shot* when the remaining wounds at death are at or below minus 5). Armour and weapons can then lose ONE craftsmanship step (never below Poor): worn = 1d10 at or below 3 for both; shot = armour always, weapons 1d10 at or below 5. The row shows *worn: Good → Common*, the GM can reset it in the *Edit* dialog; the lower quality counts in the Manufactorum price. World settings (module Treasure board): on/off and all thresholds, so nothing is a fixed rulebook value. Ammunition and other item types are not touched.
- **Treasure board redesigned (Schatztafel)**: new window after the supplied design (bordeaux header with eagle and gold sweep, two columns: loot grouped per defeated enemy and collapsible, acolytes with Solar funds on the right). Item art with hover tooltip (description, stats, traits) and a read-only look at the item by click; per row *Mark / Withdraw*; overlapping portrait tokens in the colour of each player, own mark teal, disputes red and pulsing, GM assignment marked. **The character of a player is fixed** (`game.user.character`, frozen when the board is opened; no dropdown; players without a character only watch; a later character change moves no marks). Funds: big free amount, animated bar in the player colours, own share editable (no negatives, no overbooking; the executor GM decides concurrent input). GM: draft first, tokens, random loot, Solar, open for all, decide / split / remove, review dialog before the final close, wax seal *VERTEILT*; the closed board stays visible as protocol until a new one is started. Rarity frames by availability stage (neutral to imperial). Animations only on real changes (diff), respect *Reduced Motion*; quiet sounds can be switched off (client setting *Treasure board: sounds*). All operations run through one tested reducer (`applyOp`). Includes the live-refresh fix below.
- **Treasure board fix**: the window stayed empty after the very first *New treasure board* (the first save creates the setting, which the window did not listen to); it now repaints on creation and on updates.
- **Tactica Imperialis, points table per role**: a second, explainable estimate in the threat analysis: base value of the role plus points per criterion (damage per round, wounds, armour + Toughness Bonus, traits, psy rating, fear, extra actions + reactions), fitted to the imported reference profiles (at least 10; more of a criterion never lowers the TV). Shows the breakdown, a button takes the value as final TV, the calibration shows its held-out deviation. House rule.
- **Guide for rating enemies**: `docs/tactica-enemy-guide.md` (role, complete profile, read estimate and range, judge, validate, store), marked as house rule.
- **Treasure board (new, module `module-loot`)**: shared loot of a scene. The GM adds the equipment of selected tokens (items, loaded weapons with their ammunition as an own line) and money, opens the board for everyone; players mark what they want live, the GM decides disputed lines, splits stacks and closes the board; then items are copied to the winners and the money is booked on their Solar account. Money is shared freely (everybody enters what they take, never more than the pool). Summary card in the chat, protocol in the GM journal *Dark Heresy: loot log (GM only)*. The source tokens are not changed. See `docs/loot-board.md`.
- **Loot tables per enemy type**: compendium *Loot tables* (Human, Chaos cultist, Daemon, Machine, Xenos, Beast; house rule, approved proposal) and the button *Roll random loot* on the treasure board (Troop 1, Elite 2, Master 3 rolls per type). New NPC field `system.lootTypes` (several allowed) in the NPC sheet; without a choice the type is suggested from traits and faction.
- **Tactica Imperialis: one method**: the goal is always group TT x the percentage of a fixed level (Trivial to Extreme). Removed: the second mode (DH2 table level), the free percentage and the circumstances correction. Older plans are mapped to the nearest fixed level when they are opened or imported. See the section *The method* in `docs/tactica-imperialis.md`.
- **Tactica Imperialis, estimate for Masters**: with at least five Master references the estimate follows a linear trend over a power score instead of the median of the nearest profiles, so it can leave the range of its neighbours (before: capped near 30 although Master TVs span 17-50). The special-abilities area now weighs 30 (was 15). On 20 reference profiles the mean error of Masters dropped from 9.1 to 6.2 TV; Troops and Elites are unchanged.
- **Tactica Imperialis, logic fixes**: *Validate on NPC* records what backs the value (rulebook / estimate / by hand, a manual value needs a confirmation) and shows it in the header; the validated value is the single source (beats and removes the GM value); the role of a new NPC is empty instead of *troop*; the Toughness Bonus is no longer counted twice in the defence area of the estimate.
- **Enemy compendium**: Actor compendium `world.enemies` in the world (folders Faction / Role), button *Store in enemy compendium* on the NPC sheet (copy or move), `game.dh.enemyPack.storeAll()`; read by the Tactica Imperialis.
- **Threat level of NPCs validated**: shown read-only in the NPC header; set only by the new button *Validate on NPC* in the Tactica threat analysis (stamp on the actor); manual changes are blocked, older values show *not validated*.
- **Manufactorum: item card**: an info icon next to the item name in the detail view opens the item sheet of the compendium item.
- **GM note on items**: every item has a new field `system.gmNote`; the item sheet shows it to the GM only, folded by default. The Macharius entries no longer carry the block *House rules and import notes* in the description: management and import notes (GM review, trade lock, handle manually, price hints, trait lists) moved to the GM note; rule lines and alternative profiles stay in the description without a heading. Script: `scripts/mrg/gm-note.py`. The note is hidden in the sheet only: a player with observer rights could still read it in the item data.
- **Characteristic tiles smaller**: ten in a row down to a sheet width of 820 px (before: only above 1000 px, so a normal NPC sheet showed two rows of huge square tiles); in the narrow layout the tiles are low instead of square.
- **NPC sheet optimised**: new GM notes field on the overview (`system.notes`, shown only to the GM); the overview lists the trained skills (best values first, at most 8) instead of favourites; the skills tab starts with the filter *Trained / Known*; hidden for NPCs: Fate (status tile, fate-for-fatigue button, Fate heal), Encumbrance, Origin Bonuses. Existing NPCs keep working (the new field is empty).
- **Character sheet cleaned up and translated**: ambiguous labels clarified (Armour (body) incl. Toughness Bonus, Move (half), Favourite Skills instead of Key Skills, Origin Bonuses, Influence (characteristic), EP instead of XP, tooltips for Pen / Char. / Mod. / Target); all sheet texts (about 390) moved from the templates into the language files (`DH2.Sheet.*`, English and German); tab, gear group, armour zone and resource labels are translated too. Test `sheet-lang.test.mjs` checks that every key exists in both languages with the same placeholders.
- **Manufactorum simplified**: removed unused or redundant checks: haggling (never wired), the request throttle, the revision check of the locations, the internal busy lock of the order and service flows, and the filters Tag, Availability tier and Maximum price in the shop window.
- **Manufactorum: category Armour mods**: armour modifications are a tradable type now (category *Armour mods* in the shop). Three Macharius armour mods with a fixed price (Auspex Array Helmet, Mounted Pict Recorder, Reinforced Mirror-visor) are released; Additional Armour Plating and Ceramite Plating (relative price) stay locked; owned armour mods can be sold like weapon mods.
- **MRG item texts shortened**: the descriptions of all 378 Macharius entries (goods, curios, services) are now short texts in the style of the DH2 entries, with special rules kept and the house-rule notes below; the full handbook text stays in the flag `mrg.handbook`.
- **Manufactorum (new, module `module-market`)**: shop window with availability checks (d100 against the chance of the market profile of the world), cart and purchase in Solar, selling with buyer search and pushes, imperial locations managed from the clock (the clock shows the place, `-none-` when there is none), GM blocks / releases / authorisations, trade history with undo. All money and rolls run on the executor GM. See `docs/manufactorum.md`; availability of the compendium items: `docs/manufactorum-availability-report.md`.
- **Manufactorum: eleven availability stages (Phase 2)**: the market now uses the eleven Dark Heresy stages (Ubiquitous … Unique) with the binding Dark Maledictum matrix instead of four tiers; stage colours and a traceable calculation in the shop; craftsmanship Poor -1 / Good +2 / Best +4; local modifiers in single stages (old ones are read converted, specialisations +-2, limit +-10); SL exclusive items (16) need a release in addition to their rarity; *Improvised* and *Unarmed* are not tradable (`market.tradable = false`); selling variant B (two stages per halving); optional stock quantities (setting, default unlimited); new trade tag *drugs*; approved market list `src/data/market-list.json` written into the items by the compendium build. The migration of an existing world is manual and backed up (`game.dh2Market.migration`). See `docs/manufactorum.md` and `docs/availability-audit/PHASE2-REPORT.md`.
- **Manufactorum update**: availability is rolled for the whole market once per visit (world setting *Manufactorum: roll the availability … new visit*, also button *Markt auswürfeln* for the GM), so every character sees the same result; the executor reads its own newest copy of shared settings (no stale read between two shoppers); thumbnails and item description in the shop; the cart is a modal; *Only available* filters by market status; filters react while typing; compact header.
- **Manufactorum: out-of-turn acquisition**: for goods that were not found a player can ask the GM for an Influence test (DH2 availability and craftsmanship modifier, GM modifier optional); on success the character may buy the item once. New tab *Requests*. The modifier table must be checked against the book (`rules/market/acquisition.mjs`).
- **Opposed melee retired**: melee is always played by the Dark Heresy 2E rules. Dodge and Parry against a melee attack use the Reaction like every other evasion (before, the old *Opposed Melee* world setting made them free, so the test ran although no Reaction was left). The setting is hidden, a stored value is ignored.
- **Character creation: free distribution of the dice (house rule)**: all characteristics are `20 + 2d10`, the home world adds +5 / -5 separately (no more 3d10); the nine characteristics can be swapped as often as wanted with the ⇄ icon (only the dice move, the modifiers stay), with a button to restore the original distribution. Drafts begun with the old method keep their dice until the player adopts the house rule. Point buy unchanged. The creator guide explains it (de/en).
- **"Acolyte" is now "Agent"** in all texts the players and GMs read (character creation, actor type label, settings, compendium descriptions, docs). The technical actor type key stays `acolyte` (and the class and file names), so existing characters and worlds keep working unchanged.
- **Tactica Imperialis (new, GM only)**: encounter planner with group budget (DH2 table 12-1, house-rule percentage goals), enemy database, creature threat analysis by comparison with official reference profiles (no invented numbers: the reference list is empty until profiles are imported), waves, scene preparation with preview, add to combat, and a GM row in the Combat Tracker. Plans are kept in a GM-only journal. See `docs/tactica-imperialis.md`.
- **Character creation: no wounds any more**: the creator no longer rolls (1d5), calculates or shows wounds, and the home worlds carry no wound values. Wounds follow the official Imperium Maledictum formula on the sheet; a new character gets its maximum from the existing wounds sync. The step is now called *Fate and Omens*.
- **Macharian Requisition Guide (import 2.0, not published)**: four new compendia (159 goods + 8 own locked entries "(MRG)" for items that already exist, 100 curios, 111 services, D100 table); 68 goods are tradable in the Manufactorum, the other 91 stay locked until the GM releases them; weapons with two profiles (Combat Blade, Deluge, Seismic) offer a profile selector at purchase; new tab *Services* (93 fixed, 10 quote by the GM, 8 blocked; one booking per order id; no inventory); GM tab *Curios* (D100 or choice, no trade); starting Solar of eight roles replaces the empty account once at the end of the creation. Texts are English plain text (the item sheet shows no HTML). Existing worlds and characters are not migrated. See `docs/macharian-requisition-guide.md`.
- **Compendium folder**: all compendia of the system sit in one folder *Dark Maledictum* in the compendium sidebar (sub-folders Equipment, Character, Tables, Macharius), declared in `system.json` (`packFolders`, Foundry 13+). Compendia of other modules are not touched and stay where they are.
- **MRG goods in the official compendia + `system.origin`**: the goods of the Macharian Requisition Guide now sit in the compendia of their type (Weapons, Armour, Tools, Drugs and Consumables, Cybernetics, Ammo, Weapon Mods); new packs *Gear* and *Armour Mods*. Every item carries `system.origin` (`dh2`, `im`, `mrg`, `house`, `unknown`), derived from its printed source at build time, never guessed. Existing compendium ids are unchanged. See `docs/macharian-requisition-guide.md`.
- **Character creation: info button at every choice**: next to each selection (skills, specialities, talent packages, traits, aptitudes, characteristics, omens) an info icon opens a window that explains the selected entry and all other options (aptitudes and characteristics from the guide, skills with a short generic description, talents and traits with the original compendium text). It only explains, nothing is decided (de/en).
- **Character creation guide**: every step has a collapsible explanation (personal setting: automatic / collapsed / hidden), plus tooltips for attributes, aptitudes, terms, XP costs and talent prerequisites, all calculated from the existing rules. The explanation is now closed by default and opens as a window (modal) from a button; the personal setting also offers *collapsed*, *expanded* and *hidden*.
- **Movement**: with *Movement takes actions* a token can only be moved on its turn (GM excepted); the ruler is blue up to the half distance (the rest of an already paid Half Action included), yellow up to the full distance, red beyond what the actions left allow; a movement ending in red is refused and the token stays. See `docs/movement.md`.
- **Gear list: weapon qualities in the row** – active qualities (Tearing, Reliable, Blast (4) …) sit as small chips in the empty middle of the weapon row; hovering one shows a line of flavour text (`rules/special-fluff.mjs`, one line per quality of the compendium).
- **Solar panel simplified**: the Gear tab shows only the balance and an account button; bookings (earn, spend, buy, give) and the recent log are in the account dialog.
- Psychic powers: new Biomancy power **Seal Wounds** (child of Shape Flesh); **Shape Flesh** can restore a lost body part (Toughness test, unconscious on failure). Review template: `docs/psychic-powers-seal-wounds-shape-flesh.md`.
- **Clock rebuilt as a slim bar** (dark red and gold, pure CSS, the image files are removed): time on the first row, a second row with the imperial date and the mission with its day (click opens the context), status dot with play/pause, mode menu (Normal 1:1 / Roleplay 1:N / Pause), "+ Zeit" menu (+10 min, +1 h, +8 h, +24 h), rest menu (short 1 h, long 8 h, plan), gear, collapse and close. New world setting *Roleplay factor* (default 3). The option *Clock: fully opaque* is gone.
- The imperial **clock is a floating window** instead of a fixed bar at the top of the screen: drag it anywhere (the place is remembered), reduce it to a pill with date and time, hide and show it with the hourglass button in the scene controls, Alt+K or the setting. The tracker-avoidance position settings are removed. See `docs/world-clock.md`.
- Psychic Disciplines window as a **constellation**: stars and lines on a night sky in the colour of each discipline, hover shows the cheapest way to a power with its cost, sustained powers burn as an aura, a newly learned power ignites. See `docs/psychic-trees.md`.
- First Aid and Seal Wounds: **one attempt per patient until the next long rest** (counter raised by the "24 h rest" dialog) instead of a 24 h clock limit; the character sheet shows who was tended, with a line of flavour text. Seal Wounds heals PR + degrees (critical first) and stops Blood Loss; a failed Shape Flesh body-part restoration knocks the patient out (waking fatigue = Fatigue Threshold − Toughness Bonus). The setting *First Aid: what starts the 24 hour limit* is removed. See `docs/healing.md`.

- Critical effects with conditions: every critical table entry has a stable id (`energy.arm.5`); entries that name Fatigue, Stunned rounds or Blood Loss unconditionally get a button "Apply effects" with a preview (condition, duration, full entry text). Dice in the entry are entered by hand, nothing else is automated, nothing is applied twice (GM executor, markers per consequence). See `docs/critical-effects.md`.

- Betäubt-Bonus +20, Shocking, item quantities and nested weapon copies in the creator/transfers, Solar buy/sell, GM executor against double execution, group tests with specialist skills and roll visibility, and EP rollback power dependencies: see `docs/stunned-and-shocking.md`, `docs/trade.md`, `docs/gm-coordination.md`, `docs/party-overview.md`, `docs/xp-rollback.md`.

- GM party overview (token tools): wounds, fatigue, fate, corruption, insanity, Solar, free EP and conditions of all player characters, following the characters live; and group tests: chosen characters each roll an ordinary test of a characteristic or skill with one modifier, one chat card lists the results (counts, best, worst). The meaning of the group result is not calculated: no rulebook rule. See docs/party-overview.md.

- EP purchases can be taken back (GM, button in the Advancement Log): allowed as long as no later purchase depends on it (a later advance of the same value, a later talent that would lose its prerequisite, a later power whose way through the tree would close); otherwise the dependent purchases are listed and have to be taken back first. The paid EP are refunded, the advance or the bought item is removed, the entry stays in the log marked as refunded and a refund entry is added. Purchases from now on store a purchase record; old entries without it are never estimated, the GM refunds an amount by hand. Project rule, not a Dark Heresy rule. See docs/xp-rollback.md.

- Solar as a whole-number money stock per player character (earn, spend, give; log; no negative balance; every booking has an id so nothing is booked twice) and giving items to another character with `quantity` (stacks, split, merge; unequipped kit only). Transfers run on the active GM client, the second half is taken back if it fails. Project rules, not Dark Heresy rules. See docs/transfers.md.

- Conditions (Burning, Bleeding, Stunned, Unconscious) are effects with a stable id, a source and a way of ending (fixed turns/minutes, by test, by hand). Turn start duties run once per round and character on the GM client (Bleeding 1 Fatigue; Burning: Willpower test, fire damage, Fatigue; Stunned: own turns count down), treating Bleeding and putting out Burning are once per round, and a Stun Attack that stuns creates the condition (a tie: 1 Fatigue, no stun). New condition list on the Combat tab. The Bleeding/Burning apply buttons are gone: the GM client applies them (with Undo). See docs/conditions.md.

- Items have a price in Solar (`system.price`, shown on the item sheets). The prices of the compendium items come from `src/data/item-prices.yml` (project list, not a DH2 rule; status per entry kept there) and are written by the build. Items already in a world (world items, items of characters and unlinked tokens) get the price of the matching compendium item once at the first start of the GM (same type and name; a price that was set is never overwritten; nested items are not touched).

- Jams and overheating are a weapon state (thresholds by fire mode, Reliable/Unreliable, Spray natural 9, cooldown n+2, clearing with a full action and a Ballistic Skill test); stun tie gives 1 Fatigue and no stun. See docs/weapon-trouble.md. Texts through translation keys (new lang files en/de). The stun comparison value is shown by its parts.

### Combat talents

- Psychic Disciplines (draft): a window with the five trees (graph and list, states with icon and text, reasons one by one, "Learn" opens the Spend EP confirmation). Buying a power now checks Psy Rating 1, the complete way through its tree and its explicit prerequisites (characteristics, Psy Rating, skill ranks, talents). Without a Psy Rating the purchase is blocked (GM can override). Three uncertain lines in Telepathy are drawn dashed and only let the GM confirm. Vortex of Doom costs 400 EP (was 500), two typos in prerequisites fixed. Open it from the Psychic tab, the Development tab ("Discipline trees") or the Psychic Powers list of Spend EP. See docs/psychic-trees.md.

- Range: the distance is measured between the token centres, with the straight line as a fallback when the grid gives nothing; it is measured also when the token is the one of an unlinked actor (an enemy copy on the map): before, the distance of such a token counted as 0.
- Range: Point Blank now applies at 2 metres or less (before, only at exactly 2 metres: 1 metre counted as Short Range).
- Undo: a hit that was applied can be taken back from its chat card (attack card rows and hand-assigned damage): the wounds, critical damage and Fatigue of that hit are given back relative to the character as it is now (later healing or hits stay), once only, for the GM and the owner. The Refund button of a roll card works once only. See `docs/damage-undo.md`.
- Weapons: the hand of every equipped weapon is chosen in its own row (Main / Off / Both for a two-handed weapon) instead of two boxes above the table; a drawn weapon takes a free hand by itself. The old boxes never got their choices (fixed by the rewrite). The action buttons have room again.
- Psychic Disciplines: the tree is now a picture (SVG) with round power icons, soft glowing paths and a pulsing ring on powers you can learn; drag to move, wheel or buttons to zoom (own code, no library). A click opens the power in a dialog (what it asks for, Power card, Learn) instead of under the picture. The list is folded away below.
- Test-game fixes: *Holding the Warp* now appears for the player who owns the character (not always the GM); copies of an enemy on the map keep their own actions and Reaction (the token counts, not the original actor); the attack dialog of a ranged weapon has a *Shooting into a melee (−20)* box (the talent Target Selection removes the penalty); the Stun Attack is now an attack roll (−20) that the foe may Parry or Dodge, only a blow that is not turned away is followed by the stun roll. The melee house rule stays an optional world setting (default: Dark Heresy 2E).

- Animations: with several tokens of the same actor on the map, the targeted (or controlled) token gets the animation, not the first one found.
- Texts, second pass: the opposed-test card, the healing and rest dialogs and the creator speak in the voice of the setting; formulas sit in folded "numbers" lines.
- Texts: notifications, action results (Feint, Knock Down, Stun, Spray, Suppressing, jams) and hints in the creator and advancement sheets are shorter and in the voice of the setting; the formulas and tests behind them sit in folded "numbers" lines.

- Vehicle sheet: now in the dossier design (hull, armour, movement, weapons, traits). The Rear armour field showed the side value, fixed. Create Actor lists the types as Acolyte, NPC, Patron, Vehicle.

- NPC sheet: now the dossier design of the character sheet (overview, skills, combat, gear, talents, psychic) without advancement, biography, origin, aptitudes and patron; the header has faction, subfaction, type and threat. The old NPC sheet and its template are gone.

- Visual effects: every psychic power has an animation by type (Bolt, Barrage, Storm, Blast) or by what it works on (thread of will to a target, discipline sigil on the psyker or at a chosen point). See docs/visual-effects.md.

- Opposed psychic tests (e.g. Dominate): the roll card tells the result in one plain sentence ("Your will prevails", "The target's will holds", "Both minds falter"); the rolls, degrees and tie rule are folded into "The numbers".


- Attack card with several targets (Blast, Barrage): one tight line per target (verdict, wounds, critical, wounds left); the hit location, critical text and the arithmetic are folded into "Details".


- Blast: several tokens of one actor (linked tokens) are separate rows on the attack card and can all be answered (before, only the first row worked); the area check and the dodge move use the token, not only the actor.
- Blast on a point of the map: the JB2A blast animation plays there too (it needed a token before).
- Picking a point on the map minimizes the open windows and restores them afterwards.

- Psychic targeting: powers can have a chosen maximum radius (Manipulate Flame), a second point (exit of the Gate of Infinity, checked like the first) and Fiery Form is marked as Self. New data fields `system.targeting.radiusMax`, `exit`, `entryRange`.

- Blast: a target that dodges successfully is moved to just outside the edge of the area (any direction; setting "Blast: A Successful Dodge Leaves The Area").
- Psychic powers: `system.targeting` (kind Blast, radius formula) added to the powers whose text states a fixed radius (Inferno, Shockwave, Holocaust, Chronosphere, Freeze the Soul, Vortex of Doom, Chrono Shield, Objuration Mechanicum, Cursed Earth, Black Sleep, Telekine Dome). Powers with a chosen maximum or several points are left open.

- Blast: a power without a radius in its data asks for the radius before the roll (no "missing data" afterwards); after a successful Blast the area is drawn and everybody inside the radius (not the attacker) becomes a target at once (setting "Blast: Check The Area Automatically"; the Check Area button stays as the manual way). With `game.dh.debug = true` every shown dice animation is logged. Not yet tested in Foundry.

- Psychic power targets (`docs/psychic-targeting.md`): the starting target or the centre of an area (a point picked on the map for a Blast) is fixed and checked before the Focus Power Test (range, line of sight where possible); Self targets the psyker; new optional data `system.targeting` (kind, radius ...); missing data is marked as a manual rules check, a GM can resolve manually (never shown as verified); every card stores the origin, PR and roll. Not yet tested in Foundry.

- Opposed tests on one card (see `docs/opposed-exchange.md`): psychic powers, Feint, Knock Down and a new general skill/characteristic test (Combat tab, "Opposed Test (Target)") run as one exchange with both sides, roll buttons, Fate re-roll, confirmation, status, winner with the deciding criterion and a Roll Details fold-out. GM-authoritative, stored in the chat message, GM decision for double failure / complete tie (DH2 p. 24). The optional opposed melee mode is unchanged. Not yet tested in Foundry.

- Opposed psychic powers run in three steps when the target's player rolls: card 1 the attack (the test of the power), card 2 the target's defence with the roll button, card 3 the resolution with both tests side by side and the reason. Not yet tested in Foundry.

- Clock bar is hidden while a combat is running and shown again when it ends (client setting "Clock bar: hide during combat", default on). Not yet tested in Foundry.

- Clock bar: also finds other modules at the top centre by what is on screen there (not only by known selectors) and moves below them. Chat pop-up: the containers above it are lifted while it shows, so it stays in front of open windows. An opposed power without a targeted token now warns (no opposed test without a target). Not yet tested in Foundry.

- Opposed psychic powers (e.g. Dominate): the target's player gets a chat card with a roll button and rolls the opposed test themselves (the GM can roll for them). No active player owner, or no roll within 90 seconds: automatic roll as before. World setting "Opposed Psychic Tests Rolled By The Target" (default on). Not yet tested in Foundry.
- Opposed psychic tests are decided in the order of the DH2 core rules (p. 24): only one success wins, then more degrees, then the higher characteristic bonus, then the lower roll; both failed = no result (the GM may let both roll again). The card names the reason. Melee is unchanged. Not yet tested in Foundry.

- Attack card tells the result in words: "<Weapon> hits the <Zone> (+N degrees of success)", one line per hit when there are several, the defence with "failed by N degrees", and the calculation in the open when nothing came through (0 wounds). The full calculation stays in the fold-out.

- Weapon Butt: a melee attack with a wielded Basic weapon (Weapon Skill, 1d10−2+SB Impact, Pen 0, Primitive 7, Unbalanced, Weapon Training Low-Tech or −20); no ammunition, the weapon stays unchanged. See `docs/weapon-butt.md`.

- Swift / Lightning Attack need their talent (world option), weapon restrictions per rule, data-driven talent options in the attack dialog, Inescapable Attack and Killing Strike in both melee modes, two-weapon combat. See `docs/combat-talents.md`.

### Optional melee rules

- World setting *Melee Combat Rules*: Dark Heresy 2E (default) or *Dark Maledictum – Opposed Melee* (opposed attack/defence, free Parry/Dodge, house rule for several hits). See `docs/opposed-melee.md`.

### Ammunition

- One data source for ammunition effects (`src/data/ammo-effects.yml`), effective profile per attack, 59 standard magazines, magazines in the inventory with a reload dialog and a reserve display. See `docs/ammo.md`.

### Origins, second pass

- Shrine World: every Fate Point spend rolls 1d10 (1 = free), once per request. Highborn: `game.dh.loseInfluence`. Garden World: remove Insanity for 50 EP with GM approval. Exorcised: chosen malignancy, +2 Insanity Bonus helper for Fear. Private tables 8-15 / 8-16 as separate sources. See `docs/origin-special-rules.md`.

### Origins: Pellenne, Kul, Daemon World, Outcast, Kalto

- Pellenne: choose exactly one of Hatred (Mutants) or Dark-sight in the wizard. Kul: the free Forbidden Lore ranks are calculated from the Intelligence Bonus at the end of the creation (project decision). Daemon World: more ranks of Psyniscience need the Psyker aptitude. Outcast: the fatigue threshold includes +2 Toughness Bonus. Kalto: the first level of fatigue has no effect (project decision for the rest). See `docs/fatigue.md` and `docs/origin-special-rules.md`.

### Mutant background

- The Mutant chooses exactly one starting trait in the wizard (with its parameter; Unnatural traits also set the unnatural bonus), has 10 Corruption and rolls the starting mutation (5d10, saved; the concrete result of Table 8-16 stays open until the table is available). Changing the background removes the trait. See `docs/expansion-content.md`.

### Fatigue display

- The fatigue row no longer breaks into two lines (the Fate Point button had no column). "Unconscious" (fatigue over the limit) is shown in orange in the header next to the wounds, where "Dead" appears.

### Wounds: fixed maximum

- The maximum wounds are fixed for players: with the Imperium Maledictum rule (now the default of the setting "Maximum Wounds Rule"; a world that saved another choice keeps it) the maximum is calculated and only the GM can add a modifier; with the manual rule only the GM can change the maximum. Players see the value only.

### Character creation: wounds and skills

- With the Imperium Maledictum wound rule (world setting) the wizard does not ask for a wounds roll: the maximum is calculated from the final characteristics (Strength Bonus + 2 × Toughness Bonus + Willpower Bonus) when the character is created, and shown as calculated in the vitals step and the summary. Without that rule the roll works as before.
- Skills in the wizard use readable names and the training with its bonus (Known (+0), Trained (+10) …) instead of lowercase "rank 1".

### Optional modules

- Module state: every hidden flag of the system is registered in one list; the GM sees and resets the state of a character (timers, combat counters, locks) with the database button in the dossier header. See `docs/modules.md`.

- One source for the creation data: the rules lists of backgrounds and roles keep only name, bonus and source (and the role aptitudes); starting skills, talents, equipment and aptitude choices exist once, as structured data in `creator/data.mjs`.

- The old "Classic" acolyte sheet was removed (the dossier is the only character sheet), with its template and 10 panel templates that nothing used any more. NPC and vehicle sheets are unchanged; characters that had the classic sheet selected open with the dossier.

- Time (clock bar, running clock, rest planner) and Patrons/relationships can be switched off, like the existing switches for the action account, the sustained powers question and the visual effects. A part that is off does not start. See `docs/modules.md`.
- `template.json` cleaned up (see `docs/data-models-migration.md`); aptitude items now have description and source fields.

### Expansion content (DLC) and sources

- 21 specific home world locations from the Enemies Within/Without/Beyond and Forgotten Gods books. Home world, background and role are grouped by book in the header select; the source (book and page) is shown in the tooltips and with the origin bonuses. Quarantine World corrected (+Perception). The character creation wizard offers all of it (31 home worlds, 6 backgrounds, 4 roles, marked DLC with book and page); the home world step has two stages (type, then general variant or specific world). See `docs/expansion-content.md`.
- Home world, background and role are fixed for every character: players cannot change them (lock symbol, disabled selects, changes by other ways are rejected). The GM can change them and can lift the lock of one character with the lock button in the header (and lock it again).

### Fatigue fix and consequences

- Characteristics halved by fatigue and the skills based on them are marked in orange. Over the fatigue limit the sheet shows an "unconscious" banner (10 − Toughness Bonus minutes) with a "Wake up" button; the chat reports crossing the limit. More than twice the limit: dead. The unconscious time and the recovery run on the game clock (automatic wake-up, rest planner and 24 h rest reduce fatigue, a Fate Point removes all). Rule text from the errata summary, see `docs/fatigue.md`.

- The fatigue limit (Toughness Bonus + Willpower Bonus) is calculated from the bonuses before fatigue. Before, it shrank while the fatigue rose (a higher fatigue halves Toughness), so the counter stopped at e.g. 5 of 6. See `rules/fatigue.mjs`.

### Combat: action account

- Reactions: one per combat round, used by Dodge and Parry (not by Take the Hit), shown on the Combat tab; Defensive Stance gives one more, All Out Attack gives it up; the GM confirms a Dodge/Parry without a Reaction left. See `docs/action-account.md`.

- Each turn a character has 1 Full Action (= 2 Half Actions). Weapon attacks, psychic powers and sustained powers are taken from it; if something does not fit, the player is asked. The Combat tab shows the account and lets you take other actions by hand. See `docs/action-account.md`.

### Psychic: sustained powers at the start of the turn

- In combat the psyker is asked at the start of his turn which sustained powers he keeps. Free actions cost nothing, the others are taken from the actions of the turn (1 Full Action); powers that are not ticked end. See `docs/sustained-powers.md`.

### Item sheets: codex design

- The tab pages of weapon and armour use the titled panels (Loaded Ammo, Weapon Mods, Weapon Special, Armour Mods, Active Effects) like the psychic power sheet; the psychic power sheet has the eye divider.

- All item sheets (talent, trait, gear, weapon, armour, cybernetic, force field, ammunition, weapon modification, attack special, critical injury, peer/enemy, journal entry, storage location, psychic power and generic) share one layout: header, stat bar, facts, section and tabs. Before this entry: talent, trait, gear, weapon, psychic power and generic item sheets use the new parchment design (dark red header, emblem, tier/level plaque, gold divider). All fields and data paths are unchanged. See `docs/codex-sheets.md`.

### Psychic powers: readable formulas

- Psy rating ÷ 2 is rounded up (general DH2 rule; PR 1-5 give 1, 1, 2, 2, 3); an explicit rounding of a power would take precedence. See `docs/psy-rounding.md`.

- Formulas like `2*@pr` or `[[@pr/2]]` are shown as "2 × PR" / the calculated value with the psy rating of the character (descriptions, range, chat). Dice formulas stay rollable; the compendium data is unchanged.

### Talents and Spend EP

- Two-Weapon Wielder is bought as Melee or Ranged (old general entries are left alone and need a GM decision); Enemy cannot be bought with XP (GM override). Comparison with a second extraction of the talent pages in `docs/talent-prerequisites.md`.

- The prerequisites of the core talents are in the compendium and are **checked when buying** (characteristics, skills and ranks, other talents with their choice, alternatives, Psy Rating, Lore): a requirement that is not met blocks the purchase (only the GM can override), one that cannot be read has to be confirmed. "Spend EP" is now a catalogue of characteristics, skills, talents and psychic powers with price, value, aptitudes and prerequisites; the advancement overview shows the value now → after the advance. See [docs/talent-prerequisites.md](docs/talent-prerequisites.md).

### Gear

- Item rows in the Gear tab fold their description open (click on the free area of the row or the arrow); name and image open the item window. See [docs/gear-descriptions.md](docs/gear-descriptions.md).

### Actors directory

- "Create Acolyte" is now **Create Character** in its own full-width row. "Create Actor" / "Create Folder" are hidden for players. Patrons, Factions and 24 h rest moved from the directory to the scene controls (GM only).

### Patrons and relationships

- One faction list for the world (standard factions + custom ones added by the GM); characters and patrons choose their relations from it. The patron sheet follows the dossier design, boons/liabilities have a title and a description, relations a note, and every change is saved automatically.

- Patrons are actors of their own type (drag one onto the patron field of a character: the stats come from the patron, nothing is copied); existing journal patrons are converted automatically.
- Patron dossiers (GM-managed, one patron for several characters, secret liabilities and relation values kept in a GM-only store), Patron & Relationships panel in the Biography (factions with contacts, calculation and modifier), contact "Test" button and a relationship section in social roll dialogs (house rule: 1 level = ±10 on the target), GM-resolved rolls for secret values. New settings for an optional limit and GM confirmation. See [docs/patrons.md](docs/patrons.md).

### Running clock and rest

- Automatic game clock (Pause, 1:1, 1:3) that stops while the game is paused, in combat and during a rest, and a rest planner ("Rest …") with a visible time lapse, watches, optional random encounters and sleep checks (all configurable GM rules), skip/pause/cancel, GM-only encounter decisions and a summary that heals nothing by itself. See [docs/rest-and-clock.md](docs/rest-and-clock.md).

### Psychic

- The power dialog warns when the chosen Psy Rating is above the current rating (pushing) and enforces the maximum of the kind of psyker (Bound +2, Unbound +4, Daemonic +3). See [docs/psychic-push.md](docs/psychic-push.md).

### Imperial clock

- Slim date/time bar on the Foundry world time (GM time jumps +10 min / +1 h / +8 h / +24 h, GM-configured date and optional mission day), timers of First Aid and the Psychic recovery on the combat tab, a warning when the world time is set back. Nothing heals by time alone. See [docs/world-clock.md](docs/world-clock.md).

### Visual effects

- Optional Sequencer + JB2A Free animations for Las weapons (red beam), Psychic Bolt and Psychic Blast (area sized to the blast radius), impact only after a real hit. New setting *Visual Effects*. See [docs/visual-effects.md](docs/visual-effects.md).

### Healing

- First Aid, Fate: Heal 1d5, Biomancy Endurance / Invigourate and a GM dialog for 24 hours of rest, all through one healing card that the GM client applies exactly once. Critical damage first, never above the maximum, injury states Lightly/Heavily/Critically Damaged. New setting *First Aid: what starts the 24 hour limit*. See [docs/healing.md](docs/healing.md).

### Imported from Imperium Maledictum

- **[IM-001] Maximum wounds (switched off by default; enable with the world setting *Maximum Wounds Rule*).** `Max Wounds = Strength Bonus + (2 × Toughness Bonus) + Willpower Bonus`, calculated
  automatically for player characters. The maximum updates when a trait, talent, item, Active Effect or an active
  psychic power changes a characteristic; the damage a character has taken stays the same. New field
  *Wounds modifier*; world setting *Maximum Wounds Rule* (*Imperium Maledictum* / *Manual*) switches back to the
  entered maximum. NPCs and vehicles are unchanged. The bonuses are the tens digits only: **Unnatural bonus and the
  fatigue penalty do not count** towards wounds (e.g. Iron Arm's Unnatural Toughness does not raise the maximum).
  Details and decisions:
  [docs/imperium-maledictum-imports.md](docs/imperium-maledictum-imports.md#im-001--maximum-wounds).
  Files: `src/module/rules/imperium-maledictum.mjs`, `src/module/documents/acolyte.mjs`,
  `src/module/actions/wounds-sync.mjs`.

### Changed rules
- Psychic power roll: the psy rating in the prompt starts at the **free** rating (rating minus sustained powers) instead of
  the maximum. The +10 per level below it and the Psychic Phenomena check (pushing above it) use that free rating.

- **Degrees of success and failure** are shown as the difference of the tens digits of target and roll: roll 69 against
  70 is **+1** (before: +2, one degree was added for the success itself); equal tens digits are **+0**; failures the same
  way round. Files: `src/module/rules/degrees.mjs`, `src/module/rolls/action-data.mjs`, `src/module/documents/acolyte.mjs`.
  The rules that count degrees (semi-/full-auto bursts, Twin-Linked, Accurate, Razor Sharp, Lance, Eye of Vengeance and the
  opposed knock-down thresholds) keep working with the Dark Heresy 2E count (`ruleDos` = shown degrees + 1), so their
  behaviour is unchanged. If those rules should use the shown degrees as well, `ruleDos` has to be replaced there.

### Foundry VTT 13 / 14

- System ported to Foundry VTT 13 and 14 (compatibility 13–14, verified 14.369): namespaced APIs, scene controls,
  `renderChatMessageHTML`, Active Effect `name`/`img`, `prototypeToken`, string-only dice formulas.
- Compendium packs are built as LevelDB (`@foundryvtt/foundryvtt-cli`); sources converted to the `system` data schema.
- Sheets, roll prompts and dialogs migrated to ApplicationV2 / DialogV2. Fixed: roll prompts did not open
  (one root element per window part), dice formulas given as numbers.

### Character sheet
- The images of the dossier sheet are loaded and decoded once when the world starts, so switching tabs no longer waits
  for them (flicker).
- Overview: the ten characteristics and the four status tiles (Fatigue, Fate, Corruption, Insanity) form one horizontal row (two rows of seven on
  narrow windows); the detail pop-up opens towards the inside of the sheet.

- New **dossier character sheet** for player characters (default; the classic sheet stays selectable):
  slim document header with wounds track, characteristics as brass cards with detail pop-up, status emblems
  (Fatigue, Fate, Corruption, Insanity), key skills, personal file, tabs for Skills, Combat, Gear, Talents,
  Psychic, Advancement and Biography.
- Wounds track: the bar shows wounds taken, minor / serious zone (first 2 × Toughness Bonus), critical damage with
  ten pips (dead at 10). Damage beyond the maximum becomes critical damage, healing reverses it.
- Experience spending with log (costs are entered by hand, limits and available XP are validated).
- Characteristic fields (dossier pop-up and classic sheet) show the **stored** values (Initial, Modifier, Unnatural). Before, it showed values that already
  contained Active Effects (e.g. Unnatural from a sustained power), and saving the sheet made them permanent. The
  bonus tooltip shows how it is made up (tens digit + unnatural).

### Character creation wizard

- New **Create Acolyte** wizard (Actors directory): 13 steps (home world, characteristics by dice or point buy, background, role, aptitudes,
  starting skills/talents, wounds/fate/divination, elite advance (Mystic = Psyker), starting XP, equipment, biography, review). Drafts are
  saved and can be continued; GM / expert mode records overrides. Finalizing creates the actor and all items in one step (rollback on error).
- Uses the same cost function as the Advancement tab for the 1000 starting XP (settings: starting XP, veteran variant, random choices).
- Home world wounds corrected: Hive World 8+1d5, Shrine World 7+1d5.
- Documentation, known limits and open rule data: [docs/character-creator.md](docs/character-creator.md).

### Advancement (automatic XP prices)

- **Characteristic, skill and talent advances are priced automatically** from the aptitudes of the character
  (aptitude items on the actor, duplicates count once, *General* is implicit) with the rulebook tables:
  characteristics (Simple … Expert, +5 each), skills (Known … Veteran, specialities advance on their own), talents
  (tier 1-3). The rules are structured data in `src/module/rules/advancement-data.mjs`, the calculation is central in
  `src/module/rules/advancement.mjs` and recalculated from the actor every time (aptitude changes apply at once).
- **Advancement Overview** shows for every characteristic and skill: current → next level, required aptitudes (hover),
  matching aptitudes (n/2) and the price in EP; maxed entries say "Maximum" and cannot be bought. New *Aptitudes*
  panel on the Advancement tab.
- **Spend EP dialog** shows the advance, level change, required and owned aptitudes, matches, price, available and
  remaining EP. Talents are chosen from the talent compendium (tier and aptitudes from the talent); talents that can
  be learned more than once (Weapon Training, Peer, …) ask for a choice; prerequisites are displayed and must be
  confirmed. *Manual entry* stays for psychic powers and other entries (no automatic price yet).
- A purchase validates against fresh data and applies advance, spent XP and log entry in **one** update; a talent
  is created first and removed again if the update fails. A second purchase at the same moment is refused.
- **NaN fixed**: the "Psychic" and "Sum of entries" values were NaN because talent and psychic power costs were read
  from `item.cost` (does not exist) instead of `item.system.cost`; all sums now ignore missing/text values.
- Not included yet: automatic prices for psychic powers; machine-checking of talent prerequisites (they are free
  text in the data and are shown for confirmation).

- **Aptitudes are fixed after character creation**: no add / remove buttons on the sheets, and a hook refuses to add or delete aptitude items by hand
  (only items from the wizard pass). A GM may still edit the aptitudes of an old character that was not made with the wizard.
- Origin Bonuses unfold on click like talents; the skills of the Skills tab unfold on click (characteristic, aptitudes, next advance with price, and the
  rulebook description once it is entered in `src/module/rules/skill-descriptions.mjs` - the system data has none yet).
- Combat tab: one slim line (28 px) per equipped weapon with icon buttons (details in the tooltip), armour as six small tiles plus the worn armour as list entries.
- Overview rebuilt after the supplied layout: characteristics row, Status (wounds, fatigue, fate, corruption, insanity with −/+) next to Combat Reference, Key Skills next to Equipped Weapons (table), Active Effects & Conditions (including sustained powers), and a Quick Info column (influence, aptitudes, key talents, traits, bonuses; pencil buttons open the matching tab).
- Portrait in the sheet header: plain square picture without the ornamental shield, larger.
- Design language: lists, tables and buttons of the sheet use less height per line (rows 26 px, smaller pills and icon buttons, tighter panel titles) - one block at the end of `dossier.scss`. Fold-outs (talents, traits, bonuses, skills, psychic powers) now fade and slide smoothly (respects reduced motion).
- *Personal File* moved from the Overview to the Biography tab.

- Fixed the window header buttons (configure, controls, close) of the character sheet that showed empty boxes: a font rule for all buttons also hit them and replaced the Font Awesome icon font.

- **Private rulebook page import**: macro *Import Rulebook Pages* (`game.dh.importRulebookPages()`) reads a page package from your own Foundry data folder (default `dh2-rulebook`) into the journal *Rulebook (private import)*. The packages themselves are not in the repository. See [docs/rulebook-import.md](docs/rulebook-import.md).

- Rulebook import: finds packages up to five folders deep, accepts a pasted full server path, handles encoded paths from the file browser and says where it looked when nothing was found.

- Rulebook import: Foundry strips <style> from journal pages, so the scoped css is kept in a page flag and injected into the document instead (the imported page now keeps the look of the original).

- Rulebook import standardised: **package format 1.0** (one chapter per package, one `<section class="page">` per printed page), documented in [docs/rulebook-package-format.md](docs/rulebook-package-format.md) with a GPT prompt and a check script (`node scripts/validate-rulebook-package.mjs <folder>`). The macro imports every package below the chosen folder, one journal per chapter with one page per printed page (searchable per page), an *Import notes* page for unverified drafts, readable error messages. Fixes the import error with chapter packages (`entry_points` in metadata.json were not read).

- All red panel headers of the sheet have the same slim height (28 px); weapons on the Combat tab are tables (weapon, damage, pen, range, RoF, clip, reload, special) for both equipped and other weapons.

- **Attack automation** (world setting *Automatic Attack Resolution*, on by default): a weapon or psychic attack needs a **targeted token** (no attack roll without one; switch the setting off to attack without a target). On a hit the chat asks the target (its owner or the GM) to **Dodge**, **Parry** (melee only) or **take the hit**; the evasion test is rolled, the remaining hits are reduced by armour (minus penetration) and toughness bonus and applied to the target (wounds first, the rest critical damage, fatigue) and **one result card** shows the damage. Dodging follows rulebook page 220:
  - single hit: a successful test prevents it;
  - several hits (Semi/Full Auto, Swift / Lightning Attack, Barrage, ...): each degree of success prevents one hit, **Psychic Storm two**; the degrees are the *rule* degrees (a plain success is one degree and prevents one hit, see `ruleDos` in `rules/degrees.mjs`), the last hits are removed first, all hits prevented = the attack missed;
  - **Blast** (weapon quality or Psychic Blast): button *Check area* lists every token inside the radius (blast quality level / the power's `special.blast`, else asked), draws the area, targets the tokens and lets you uncheck anyone or mark a way out as blocked; each target answers on its own card, dodging only works if the way to the edge of the area is not longer than the Agility Bonus in metres and not blocked;
  - **Psychic Barrage / Storm**: the first hit strikes the chosen target, further hits the same target or others within 2 m (button *Choose x targets*: click the targets on the map with the left mouse button, one click per hit, no pre-targeting needed; a bar shows the picks with Undo / Cancel, tokens further than 2 m are refused), every target answers for its own hits.
  - **Distances are checked** with a clear message, e.g. "Cultist is 3.5 m away from Brute, but only 2 m are allowed.": the targets of a Barrage / Storm (within 2 m of the first target and within the range of the power) and the range of a psychic attack (no roll beyond the range of the power). A blast draws its impact area as a circle around the first target as soon as it hits; the circle stays until every target has answered.
  - The result card shows the **damage calculation** of every hit: damage roll with its modifiers, armour minus penetration (not below 0), toughness bonus, what is absorbed, damage taken, the split into wounds and critical damage (with True Grit) and the wounds before and after.
  - **One chat card per attack** (also for area attacks): a row per target with its buttons (Dodge / Parry / Take the hit) and, once answered, the result with a fold-out damage calculation; the header counts the answered targets and sums the wounds. Answers are sent to the active GM client (socket, `socket: true` in system.json), which rolls the test, applies the damage (also to NPCs) and updates the card, so players need no permissions on the NPCs; a GM has to be online. The evasion roll is shown in the row (no separate dice message).
  - Not automated yet: **Spray** (cone), force fields, parry limits per round.

### Psychic powers
- Power list: the hourglass is only an indicator for a running power (not clickable). A running power cannot be
  manifested again (Manifest greyed out); ending it is done under Sustained Powers.
- Deleting a power that is in effect ends it: its Active Effect (and so its bonus) is removed and it stops counting as
  sustained.
- Psychic tab redesigned (single column): header strip, compact profile card (ring, key figures, discipline chips,
  values in a fold-out), slim Sustained Powers line, flat power list with icon tiles that unfold on click, Manifest
  button inside the unfolded power, slim Psychic Phenomena / Perils of the Warp buttons; violet only as accent.

- A successful manifestation switches a power on if it can be sustained (*Sustained* not *No*): it counts as sustained
  (psy rating reduced) and is listed as active until it is ended by hand.
- Effects of powers (Active Effects on characteristics) are defined in `src/data/psychic-effects.yml`, written into the
  compendium at build time and editable on the power sheet (tab *effects*, read-only in locked compendiums).
  Iron Arm is defined; the other sustainable powers are prepared.
- Psychic tab: *Active Powers* are listed above the power list; the list shows one line per power, details
  (values, prerequisite, effect, description, actions) open on click.
- Derived values (armour, skills, encumbrance) are calculated after Active Effects.

### Chat and dialogs

- All system chat messages use one dark card design (new design system `src/scss/ui/`); roll dialogs and prompts
  share it. Client setting *Dark Chat* darkens the whole chat.
- Client-side tests: `npm test`.
