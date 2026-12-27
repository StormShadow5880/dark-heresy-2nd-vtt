/**
 * Player overview of the GM (pure, tested): where the EP and the Solar of every character went, and what they own (starting items marked).
 * Nothing here changes anything; it only adds up what the characters already record (xpLog, solarLog, items).
 * A character is read as { id, name, xp: { total, used, log }, solar: { balance, log }, items: [{ name, type, qty, start }], startSolar }.
 */
import { LOG_LIMIT } from './solar.mjs';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const add = (map, key, n) => map.set(key, (map.get(key) ?? 0) + n);
const sorted = (map) => [...map].map(([key, amount]) => ({ key, amount })).sort((a, b) => b.amount - a.amount || String(a.key).localeCompare(String(b.key)));

/** EP: awarded, spent by category (from the log), and the difference to the "used" value of the sheet (values changed by hand are not in the log) */
export function xpSummary(xp = {}) {
    const log = Array.isArray(xp.log) ? xp.log : [];
    const byCategory = new Map();
    let spent = 0;
    let awarded = 0;
    for (const e of log) {
        const cost = num(e?.cost);
        if (e?.type === 'spend') { add(byCategory, e.category || '?', cost); spent += cost; } else if (e?.type === 'award') awarded += cost;
    }
    const total = num(xp.total);
    const used = num(xp.used);
    return {
        total, used, free: total - used, spent, awarded,
        byCategory: sorted(byCategory),
        // the sheet says `used`, the log adds up to `spent`: a difference means values were typed in by hand (or the log was cut)
        unlogged: used - spent,
        entries: log.filter((e) => e?.type === 'spend').map((e) => ({ at: num(e.timestamp), category: e.category || '?', label: e.label || '', cost: num(e.cost), by: e.user || '', note: e.note || '', override: !!e.override })).sort((a, b) => b.at - a.at),
    };
}

/** Solar: income, spending by kind (market purchases / other), transfers; the log keeps only the last LOG_LIMIT bookings */
export function solarSummary(solar = {}) {
    const log = Array.isArray(solar.log) ? solar.log : [];
    const spend = new Map();
    let earned = 0;
    let received = 0;
    let sent = 0;
    for (const e of log) {
        const n = num(e?.amount);
        if (e?.kind === 'earn') earned += n;
        else if (e?.kind === 'in') received += n;
        else if (e?.kind === 'out') sent += n;
        else if (e?.kind === 'spend') add(spend, e.meta?.market ? 'market' : 'other', n);
    }
    const spent = [...spend.values()].reduce((a, b) => a + b, 0);
    return {
        balance: num(solar.balance), earned, received, sent, spent,
        bySpend: sorted(spend),
        cut: log.length >= LOG_LIMIT, // the oldest bookings may be gone
        entries: log.map((e) => ({ at: num(e.at), kind: e.kind, amount: num(e.amount), note: e.note || '', by: e.who || '', market: !!e.meta?.market })).reverse(),
    };
}

/** Gear grouped by item type; starting items are counted separately */
export function gearSummary(items = []) {
    const groups = new Map();
    for (const i of items) {
        const g = groups.get(i.type) ?? { type: i.type, count: 0, start: 0, names: [] };
        const qty = Math.max(1, num(i.qty) || 1);
        g.count += qty;
        if (i.start) g.start += qty;
        g.names.push({ name: i.name, qty, start: !!i.start });
        groups.set(i.type, g);
    }
    return [...groups.values()].map((g) => ({ ...g, names: g.names.sort((a, b) => a.name.localeCompare(b.name)) })).sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

export function characterOverview(c) {
    const xp = xpSummary(c.xp);
    const solar = solarSummary(c.solar);
    const gear = gearSummary(c.items);
    return { id: c.id, name: c.name, xp, solar, gear, startSolar: num(c.startSolar), startItems: gear.reduce((n, g) => n + g.start, 0), itemCount: gear.reduce((n, g) => n + g.count, 0) };
}

/** The whole party: one overview per character and the totals */
export function partyOverview(chars = []) {
    const list = chars.map(characterOverview).sort((a, b) => a.name.localeCompare(b.name));
    const sum = (f) => list.reduce((n, c) => n + f(c), 0);
    const merge = (pick) => {
        const map = new Map();
        for (const c of list) for (const { key, amount } of pick(c)) add(map, key, amount);
        return sorted(map);
    };
    return {
        list,
        totals: { total: sum((c) => c.xp.total), used: sum((c) => c.xp.used), spent: sum((c) => c.xp.spent), balance: sum((c) => c.solar.balance), earned: sum((c) => c.solar.earned), solarSpent: sum((c) => c.solar.spent) },
        xpByCategory: merge((c) => c.xp.byCategory),
        solarBySpend: merge((c) => c.solar.bySpend),
    };
}

/** Plain text for copying (table of the party, then one block per character); `T` gives the words */
export function overviewText(party, T) {
    const lines = [T('Text.Party'), ''];
    for (const c of party.list) {
        lines.push(`${c.name}: ${T('Text.Xp')} ${c.xp.used}/${c.xp.total} · ${T('Text.Solar')} ${c.solar.balance} (${T('Text.Spent')} ${c.solar.spent}) · ${T('Text.Items')} ${c.itemCount}`);
    }
    for (const c of party.list) {
        lines.push('', `## ${c.name}`, `${T('Text.Xp')}: ${c.xp.byCategory.map((e) => `${e.key} ${e.amount}`).join(', ') || '–'}`);
        if (c.xp.unlogged) lines.push(`${T('Text.Unlogged')}: ${c.xp.unlogged}`);
        lines.push(`${T('Text.Solar')}: ${T('Text.Earned')} ${c.solar.earned}, ${T('Text.Spent')} ${c.solar.spent}${c.startSolar ? `, ${T('Text.Start')} ${c.startSolar}` : ''}`);
        for (const g of c.gear) lines.push(`${g.type}: ${g.names.map((n) => `${n.qty > 1 ? `${n.qty}× ` : ''}${n.name}${n.start ? ' *' : ''}`).join(', ')}`);
    }
    return lines.join('\n');
}
