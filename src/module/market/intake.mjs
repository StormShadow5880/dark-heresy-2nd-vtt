/**
 * Manufactorum: the one entrance of every request that reaches the executor (check, order, sale, undo).
 * 1. the form is checked and cleaned (rules/market/guard.mjs), 2. the module must be on, 3. a user is limited in how often they may ask,
 * 4. the market the client saw must still be the active one, 5. ONE queue for all services (two services must not read and write the
 * Solar of the same character at the same time), 6. an operation id runs once (actions/gm-executor.mjs).
 */
import { tr } from '../i18n.mjs';
import { runOnce } from '../actions/gm-executor.mjs';
import { cleanRequest, sameMarket, stampOf, throttle } from '../rules/market/guard.mjs';
import { marketOn, marketState } from './location-store.mjs';

const T = (k) => tr(`DH2.Market.${k}`);
const log = new Map();
let queue = Promise.resolve();

export const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | market', e)));
export const marketStamp = () => stampOf(marketState());

const tell = (userId, text) => ChatMessage.create({ content: `<div class="dh-ui dh-card"><p class="dh-note">${foundry.utils.escapeHTML(text)}</p></div>`, whisper: [userId] });

/** `needsStamp`: the request is about the market that was shown (not for an undo, which is about a past trade) */
export function intake(raw, run, { needsStamp = true } = {}) {
    const data = cleanRequest(raw);
    if (!data || !marketOn()) return;
    if (!throttle(log, data.userId, Date.now())) return tell(data.userId, T('TooManyRequests'));
    return enqueue(() =>
        runOnce({ id: data.opId, kind: data.type, label: data.type }, async () => {
            if (needsStamp && !sameMarket(data.stamp, marketStamp())) return tell(data.userId, T('MarketChanged'));
            return run(data);
        }),
    );
}
