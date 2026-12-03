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

**Data (`system.targeting`, optional):** `kind`, `count`, `range`, `shape`, `radius` (the item sheet has `kind` and `radius`). Nothing is invented: without `kind` the kind is derived only where the project has evidence (the attack type of attack powers, "opposed" = one opponent). A blast without a radius in the data is marked as missing and the radius is entered by hand when the area is checked. No power data was changed.

**Checks:** a failed range or line-of-sight check blocks the roll. A GM may resolve **manually** (confirmation dialog); the checks that were not made are then marked "GM override, not verified" on the card, never as passed. A player cannot skip a check. If the canvas cannot tell whether there is line of sight, the card says "Not checked".

**Psychic Phenomena** are checked independently of the success of the test (`phenomenaTriggered`).

**Stored:** every card carries `psychicOrigin` (kind, origin token or point, PR, roll, which checks were verified); the blast request card also stores the centre point and the template; the attack card stores the distribution of the hits per target. A reload continues from the cards; the answers of the targets are handled by the active GM client as before.

**Not done / limits:** the further targets of a Barrage / Storm get no line-of-sight check (distance only). A Blast is centred on a point or on a targeted token; if you want to always pick a point, tell me. Cones and other shapes are not in the project (marked open if set in the data). Not tested in Foundry; the one-roll rule is guaranteed by the structure (the roll happens only in `performActionAndSendToChat`, called once from the dialog) and not by an automated test.
