# Guide: rating an enemy (Tactica Imperialis)

**House rule of Dark Maledictum.** The core rulebook gives Threat Values (TV) for its own creatures, but no formula for rating new ones. This guide is the fixed procedure of the table. The tool only estimates; **the GM decides and validates.**

## Terms

- **TV**: Threat Value of one enemy. **TT**: Threat Threshold of the group (see `tactica-imperialis.md`).
- **Role**: Troop, Elite or Master (as in the rulebook).
- **Validated**: the Tactica wrote the TV to the NPC (`system.threatLevel` plus stamp). Only validated values count without a warning. The sheet header shows the origin: *rulebook*, *estimate* or *by hand*.

## Procedure (always in this order)

1. **Is the enemy in the rulebook?** Then take its TV from the book (Threat analysis tab, reference list or import). Origin: *rulebook*. Done.
2. **Set the role** on the NPC sheet (Troop, Elite or Master). Without a role the estimate compares with all roles and is much less reliable. The role is a decision of the GM, not of the tool.
3. **Complete the profile**: the best weapon (damage, penetration, ranges), wounds, armour per zone, Toughness Bonus, evasion, traits and special rules must be entered on the NPC. Missing data is shown as *not covered*; do not fill gaps with guesses.
4. **Open the Tactica, tab Threat analysis, select the enemy.** Read:
   - the estimated TV and the **range** (low to high),
   - the **reference profiles** used (up to five) and the three biggest deviations,
   - the coverage (below 60 % no estimate is given).
5. **Judge the estimate** with the table below. Look at both values: the comparison estimate and the **points table** (base of the role plus points per criterion, shown with its breakdown). If they are close, the TV is solid; if they differ, check which criterion drives the points and decide.
6. **Decide and validate**:
   - estimate fits: **Validate on NPC** (origin *estimate*);
   - estimate is off for a stated reason: change the value by hand and confirm the dialog (origin *by hand*); write the reason in the GM note of the NPC;
   - no estimate available: rate by comparison with two or three reference profiles of the same role and validate by hand.
7. **Store in the enemy compendium** (button on the sheet) so the enemy is reusable and sorted by faction and role.

## What enters the estimate

| Area | Weight | Features |
|---|---|---|
| Offence | 30 % | expected damage of the best single weapon against a reference defender (armour 4, Toughness Bonus 3), hit chance, maximum damage, penetration |
| Defence | 30 % | wounds, armour (without Toughness Bonus), Toughness Bonus, evasion |
| Special abilities | 30 % | number of distinct traits, active effects, regeneration, fear, psy rating |
| Action economy | 15 % | attacks per round, reactions, extra actions |
| Mobility and control | 10 % | movement, control effects, flying |

(Weights are starting values; the percentages are normalised.) Alternative weapons are not added up; passive effects count once; equipment of a player character does not matter, only the enemy profile.

## How reliable is the estimate?

| Role | Reliability | What to do |
|---|---|---|
| Troop | good (on 20 reference profiles about 1 TV off on average) | accept; check unusual weapons or swarm behaviour |
| Elite | rulebook Elites are mostly TV 8, so the estimate carries little information | accept if the stats are in the usual Elite range, otherwise rate by hand |
| Master | uncertain (about 6 TV off on average, the book ranges from 17 to 50) | always look at the range and the reference profiles; psykers, daemons and creatures with Fear tend to be underrated; validate by hand when unsure |

## Reasons to deviate (write them in the GM note)

- a special rule the tool cannot see (area attacks, summoning, mind control, auras);
- a weapon the tool counted as a single attack but that is used with full auto or several times per round;
- a role that does not match the real use (an Elite used as a boss);
- the enemy is played in a tactically strong place (cover, numbers, minions).

Do not deviate to make a fight easier or harder; use the goal level of the encounter for that.

## Reference data

- Reference profiles come from the core rulebook (source and page are kept). Import via the Threat analysis tab (`tactica-reference`, version 1). Nothing is shipped invented.
- At least three comparable profiles of independent families are needed; five or more Masters switch the Master estimate to a trend over a power score.
- The calibration report in `tactica-imperialis.md` shows the accuracy per role; re-run it after every import.

## Short checklist

Role set - profile complete - estimate and range read - references plausible - deviation justified - **validated** - stored in the enemy compendium.
