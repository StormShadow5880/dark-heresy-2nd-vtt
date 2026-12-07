# Manual test list: jams and overheating (Foundry)

Set up once: world with the action account ON (Combat Resolution module on), one combat with actors "Ana" (player, owner of her sheet, Ballistic Skill 40) and "Bor" (GM-controlled target). Give Ana a Lasgun (clip 40/40) and a Boltgun (clip 10/10, drawn). To force a roll, set `CONFIG.Dice.randomUniform = () => 0.95` in the console (a d100 then shows 96: result = floor(u * 100) + 1; every die uses it, so d10 shows 10) and remove it with `delete CONFIG.Dice.randomUniform`; or roll until the value comes up and note it.

| # | Starting point | Do | Expected |
|---|---|---|---|
| 1 | Lasgun (no Reliable), round 1, Ana's turn, standard attack | roll 96 | Card shows "Jam" with how to clear; the attack is a miss; weapon row shows "Jammed" and a wrench button; attack button on the sheet or the weapon dialog now warns "The weapon is jammed" |
| 1b | same, roll 95 | | no jam |
| 1c | Semi-auto burst, roll 94 / 93 | | jam / no jam |
| 1d | weapon with Reliable: roll 99 / 100 | | no jam / jam |
| 1e | weapon with Unreliable, full auto: roll 91 / 90 | | jam / no jam |
| 2 | Jammed Lasgun, Ana's turn, account shows 2 actions | click the wrench, cancel | nothing changes, account unchanged |
| 2b | same | click the wrench, confirm, roll success (<= 40) | one full action charged (account shows 0 left), card "jam cleared", row badge gone, clip 0/40, weapon must be reloaded; reload is a separate step |
| 2c | Jam again, new round | wrench, confirm, roll failure (> 40) | full action charged, card "still jammed", badge stays, clip unchanged |
| 2d | directly after 2c, same round | click the wrench again | warning "already tried this round", nothing charged. Next round: works again |
| 2e | wrench, double click fast | | one dialog, one roll, one charge |
| 2f | no combat running | wrench, confirm | works, no action charged |
| 3 | Boltgun with Overheats, round 3, roll 91 | | Card "Overheats" with damage text (damage value of the weapon, Pen 0, arm: weapon arm; for a two-handed weapon a random arm); badge "Overheated" with a note; no jam badge at the same time; no ammo loss beyond the shot |
| 3b | same weapon, rounds 3, 4 | try to fire | warning each time ("fires again in round 5") |
| 3c | round 5 | fire | allowed, badge gone |
| 3d | overheat, then end the combat | | badge stays; "Cooled" button on the row removes it after the question |
| 3e | overheated weapon | wrench is not shown, the jam clear does not apply | only "Cooled" |
| 4 | Weapon with Spray (+Reliable on a second copy) | attack, damage dice show a natural 9 on any hit | Spray: jam card after the damage roll; with Reliable: no jam. Check also: Tearing + discarded 9 gives a jam (interpretation, see docs) |
| 5 | Jam from an attack | click "Refund" on that card, confirm | jam gone, ammo and Fate back |
| 5b | Jam from attack A, then wrench failure, then Refund on card A | | jam stays |
| 5c | Jam from A, cleared, later jam from attack B, then Refund on card A | | jam of B stays |
| 5d | Attack with a jam, "Re-roll" with a Fate Point, new result 20 | | no jam after the re-roll; with a new 97 a new jam |
| 5e | Jam from A, use "Refund action" in the dossier action account | | the jam stays (only the action comes back) |
| 6 | Same flows as player Ana (owner) and as GM on Ana's sheet | | identical results; the Chat card appears once; check that a player without owner rights does not see the wrench actions on someone else's sheet |
| 7 | Stun Attack against Bor (Toughness Bonus 3, head armour 2, Natural Armor 2): stun roll 7 / 8 / 9 | | tie (7): "Tie: 1 Fatigue; calculated stun duration 0 rounds", card shows "(Toughness Bonus 3 + head armour 2 + Machine / Natural Armour 2)"; 8: stunned 1 round; 9: 2 rounds. Switch the Foundry language to Deutsch: texts appear in German |

Report what differs, with the card text.
