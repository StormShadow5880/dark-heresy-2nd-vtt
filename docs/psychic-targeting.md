# Targets of psychic powers

The starting target (or the centre of an area) is fixed and checked **before** the Focus Power Test; the test is rolled once, then the defences and effects follow on the cards that already exist.

| Kind | Before the roll | After a successful roll |
| --- | --- | --- |
| Self | the psyker is the target | effect |
| Single target / Psychic Bolt | targeted token, range (hard limit), line of sight when the canvas can tell | the attack card with the defences allowed for the power (Dodge) |
| Psychic Barrage / Storm | starting target as above | hits from the power and the degrees; request card to distribute further hits (range and 2 m around the first target are checked) |
| Psychic Blast | targeted token **or a point on the map** (click, preview circle when the radius is a fixed number); range and line of sight to it | template at the centre, list of the tokens inside, attack card with every target |
| Opposed power (e.g. Dominate) | exactly one targeted token | the exchange card (`docs/opposed-exchange.md`) |
| Not defined | nothing is blocked | the card says "Manual rules check": the GM checks targets, range, line of sight |

**Data (`system.targeting`, optional):** `kind`, `count`, `range`, `shape`, `radius`, `radiusMax`, `exit`, `entryRange` (the item sheet has `kind`, `radius`, `radiusMax`, `exit`, `entryRange`). Nothing is invented: without `kind` the kind is derived only where the project has evidence (the attack type of attack powers, "opposed" = one opponent). A blast without a radius in the data is marked as missing and the radius is entered by hand when the area is checked. The compendium now carries `system.targeting` (kind `blast`, radius formula) for the powers whose text gives a fixed radius: Inferno, Shockwave, Holocaust, Chronosphere (PR m), Freeze the Soul (2 x PR m), Vortex of Doom (2 m start radius), Chrono Shield (PR/2 m, rounded up by the general rule), Objuration Mechanicum, Cursed Earth, Black Sleep (PR m), Telekine Dome (half PR rounded up). Also entered: Manipulate Flame (`radiusMax: @pr`: the psyker chooses the radius, the prompt before the roll accepts at most PR m), Gate of Infinity (radius PR m, `exit: true` = a second point within the power's range is chosen and checked like the first, `entryRange: 5*@pr` = range of the first point) and Fiery Form (`kind: self`, range Self). Not automated for Fiery Form: the Psychic Blast it emits at the end of each of the psyker's turns (the power's own data has damage 0; the blast profile is only in the text) - the GM triggers it by hand. The gate itself (travel between the two points) is not simulated, only the two points are chosen, checked and stored on the card. Items already imported into a world keep their old data: re-import the power (or fill the radius on the item sheet) to get the value.

**Area drawing:** Foundry 14 merged the measured template into the Region document, so the circle is a Region there (a measured template on Foundry 13). The centre and the radius in pixels are stored with the card.

**Dodge:** a target that dodges a Blast successfully is moved to just outside the edge of the circle (any direction, away from the centre; world setting "Blast: A Successful Dodge Leaves The Area"). The GM client does it after the evasion test; walls, other tokens and hex grid snapping are not considered.

**Checks:** a failed range or line-of-sight check blocks the roll. A GM may resolve **manually** (confirmation dialog); the checks that were not made are then marked "GM override, not verified" on the card, never as passed. A player cannot skip a check. If the canvas cannot tell whether there is line of sight, the card says "Not checked".

**Psychic Phenomena** are checked independently of the success of the test (`phenomenaTriggered`).

**Stored:** every card carries `psychicOrigin` (kind, origin token or point, PR, roll, which checks were verified); the blast request card also stores the centre point and the template; the attack card stores the distribution of the hits per target. A reload continues from the cards; the answers of the targets are handled by the active GM client as before.

**Blast:** the psyker always picks the centre on the map (a targeted token is only the preset, Enter takes it) and confirms it in a dialog that shows the range and line-of-sight checks; the area has no target actor.

**Barrage / Storm:** hit 1 strikes the starting target (checked before the roll). Every further target is checked for the distance to the first target (2 m), the range of the power and the line of sight (as far as the canvas can tell). Distance and range are hard limits; a line of sight that is blocked or could not be checked needs an explicit decision of the GM (dialog), a player is told to ask the GM. The decision is stored on the card.

**Who creates the attack card:** the answer of the attacker (chosen targets / checked area) is sent to the active GM client, which checks the permission (owner of the attacker or GM), claims the request (`claimed` flag, before anything is created) and creates the attack card. Repeated clicks, repeated socket messages, a second GM client or a reload find the request taken. A wrong answer (e.g. the wrong number of targets) is refused and the request stays open.

**Tests:** `test/psychic-flow.test.mjs` runs the project's real `ActionData` / combat-resolution code (dice, canvas and the damage application are stubs; run by `npm test`, which needs `--experimental-test-module-mocks`): one Focus Power Test for the whole attack (manifestation, request, GM card, defences), hit distribution, a Blast without any target actor, repeated answers, other clients, wrong users, wrong answers, damage applied once per hit.

**Not done / limits:** the template circle is drawn by the attacker's client when the area is checked (the center token or point), not by a test. The line of sight depends on the canvas sight backend; where it is missing the result is "unknown" and the GM decides. Cones and other shapes are not in the project (marked open if set in the data). Not tested in Foundry.
