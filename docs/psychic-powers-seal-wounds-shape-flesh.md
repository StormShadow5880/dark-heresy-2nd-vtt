# Review template: Seal Wounds (new) and Shape Flesh (changed)

Status: **draft for review.** Wording follows the existing Biomancy entries (DH2 / Tome of Fate style). Items marked **[OPEN]** were not
specified and are proposals: please confirm or correct them.

---

## SEAL WOUNDS (new, Biomancy)

| Field | Value |
|---|---|
| Discipline | Biomancy |
| Tree position | child of **Shape Flesh** (Shape Flesh → Seal Wounds), no further children **[OPEN: placement]** |
| Cost | 400 xp **[OPEN]** |
| Prerequisite | Psy rating 2, Shape Flesh **[OPEN]** |
| Action | Full Action |
| Sub-type | Concentration |
| Sustained | No |
| Range | Touch (1 m) |
| Focus Power test | Willpower +0 |
| Source | House rule |

**Description**

The psyker touches himself or an organic target and knits its wounds together. The target is healed of wounds equal to the psyker's Psy
Rating plus one for every degree of success on the Focus Power Test **[OPEN: amount]**. Critical damage is healed first, then normal
damage, and Blood Loss stops.

Seal Wounds does not remove maiming injuries and does not restore lost body parts (see Shape Flesh).

**Limit:** each target can be treated by Seal Wounds only **once between two long rests**, whether the attempt succeeds or not. The limit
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

## Not done yet (rules automation)

- The First Aid limit still works with the 24 h timer in code (`healing-manager.mjs`, `healing.mjs`, world setting "First Aid: what
  starts the 24 hour limit"). "Until the next long rest" needs a rest event to reset it: not changed here.
- Seal Wounds is text only; there is no healing card for it yet (like Endurance / Invigourate). It would reuse the healing card: critical
  damage first, Blood Loss removed, one attempt per target flag, cleared by the long rest.
- Shape Flesh: the Toughness test, unconsciousness and the resulting Fatigue are text only.
