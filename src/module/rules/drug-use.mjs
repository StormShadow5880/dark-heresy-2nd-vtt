/**
 * Using drugs (pure). A drug is administered with an Inhaler/Injector (a tool that "holds drugs that can be administered as a Half Action"):
 *  - a drug that is loaded in an inhaler/injector: Half Action
 *  - a drug that is not: Full Action (the drug has to be prepared and taken by hand; the table rules the compendium holds say nothing else)
 * The effects are the text of the drug. Only what the text says without a doubt is applied by the system (`IMMEDIATE`); the duration is read from the text
 * and shown as an effect on the character, the rest is for the players to apply by hand (the chat card repeats the text).
 */
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const isInhaler = (item) => item?.type === 'tool' && /inhaler|injector/i.test(String(item.name ?? ''));

/** The first duration in the text: "1d10 rounds", "2d10 minutes", "1 hour", "3d10 rounds" */
export function parseDuration(text) {
    const s = String(text ?? '');
    const m = /(\d+)\s*d\s*(\d+)\s*(round|minute|hour)s?/i.exec(s) ?? /(\d+)\s*(round|minute|hour)s?/i.exec(s);
    if (!m) return null;
    const dice = m.length === 4;
    const unit = `${(dice ? m[3] : m[2]).toLowerCase()}s`;
    return { formula: dice ? `${m[1]}d${m[2]}` : m[1], unit };
}

/** The duration in the units of a Foundry effect: rounds, or seconds for minutes and hours */
export function effectDuration(amount, unit) {
    const n = Math.max(0, Math.round(Number(amount) || 0));
    if (unit === 'rounds') return { rounds: n };
    return { seconds: n * (unit === 'hours' ? 3600 : 60) };
}

/** What the system does at once, by the name of the drug (the compendium text says exactly this) */
export const IMMEDIATE = Object.freeze({
    recaf: [{ type: 'fatigue', value: -1, text: 'removes one level of Fatigue' }],
    desoleumfungus: [{ type: 'fatigue', value: 1, text: 'the user suffers 1 Fatigue' }],
    adrenalineshot: [{ type: 'remove', condition: 'stunned', text: 'the recipient recovers from the Stunned Condition' }],
    hypercoagulant: [{ type: 'remove', condition: 'bleeding', text: 'the recipient recovers from the Bleeding Condition' }],
});
export const immediateEffects = (name) => IMMEDIATE[norm(name)] ?? [];

/** The action a use costs: Half Action when the drug sits in an inhaler/injector, else a Full Action. Not a drug (food ...): no action booked. */
export function administration({ type = 'drug', loadedIn = '' } = {}) {
    if (type !== 'drug') return { cost: null, label: 'No action is booked' };
    return loadedIn ? { cost: 1, label: `Half Action (from ${loadedIn})` } : { cost: 2, label: 'Full Action (not loaded in an Inhaler/Injector)' };
}

/** What is left after one use: the count, and whether the item is used up */
export const afterUse = (quantity) => { const left = Math.max(0, (Number(quantity) || 0) - 1); return { left, gone: left === 0 }; };
