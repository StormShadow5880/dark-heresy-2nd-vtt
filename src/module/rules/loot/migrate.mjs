/**
 * Migration of a stored treasure board to the loot-damage model (pure, idempotent).
 * - nothing is rolled, nothing is reopened, no Solar booking is touched, no craftsmanship is changed;
 * - lines of the old wear system keep their `wear` marker (the GM can still take it back with the legacy "unwear" operation);
 * - lines without an origin key get a stable legacy one, so they can never be salvaged or paid out twice.
 */
/** `board.v` stays 1 (the board schema); the loot-damage model has its own marker `board.dmg` */
export const BOARD_VERSION = 1;

export function migrateBoard(board) {
    if (!board || typeof board !== 'object') return { board, changed: false };
    if ((board.dmg ?? 0) >= BOARD_VERSION) return { board, changed: false };
    const lines = (board.lines ?? []).map((l) => (l.originKey ? l : { ...l, originKey: `legacy:${board.id ?? 'board'}:${l.id}` }));
    return { board: { ...board, lines, dmg: BOARD_VERSION }, changed: true };
}
