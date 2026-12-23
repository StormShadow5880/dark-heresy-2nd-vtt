/** Books a spending of Solar on the character (once, logged). Returns true when it was booked. */
import { SYSTEM_ID } from '../system-id.mjs';
import { book } from '../rules/solar.mjs';
import { accountOf } from './transfers-view.mjs';

export async function pay(actor, amount, note) {
    const booked = book(accountOf(actor), { id: foundry.utils.randomID(), kind: 'spend', amount, who: game.user.name, note, at: Number(game.time?.worldTime) || 0 });
    if (!booked.ok) { ui.notifications.warn(booked.reason === 'funds' ? 'Not enough Solar.' : 'The booking failed.'); return false; }
    await actor.update({ 'system.solar': booked.account.balance, [`flags.${SYSTEM_ID}.solarLog`]: booked.account.log });
    return true;
}
