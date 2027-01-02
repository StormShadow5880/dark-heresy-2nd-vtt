# Review template: Seal Wounds (new) and Shape Flesh (changed)

Status: **draft for review.** Wording follows the existing Biomancy entries (DH2 / Tome of Fate style). Items marked **[OPEN]** were not
specified and are proposals: please confirm or correct them.

---

## SEAL WOUNDS (new, Biomancy)

| Field | Value |
|---|---|
| Discipline | Biomancy |
| Tree position | child of **Shape Flesh** (Shape Flesh → Seal Wounds), no further children **[OPEN: placement]** |
| Cost | 400 xp (confirmed) |
| Prerequisite | Psy rating 2, Shape Flesh **[OPEN]** |
| Action | Full Action |
| Sub-type | Concentration |
| Sustained | No |
| Range | Touch (1 m) |
| Focus Power test | Willpower +0 |
| Source | House rule |

**Description**

The psyker touches himself or an organic target and knits its wounds together. The target is healed of wounds equal to the psyker's Psy
Rating (the effective Psy Rating of this manifestation, i.e. the rating put into the power) plus one for every degree of success on the Focus Power Test (confirmed). Critical damage is healed first, then normal
damage. Seal Wounds does not stop Blood Loss (that is the job of Cauterise).

Seal Wounds does not remove maiming injuries and does not restore lost body parts (see Shape Flesh).

**Limit:** each target can be treated by Seal Wounds only **once between two long rests** (a long rest is the GM's "24 h rest" dialog with full or bed rest), whether the attempt succeeds or not. The limit
is kept separately from First Aid (a patient can receive both). Seal Wounds causes no Fatigue.

### Changes in the First Aid rule that go with it

- Old: a patient can be treated once per 24 hours.
- New: **one attempt per patient until the next long rest** (same wording as Seal Wounds).

---

## SHAPE FLESH (changed)

Unchanged: cost, prerequisite (Per 35, T 30, Smite), range, Full Action, Concentration, Sustained (Free Action), the appearance rules
for PR 1-3 / 4-6 / 7-9 / 10+, and the identification penalty.

**Added paragraph**

*Restoring a lost body part:* the psyker may instead regrow a limb or other body part that the target has lost. The patient must pass a
Challenging (+0) Toughness Test (Fortitude). If he fails, the pain knocks him unconscious, but the body part is restored all the same.
He wakes up as described for Exhaustion; afterwards his Fatigue equals his Fatigue Threshold minus his Toughness Bonus.

---

## Where it is in the repository

- `src/packs/psychic-powers/psychic-powers.yml`: new entry *Seal Wounds*, extended description of *Shape Flesh*.
- `src/module/rules/psychic-tree.mjs`: `'Seal Wounds': { sure: ['Shape Flesh'] }` in the Biomancy tree (10 powers, 46 in total).
- Tests: `test/psychic-tree.test.mjs` (counts 45 → 46, Biomancy 9 → 10).

## Automation (implemented)

- **Attempts:** a world counter `rest-epoch` is raised by the GM's "24 h rest" dialog. Each patient keeps the epoch, result, amount and healer of the last First Aid and
  Seal Wounds attempt (flag `healingAttempts`); an attempt is free again when the counter has moved on. The 24 h world-time limit of First Aid and its world setting are removed.
- **Character sheet:** Combat tab, Healing panel: "First Aid / Seal Wounds: free" or "tended, N healed" with a line of flavour text, e.g. *"Flesh knit shut by Ines's will. The skin
  still tingles with the Warp, and no second touch will take until the next rest."* (Review the flavour texts: `attemptFlavour` in `rules/healing.mjs`.)
- **Seal Wounds:** after a successful manifestation a healing card (critical first; Blood Loss is NOT stopped). A failed cast on a target chosen before the roll
  still uses the attempt.
- **Shape Flesh:** dialog "Restore a body part / Appearance only"; Toughness test (+0); a failure starts the normal unconscious timer, fatigue just over the limit, and the
  waking value Fatigue Threshold − Toughness Bonus.

## Still manual

- Conditions are not set by powers: Seal Wounds only **removes** Bleeding. Maiming injuries and lost body parts are not tracked by the system (no data model), the GM notes them.
- The attempt is checked after the manifestation roll (the roll is spent if the target was already tended); there is no check before the roll.
- Not run in Foundry yet, only the pure rules are covered by tests.
