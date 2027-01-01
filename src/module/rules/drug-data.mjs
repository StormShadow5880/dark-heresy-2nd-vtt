/**
 * The drugs of the system, as data (pure). One stable drugId per drug: the Core and the MRG version of the same drug share it
 * (the DH2 rules have priority, the MRG conversions are house rules, see docs/drogen-mechanik.md). The compendium items stay as they are;
 * an item is matched to its drug by name (or by the flag `drugId`), so stacks of different quality or origin count as one drug.
 *
 * Fields: names, rp (flavour only: no test, no effect), route ('inject' needs a loaded Inhaler/Injector), addictive, recaf (excess step 20),
 * duration { dice, unit } of the main effect (dice: '1d10' or a plain number), instant [ops], mods (what the effect does while it runs),
 * after (what happens when it runs out by itself).
 */
export const DRUGS = Object.freeze({
    amasec: { names: ['Amasec'], rp: true },
    lhosticks: { names: ['Lho-Sticks', 'Lho Stick'], rp: true },
    tranq: { names: ['Tranq'], rp: true },
    desoleum: {
        names: ['Desoleum Fungus'],
        duration: { dice: '1d10', unit: 'rounds' },
        instant: [{ op: 'fatigue', value: 1 }],
        mods: { inversion: true },
    },
    recaf: { names: ['Recaf'], recaf: true, instant: [{ op: 'fatigue', value: -1 }] },
    detox: { names: ['De-Tox', 'De-tox (MRG)'], instant: [{ op: 'purge' }, { op: 'stunTb' }] },
    frenzon: { names: ['Frenzon'], addictive: true, duration: { dice: '1d10', unit: 'minutes' }, mods: { frenzy: true } },
    obscura: {
        names: ['Obscura'], addictive: true, duration: { dice: '1d5', unit: 'hours' }, mods: {},
        after: { effect: { label: 'depression', duration: { dice: '1d10', unit: 'hours' }, mods: {}, cancelledByDose: true } },
    },
    slaught: {
        names: ['Slaught'], addictive: true, duration: { dice: '2d10', unit: 'minutes' }, mods: { bonus: { agility: 3, perception: 3 } },
        after: { test: { characteristic: 'toughness', modifier: 0 }, failEffect: { label: 'slaughtCrash', duration: { dice: '1d5', unit: 'hours' }, mods: { testPenalty: { agility: 20, perception: 20 } } } },
    },
    spook: { names: ['Spook'], addictive: true, special: 'spook', mods: {} },
    stimm: {
        names: ['Stimm', 'Stimm (MRG)'], addictive: true, route: 'inject', duration: { dice: '3d10', unit: 'rounds' },
        mods: { ignoreFatigue: true, stunImmune: true, ignoreDamageEffects: true },
        after: { fatigue: 1, effect: { label: 'stimmCrash', duration: { dice: '1', unit: 'hours' }, mods: { testPenalty: { strength: 20, toughness: 20, agility: 20 } } } },
    },
    adrenaline: {
        names: ['Adrenaline Shot'], route: 'inject', instant: [{ op: 'remove', condition: 'stunned' }],
        duration: { dice: '1', unit: 'hours' }, mods: { ignoreFatigue: true },
    },
    hypercoagulant: {
        names: ['Hyper-coagulant'], route: 'inject', instant: [{ op: 'remove', condition: 'bleeding' }],
        duration: { dice: '3', unit: 'hours' }, mods: {}, after: { condition: 'bleeding' },
    },
    metaregulant: {
        names: ['Meta-regulant'], route: 'inject', duration: { dice: '1', unit: 'hours' },
        mods: { testPenalty: { toughness: 20 }, medicaeOnPatient: 20 },
    },
});

/** what an effect may change (whitelist: nothing else is read from the stored flag) */
export const MOD_KEYS = Object.freeze(['bonus', 'testPenalty', 'ignoreFatigue', 'stunImmune', 'ignoreDamageEffects', 'psyRating', 'frenzy', 'inversion', 'medicaeOnPatient', 'psychicPhenomena']);
