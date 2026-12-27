/**
 * Manufactorum 2.0: the trade mode as the clients and the executor see it. One function answers "what may this character do now":
 * the stored mode of the active market, the exceptions, a valid market profile, and whether a GM window is there to execute.
 */
import { moduleOn } from '../modules.mjs';
import { currentLocation, marketState } from './location-store.mjs';
import { byIdOf } from '../rules/market/location-model.mjs';
import { tradeStatus } from '../rules/market/location.mjs';
import { ACTION_OF_REQUEST, effectiveMode, mayDo } from '../rules/market/trade-mode.mjs';

const gmPresent = () => !!game.users?.activeGM;

/** The mode that counts for a character now: 'closed' | 'orders' | 'open' */
export function modeFor(actorId = null) {
    const state = marketState();
    const loc = currentLocation();
    const trade = loc ? tradeStatus(loc, byIdOf(state)) : { ok: false };
    return effectiveMode({
        trade: state.trade,
        hasLocation: !!loc && trade.ok,
        gmPresent: gmPresent(),
        actorId,
        market: { locationId: state.activeId, visitId: state.visit?.visitId ?? null },
    });
}

/** May this character do the action now? */
export const may = (action, actorId = null) => moduleOn('market') && mayDo(modeFor(actorId), action);

/** Executor: the action of a client request (null = the request type is not governed) */
export const actionOfRequest = (data) => ACTION_OF_REQUEST[data?.type] ?? null;
