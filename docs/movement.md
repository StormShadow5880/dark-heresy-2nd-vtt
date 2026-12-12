# Movement in combat

Setting *Movement takes actions* (world, off by default; needs the action account). Code: `src/module/combat/movement.mjs`, rules: `src/module/rules/movement-track.mjs`.

- A character can only be moved on its own turn in a running combat (the GM may always move any token). Moves of the system itself (dodging a blast) and undo are not counted.
- The ruler is coloured by the way travelled in this movement:
  - **blue**: up to the half distance (one Half Action). When a first piece was already moved, its rest stays blue: the pieces are added up as long as no other action was taken in between.
  - **yellow**: up to the full distance (the second Half Action).
  - **red**: further than the actions allow. A zone the remaining actions cannot pay for is red too (e.g. yellow when only one Half Action is left).
- Taking back a Half Action that a movement paid (refund button of the account) also cuts the stored way of the open movement, so a new move does not count the way that was given back.
- A movement that ends in red is refused and the token stays where it was. Otherwise the missing Half Actions are taken from the action account.
- Distances: Half = Agility Bonus + size − 4, Full = twice that (`base-actor.mjs`).

Not tested in Foundry yet: only the rules are covered by tests (`test/movement-track.test.mjs`).
