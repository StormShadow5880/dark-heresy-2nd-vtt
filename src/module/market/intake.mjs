/**
 * Manufactorum: the one entrance of every request that reaches the executor (check, order, sale, undo).
 * 1. the form is checked and cleaned (rules/market/guard.mjs), 2. the module must be on, 3. the market the client saw must still be the
 * active one, 4. ONE queue for all services (two services must not read and write the Solar of the same character at the same time),
 * 5. an operation id runs once (actions/gm-executor.mjs).
 */
import { tr } from '../i18n.mjs';
import { runOnce } from '../actions/gm-executor.mjs';
import { cleanRequest, sameMarket, stampOf } from '../rules/market/guard.mjs';
import { currentLocation, marketOn, marketState } from './location-store.mjs';
import { byIdOf } from '../rules/market/location-model.mjs';
import { tradeStatus } from '../rules/market/location.mjs';
import { ACTION_OF_REQUEST, effectiveMode, mayDo, refusedKey } from '../rules/market/trade-mode.mjs';

const actionOfRequest = (data) => ACTION_OF_REQUEST[data?.type] ?? null;

const T = (k) => tr(`DH2.Market.${k}`);
/** On the executor a GM window is there by definition: the mode is the stored one (an `open` market is not lowered to `orders`) */
const modeForExecutor = (actorId) => {
    const state = marketState();
    const loc = currentLocation();
    return effectiveMode({ trade: state.trade, hasLocation: !!loc && tradeStatus(loc, byIdOf(state)).ok, gmPresent: true, actorId, market: { locationId: state.activeId, visitId: state.visit?.visitId ?? null } });
};
let queue = Promise.resolve();

export const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | market', e)));
export const marketStamp = () => stampOf(marketState());

const tell = (userId, text) => ChatMessage.create({ content: `<div class="dh-ui dh-card"><p class="dh-note">${foundry.utils.escapeHTML(text)}</p></div>`, whisper: [userId] });

/** `needsStamp`: the request is about the market that was shown (not for an undo, which is about a past trade) */
export function intake(raw, run, { needsStamp = true, bypassMode = false } = {}) {
    const data = cleanRequest(raw);
    if (!data || !marketOn()) return;
    // the trade mode is checked AGAIN here for every request (the window of a player only hides buttons): what the mode does not allow is refused.
    // `bypassMode`: only the GM's own processing of a waiting order, which has its own explicit confirmation (market/order-board.mjs)
    const action = actionOfRequest(data);
    if (!bypassMode && action && !mayDo(modeForExecutor(data.actorId ?? null), action)) return tell(data.userId, T(`TradeRefused.${refusedKey(action)}`));
    return enqueue(() =>
        runOnce({ id: data.opId, kind: data.type, label: data.type }, async () => {
            if (needsStamp && !sameMarket(data.stamp, marketStamp())) return tell(data.userId, T('MarketChanged'));
            return run(data);
        }),
    );
}
