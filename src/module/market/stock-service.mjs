/**
 * Manufactorum: the stock of the market (Foundry side of rules/market/stock.mjs). World settings:
 *  - `market-stock-mode`   simple (default: unlimited after a success) | rules (the tables) | custom (quantities of the GM per stage)
 *  - `market-stock-custom` quantities of the GM per stage as JSON, e.g. {"rare":2,"nearUnique":1}; a stage that is not listed is unlimited
 *  - `market-stock`        the determined quantities, one per market visit, item and variant (nothing secret in it)
 * Only the executor GM determines and books a stock (inside the one queue of intake.mjs), so two buyers never take the same piece twice.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { readFresh, writeFresh } from './fresh.mjs';
import { STAGES } from '../rules/market/stages.mjs';
import { STOCK_MODES, emptyStock, ensureStock, giveBackStock, takeStockLines } from '../rules/market/stock.mjs';

export const STOCK = 'market-stock';
export const STOCK_MODE = 'market-stock-mode';
export const STOCK_CUSTOM = 'market-stock-custom';

export function registerStockSettings() {
    game.settings.register(SYSTEM_ID, STOCK_MODE, {
        name: 'DH2.Market.Stock.ModeName',
        hint: 'DH2.Market.Stock.ModeHint',
        scope: 'world',
        config: true,
        type: String,
        default: 'simple',
        choices: Object.fromEntries(STOCK_MODES.map((m) => [m, `DH2.Market.Stock.Mode.${m}`])),
    });
    game.settings.register(SYSTEM_ID, STOCK_CUSTOM, { name: 'DH2.Market.Stock.CustomName', hint: 'DH2.Market.Stock.CustomHint', scope: 'world', config: true, type: String, default: '{}' });
    game.settings.register(SYSTEM_ID, STOCK, { scope: 'world', config: false, type: Object, default: emptyStock() });
}

export const stockMode = () => {
    const m = game.settings.get(SYSTEM_ID, STOCK_MODE);
    return STOCK_MODES.includes(m) ? m : 'simple';
};
export const storedStock = () => readFresh(STOCK, emptyStock());
const saveStock = (state) => writeFresh(STOCK, state);

/** The custom quantities of the GM: only known stages with a whole number of at least 1 count; broken JSON means "nothing set" */
export function customQuantities() {
    try {
        const raw = JSON.parse(game.settings.get(SYSTEM_ID, STOCK_CUSTOM) || '{}');
        return Object.fromEntries(Object.entries(raw).filter(([k, v]) => STAGES.includes(k) && Number.isInteger(v) && v >= 1));
    } catch {
        return {};
    }
}

/**
 * Executor: determines (once per visit) the stock of the given lines and stores it.
 * @param lines [{ stockKey, tier }]  (only lines that are really bought from the market)
 * @returns {Map<stockKey, { remaining: number|null, block: string|null }>}
 */
export async function determineStock({ lines, profile, areaId, visitId, gmBase }) {
    const mode = stockMode();
    const out = new Map();
    if (mode === 'simple' || !lines.length) return out;
    const custom = customQuantities();
    const dice = mode === 'rules' ? (await new Roll(`${Math.max(1, lines.length)}d10`).evaluate()).dice[0].results.map((r) => r.result) : [];
    let i = 0;
    let state = storedStock();
    const before = state;
    for (const l of lines) {
        if (out.has(l.stockKey)) continue;
        const r = ensureStock({ state, mode, custom, profile, tier: l.tier, areaId, key: l.stockKey, visitId, roll: () => dice[i++ % Math.max(1, dice.length)], gmBase });
        state = r.state;
        out.set(l.stockKey, { remaining: r.entry ? r.entry.remaining : null, block: r.block });
    }
    if (state !== before) await saveStock(state);
    return out;
}

/** Executor: takes the pieces of an order from the stock (all or none). `lines`: [{ areaId, key, visitId, qty }] */
export async function reserveStock(lines) {
    if (!lines.length) return true;
    const r = takeStockLines(storedStock(), lines);
    if (!r.ok) return false;
    await saveStock(r.state);
    return true;
}

/** Executor: gives pieces back (a failed order, or an undo by the GM) */
export async function releaseStock(lines) {
    if (!lines.length) return;
    let state = storedStock();
    for (const l of lines) state = giveBackStock(state, l);
    await saveStock(state);
}
