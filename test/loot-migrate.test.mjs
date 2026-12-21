import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateBoard, BOARD_VERSION } from '../src/module/rules/loot/migrate.mjs';

const old = () => ({ id: 'b1', status: 'open', lines: [{ id: 'l1', name: 'Lasgun', wear: { from: 'Good' }, claims: ['a'] }, { id: 'l2', originKey: 'd:i', name: 'Ration' }] });

test('old board keeps wear marker, claims and gets stable origin keys', () => {
    const { board, changed } = migrateBoard(old());
    assert.equal(changed, true);
    assert.equal(board.dmg, BOARD_VERSION);
    assert.deepEqual(board.lines[0].wear, { from: 'Good' });
    assert.deepEqual(board.lines[0].claims, ['a']);
    assert.equal(board.lines[0].originKey, 'legacy:b1:l1');
    assert.equal(board.lines[1].originKey, 'd:i');
    assert.equal(board.status, 'open');
});
test('migration is idempotent and never rolls anything', () => {
    const once = migrateBoard(old()).board;
    const twice = migrateBoard(once);
    assert.equal(twice.changed, false);
    assert.deepEqual(twice.board, once);
    assert.equal(JSON.stringify(once).includes('"damage"'), false);
});
test('missing board is not an error', () => {
    assert.equal(migrateBoard(null).changed, false);
});
