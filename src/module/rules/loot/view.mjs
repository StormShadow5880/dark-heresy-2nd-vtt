/**
 * Treasure board: everything the window shows that can be calculated without Foundry (pure, tested): rarity frames, category, the content of
 * the item tooltip, the view model (groups, characters, money, conflicts) and the DIFF between two board states.
 * Animations are decided ONLY by the diff, never by a repaint.
 */
import { lineState, moneyRest, moneyTaken, canClose } from './board.mjs';
import { normalizeStage } from '../market/stages.mjs';
import { sellOffer } from '../market/pricing.mjs';
import { conditionOf, repairModifier, SALE_PERCENT } from './condition.mjs';

/** The condition of a line: from its item data, or (closed board, data dropped) from the kept state */
export const lineCondition = (line) => (line?.data ? conditionOf(line.data).state : line?.condition ?? 'intact');

/** Filters of the list (per user, never stored on the shared board) */
export const FILTERS = Object.freeze(['all', 'intact', 'damaged', 'destroyed', 'disputed', 'mine']);

/** Does a line pass the filter / search / hide-destroyed of THIS user */
export function passes(line, { filter = 'all', search = '', hideDestroyed = false, myActorId = null } = {}) {
    const cond = lineCondition(line);
    if (hideDestroyed && cond === 'destroyed') return false;
    if (filter === 'intact' || filter === 'damaged' || filter === 'destroyed') { if (cond !== filter) return false; }
    else if (filter === 'disputed') { if (lineState(line) !== 'disputed') return false; }
    else if (filter === 'mine') { if (!myActorId || !line.claims.includes(myActorId)) return false; }
    const q = String(search ?? '').trim().toLowerCase();
    return !q || String(line.name ?? '').toLowerCase().includes(q);
}

/** Live counters of the filter bar (over the whole board, whatever filter is on) */
export function filterCounts(lines, myActorId = null) {
    const c = { all: lines.length, intact: 0, damaged: 0, destroyed: 0, disputed: 0, mine: 0 };
    for (const l of lines) {
        c[lineCondition(l)] += 1;
        if (lineState(l) === 'disputed') c.disputed += 1;
        if (myActorId && l.claims.includes(myActorId)) c.mine += 1;
    }
    return c;
}

/** Frame of an item by availability stage: neutral (Ubiquitous..Average), scarce (blue), violet (Rare, Very Rare), gold (Extremely Rare), imperial (Near Unique, Unique) */
export function rarityClass(stage) {
    const s = normalizeStage(stage);
    if (!s) return 'neutral';
    if (['scarce'].includes(s)) return 'scarce';
    if (['rare', 'veryRare'].includes(s)) return 'violet';
    if (s === 'extremelyRare') return 'gold';
    if (['nearUnique', 'unique'].includes(s)) return 'imperial';
    return 'neutral';
}

/** Category key of a line (the text lives in DH2.Loot.Cat.<key>) */
export function categoryKey(line) {
    const d = line.data;
    if (line.kind === 'ammo') return 'ammo';
    if (line.type === 'weapon') {
        const cls = String(d?.system?.class ?? '').toLowerCase();
        return cls === 'melee' ? 'melee' : cls === 'thrown' ? 'thrown' : 'ranged';
    }
    return line.type || 'gear';
}

/** Plain text of an HTML description, shortened */
export function plainText(html, max = 320) {
    const t = String(html ?? '').replace(/<(br|\/p|\/li|\/div|\/h\d)\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
    return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

const present = (v) => v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && Number.isNaN(v));

/**
 * Content of the hover tooltip: { stats: [{ key, value }], tags: [name], text }. Keys are language keys (DH2.Loot.Stat.<key>).
 * A line whose data is gone (closed board) has no tooltip.
 */
export function tooltipOf(line) {
    const d = line?.data;
    if (!d) return null;
    const s = d.system ?? {};
    const stats = [];
    const add = (key, value, keepZero = false) => { if (present(value) && (keepZero || (value !== 0 && value !== '0'))) stats.push({ key, value: String(value) }); };
    if (d.type === 'weapon' || d.type === 'ammunition') {
        add('damage', s.damage);
        add('damageType', s.damageType);
        add('penetration', s.penetration, d.type === 'weapon');
        if (d.type === 'weapon') {
            add('range', s.range);
            const rof = s.rateOfFire;
            if (rof) add('rof', `${rof.single ?? '-'}/${rof.burst ?? '-'}/${rof.full ?? '-'}`);
            add('class', s.class);
            if (s.clip?.max) add('clip', `${s.clip.value ?? 0}/${s.clip.max}`);
            add('reload', s.reload);
        }
    } else if (d.type === 'armour') {
        const ap = s.armourPoints ?? {};
        for (const [k, key] of [['head', 'apHead'], ['body', 'apBody'], ['leftArm', 'apArms'], ['leftLeg', 'apLegs']]) add(key, ap[k]);
    } else if (d.type === 'forceField') add('protection', s.protectionRating);
    add('weight', s.weight);
    add('availability', s.availability);
    add('craftsmanship', s.craftsmanship);
    const cond = lineCondition({ data: d });
    const nested = (d.flags?.['dark-heresy-2nd']?.nested ?? []).filter((n) => ['attackSpecial', 'weaponModification'].includes(n?.type)).map((n) => n.name);
    const repair = cond === 'damaged' ? { modifier: repairModifier(s.craftsmanship) } : null;
    // estimate per piece: the regular sale price at a neutral location (factor 100 %), condition included; only when the item has a valid list price
    const offer = d.type === 'currency' ? null : sellOffer({ listPrice: Number(s.price), craftsmanship: s.craftsmanship, factorPercent: 100, condition: cond });
    return { stats, tags: [...new Set(nested)], text: plainText(s.description), condition: cond, repair, salePercent: SALE_PERCENT[cond], estimate: offer?.ok ? offer.unit : null };
}

/** Compact signature of a line: the row is only touched when it changes */
export const lineSignature = (l) => JSON.stringify([l.id, l.qty, l.claims, l.assignee, l.delivered?.actorId ?? null, l.loaded ?? null, l.name, l.img, l.stage, lineCondition(l)]);

/**
 * View model of the board for one viewer.
 * me: { userId, isGM }, players: board.players, info(actorId) -> { name, img, active } (Foundry data of the character).
 * @returns {{ role: 'gm'|'player'|'watcher', phase: 'draft'|'live'|'done', myActorId, groups: [{ source, lines }], people: [...], money: {...}, conflicts, canClose }}
 */
export function buildViewModel(board, me, info = () => ({}), secrets = null) {
    const phase = board.status === 'open' ? 'live' : board.status === 'closed' ? 'done' : 'draft';
    const myActorId = board.players?.[me.userId]?.actorId ?? null;
    const role = me.isGM ? 'gm' : myActorId ? 'player' : 'watcher';
    const order = [];
    const bySource = new Map();
    for (const l of board.lines) {
        if (l.kind === 'ammo') continue;
        if (!bySource.has(l.source)) { bySource.set(l.source, []); order.push(l.source); }
        bySource.get(l.source).push(l);
    }
    for (const l of board.lines) {
        if (l.kind !== 'ammo') continue;
        const parent = board.lines.find((x) => x.id === l.linkedTo);
        const src = parent?.source ?? l.source;
        if (!bySource.has(src)) { bySource.set(src, []); order.push(src); }
    }
    const groups = order.map((source) => {
        const rows = [];
        for (const l of board.lines.filter((x) => x.kind !== 'ammo' && x.source === source)) {
            rows.push(l, ...board.lines.filter((x) => x.kind === 'ammo' && x.linkedTo === l.id));
        }
        for (const l of board.lines.filter((x) => x.kind === 'ammo' && !board.lines.some((p) => p.id === x.linkedTo) && x.source === source)) rows.push(l);
        const deathId = rows.map((l) => l.originKey?.split(':')[0]).find(Boolean) ?? null;
        return { source, lines: rows, deathId, meta: me.isGM && deathId ? secrets?.[deathId] ?? null : null };
    });
    const people = Object.entries(board.players ?? {}).map(([userId, p]) => {
        const i = info(p.actorId, userId) ?? {};
        const claimed = board.lines.filter((l) => l.claims.includes(p.actorId)).length;
        const won = board.lines.filter((l) => l.delivered?.actorId === p.actorId).length;
        return { userId, actorId: p.actorId, name: i.name ?? p.name, img: i.img ?? p.img, color: p.color || '#c4a962', active: i.active !== false, you: userId === me.userId, claimed, won, solar: Number(board.money.claims[p.actorId]) || 0, paid: Number(board.money.delivered[p.actorId]) || 0 };
    });
    const total = board.money.total;
    const taken = moneyTaken(board);
    const mine = myActorId ? Number(board.money.claims[myActorId]) || 0 : 0;
    const conflicts = board.lines.filter((l) => lineState(l) === 'disputed').length;
    const check = canClose(board);
    return {
        role, phase, myActorId, name: board.name, groups, people,
        money: { total, taken, rest: moneyRest(board), mine, max: moneyRest(board) + mine, shares: people.map((p) => ({ actorId: p.actorId, color: p.color, solar: phase === 'done' ? p.paid : p.solar })) },
        conflicts, canClose: check.ok, count: board.lines.filter((l) => l.kind === 'item').length,
        counts: filterCounts(board.lines, myActorId),
    };
}

/**
 * What changed between two states of the SAME board: new lines, new claims (line, actor), money change, just closed / just opened.
 * prev = null means "first time seen": nothing counts as new (no animation when a window is opened).
 */
export function diffBoards(prev, next) {
    const out = { first: !prev, addedLines: [], revealed: [], newClaims: [], moneyChanged: false, closed: false, opened: false, reset: false };
    if (!prev || !next) return out;
    if (prev.id !== next.id) { out.reset = true; return out; }
    const had = new Set(prev.lines.map((l) => l.id));
    out.addedLines = next.lines.filter((l) => !had.has(l.id)).map((l) => l.id);
    for (const l of next.lines) {
        const before = prev.lines.find((x) => x.id === l.id);
        if (!before) continue;
        for (const a of l.claims) if (!before.claims.includes(a)) out.newClaims.push({ lineId: l.id, actorId: a });
    }
    out.revealed = out.addedLines.filter((id) => lineCondition(next.lines.find((l) => l.id === id)) !== 'intact');
    out.moneyChanged = prev.money.total !== next.money.total || JSON.stringify(prev.money.claims) !== JSON.stringify(next.money.claims);
    out.closed = prev.status !== 'closed' && next.status === 'closed';
    out.opened = prev.status === 'draft' && next.status === 'open';
    return out;
}
