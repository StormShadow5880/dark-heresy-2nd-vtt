/**
 * Maintenance of the death store (pure). Counts and a cleanup plan; nothing here deletes anything.
 * Safe to remove: store entries whose token no longer exists AND that no open board needs AND whose loot is processed (or has none).
 * Never removed: records of living tokens, entries an open board refers to, duplicate-protection data of existing tokens, unsalvaged loot.
 */
export function report({ store = {}, tokenExists = () => true, openBoardIds = [], logEntries = 0 }) {
    const entries = Object.entries(store);
    const orphans = entries.filter(([, e]) => e.tokenUuid && !tokenExists(e.tokenUuid)).map(([id]) => id);
    const processed = entries.filter(([, e]) => e.done || e.record?.lootProcessed).length;
    return {
        records: entries.length,
        processed,
        logEntries,
        orphans,
        size: JSON.stringify(store).length,
        removable: orphans.filter((id) => isRemovable(store[id], openBoardIds)),
    };
}

export function isRemovable(entry, openBoardIds = []) {
    if (!entry) return false;
    if (entry.boardId && openBoardIds.includes(entry.boardId)) return false;
    // loot of a vanished token that was never salvaged stays: the GM may still want it (no age-based deletion)
    return !!entry.done || !entry.boardId && !!entry.record?.lootProcessed || (!entry.boardId && !(entry.results && Object.keys(entry.results).length));
}

export function cleanup(store, ids, openBoardIds = [], tokenExists = () => false) {
    const next = { ...store };
    let removed = 0;
    for (const id of ids) if (next[id] && !tokenExists(next[id].tokenUuid) && isRemovable(next[id], openBoardIds)) { delete next[id]; removed += 1; }
    return { store: next, removed };
}
