/**
 * The Subtlety of the warband (rules/subtlety.mjs): ONE global value, kept in a Journal Entry that nobody but the GM owns (a player client never
 * receives the document: the value, the dice and the log are not hidden by the interface, they are not there). Only the GM client reads or writes it.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { change, emptyState, undo } from '../rules/subtlety.mjs';

const FLAG = 'subtlety';
const NAME = 'Warband Subtlety (GM only)';
let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn));

const docOf = () => game.journal?.find((j) => j.getFlag(SYSTEM_ID, FLAG));

/** The state as it is now (GM client only; a player gets null) */
export const subtletyState = () => (game.user.isGM ? (docOf()?.getFlag(SYSTEM_ID, FLAG) ?? emptyState()) : null);

async function ensureDoc() {
    return docOf() ?? JournalEntry.create({ name: NAME, ownership: { default: CONST.DOCUMENT_OWNERSHIP_NONE }, flags: { [SYSTEM_ID]: { [FLAG]: emptyState() } } });
}

const save = async (state) => (await ensureDoc()).setFlag(SYSTEM_ID, FLAG, state);

/** Sets the value as a log entry; `opId` makes it safe against a repeat. Returns { state, entry, duplicate } or null for a player. */
export const changeSubtlety = (opts) => game.user.isGM && enqueue(async () => {
    const result = change(subtletyState(), { ...opts, now: Date.now(), id: foundry.utils.randomID(8) });
    if (!result.duplicate) await save(result.state);
    return result;
});

/** Takes a log entry back; the Influence of a Cover-Up goes back to the character */
export const undoSubtlety = (entryId) => game.user.isGM && enqueue(async () => {
    const result = undo(subtletyState(), entryId, { now: Date.now(), id: foundry.utils.randomID(8) });
    if (!result.entry) return result;
    await save(result.state);
    const inf = result.original?.influence;
    if (inf?.actorUuid && inf.points > 0) {
        const actor = await fromUuid(inf.actorUuid);
        if (actor) await actor.update({ 'system.characteristics.influence.modifier': Number(actor.system.characteristics.influence.modifier || 0) + inf.points });
    }
    return result;
});
