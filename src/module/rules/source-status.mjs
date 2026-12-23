/**
 * Content whose source could not be confirmed (pure). A power whose `system.source` starts with "UNCONFIRMED" is not known from an official rulebook:
 * it stays in the compendium (so nothing is lost and a GM may allow it as a house rule) but none of its rules is automated: no Active Effects, no sustained
 * accounting, no targeting plan, no damage roll. The roll itself (the test) and the text stay; the GM decides everything else.
 */
export const UNCONFIRMED = 'UNCONFIRMED';

export const isUnconfirmed = (item) => String(item?.system?.source ?? item?.source ?? '').trim().toUpperCase().startsWith(UNCONFIRMED);

export const UNCONFIRMED_NOTE = 'Unconfirmed source: this power is not known from an official rulebook. Nothing is automated (no effects, targeting or damage); the GM decides.';
