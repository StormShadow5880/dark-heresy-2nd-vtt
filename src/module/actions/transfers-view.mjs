/** The Solar account of a character (system.solar and the log flag) and its view for the sheet; no Foundry calls */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { balanceOf } from '../rules/solar.mjs';

export const accountOf = (actor) => ({ balance: balanceOf({ balance: actor?.system?.solar }), log: actor?.getFlag?.(SYSTEM_ID, 'solarLog') ?? [] });

export function solarView(actor) {
    const account = accountOf(actor);
    return {
        show: actor?.type === 'acolyte',
        balance: account.balance,
        canEdit: !!actor?.isOwner,
        log: [...account.log].reverse().slice(0, 8).map((e) => ({ kind: e.kind, kindText: tr(`DH2.Solar.Kind.${e.kind}`), amount: e.amount, who: e.who, note: e.note, balance: e.balance, sign: e.kind === 'earn' || e.kind === 'in' ? '+' : '-' })),
    };
}
