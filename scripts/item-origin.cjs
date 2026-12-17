/**
 * Where an item comes from (`system.origin`), derived at pack build time from evidence in the item itself; never guessed.
 *   dh2     the Dark Heresy 2nd edition books (source "DH2 - 151", "PG 42 EI", "Core Rulebook p. 170"; the psychic power sources "EWI n" / "EBY n" are read
 *           as Enemies Within / Enemies Beyond - inferred from the abbreviation, see docs). A bare "DH n" is NOT taken (it could be the first edition).
 *   mrg     the Macharian Requisition Guide (flag dark-heresy-2nd.mrg)
 *   house   a house rule of the table
 *   im      Imperium Maledictum (reserved: set `system.origin: im` in the pack source of an item that is taken from it)
 *   unknown no printed source in the data (or a source this list does not know)
 * A value that stands in the pack source itself always wins.
 */
const ORIGINS = ['dh2', 'im', 'mrg', 'house', 'unknown'];

function deriveOrigin(doc) {
  const own = doc?.system?.origin ?? doc?.data?.origin;
  if (typeof own === 'string' && ORIGINS.includes(own)) return own;
  if (doc?.flags?.['dark-heresy-2nd']?.mrg) return 'mrg';
  const source = String((doc?.system ?? doc?.data ?? {}).source ?? '').trim();
  if (/^DH2(?![A-Za-z0-9])/.test(source) || /^(EWI|EBY)\s+\d+/.test(source) || /^PG\s+\d+\s+(CB|EI|EO|EB|FG)$/i.test(source) || /^Core Rulebook\b/.test(source)) return 'dh2';
  if (/^House rule\b/i.test(source)) return 'house';
  return 'unknown';
}

module.exports = { ORIGINS, deriveOrigin };
