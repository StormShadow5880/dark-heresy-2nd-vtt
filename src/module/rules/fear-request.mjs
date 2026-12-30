/**
 * The Fear request (pure): the GM names a creature as the source of Fear; a chat card lists the characters that rolled. Each row holds
 * the outcome of one character. Bulwark of Faith: a passed test against a Daemon lets the character do 1 Energy damage per degree of success
 * (ignoring armour and Toughness Bonus) to the source, applied only after a click.
 */
import { hasTalent } from './talent-query.mjs';
import { fearModifier, fearTableBonus } from './probe-offers.mjs';

export { fearModifier, fearTableBonus };

export const FEAR_TEXT = {
    immune: 'immune (From Beyond)',
    skipped: 'ordinary horror, no test (Jaded)',
    shielded: 'ignores the Fear of this creature (Terrify, until the end of the encounter)',
};

/** One row of the card from the result of the test */
export function fearRow({ name, status, roll = null, target = null, degrees = 0, failedBy = 0, table = null, bulwark = 0, pending = false } = {}) {
    return { name, status, roll, target, degrees: Number(degrees) || 0, failedBy: Number(failedBy) || 0, table, pending: !!pending, bulwark: bulwark > 0 ? { damage: bulwark, applied: false } : null };
}

/** The Bulwark of Faith damage (0 when it does not apply) */
export function bulwarkDamage({ talents = [], daemonic = false, passed = false, degrees = 0 } = {}) {
    if (!hasTalent(talents, 'Bulwark of Faith') || !daemonic || !passed) return 0;
    return Math.max(0, Math.trunc(Number(degrees)) || 0);
}

/** The text of a row */
export function rowText(row) {
    if (row.status === 'immune' || row.status === 'skipped' || row.status === 'shielded') return FEAR_TEXT[row.status];
    if (row.status === 'terrified') return `${row.note ?? 'Terrify'}: the effects of Fear are ignored`;
    const test = row.target ? `rolled ${row.roll} against ${row.target}` : `rolled ${row.roll}`;
    if (row.status === 'passed') return `${test}: passed${row.degrees > 1 ? ` (${row.degrees} degrees)` : ''}`;
    return `${test}: failed by ${row.failedBy} degree${row.failedBy === 1 ? '' : 's'}${row.table ? `. ${row.table}` : row.pending ? '. The Fear table waits (Terrify possible)' : ''}`;
}

/** Characters that still have to roll: tokens that are not the source and not yet on the card */
export const stillToRoll = (candidateUuids = [], rows = {}, sourceUuid = '') => candidateUuids.filter((u) => u !== sourceUuid && !rows[u]);
