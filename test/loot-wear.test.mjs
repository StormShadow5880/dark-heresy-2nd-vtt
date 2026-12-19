import test from 'node:test';
import assert from 'node:assert/strict';
import { lowerCraft, wearItem, wearLines, unwearLine, suggestLevel, DEFAULT_WEAR } from '../src/module/rules/loot/wear.mjs';
import * as B from '../src/module/rules/loot/board.mjs';

const arm = (c) => ({ type: 'armour', name: 'Flak', system: { craftsmanship: c } });
const wpn = (c) => ({ type: 'weapon', name: 'Lasgun', system: { craftsmanship: c } });

test('one step lower, writing kept, never below Poor', () => {
    assert.equal(lowerCraft('best'), 'good');
    assert.equal(lowerCraft('Good'), 'Common');
    assert.equal(lowerCraft('common'), 'poor');
    assert.equal(lowerCraft('poor'), null);
    assert.equal(lowerCraft('weird'), null);
});

test('clean changes nothing; shot armour always drops; worn follows the die', () => {
    assert.equal(wearItem(arm('good'), 'clean', DEFAULT_WEAR, () => 1), null);
    const a = arm('good');
    assert.deepEqual(wearItem(a, 'shot', DEFAULT_WEAR, () => 10), { from: 'good', to: 'common', level: 'shot' });
    assert.equal(a.system.craftsmanship, 'common');
    assert.ok(wearItem(arm('good'), 'worn', DEFAULT_WEAR, () => 3));
    assert.equal(wearItem(arm('good'), 'worn', DEFAULT_WEAR, () => 4), null);
});

test('weapons: worn 1-3, shot 1-5; poor stays; other types untouched', () => {
    assert.equal(wearItem(wpn('common'), 'shot', DEFAULT_WEAR, () => 5)?.to, 'poor');
    assert.equal(wearItem(wpn('common'), 'shot', DEFAULT_WEAR, () => 6), null);
    assert.equal(wearItem(wpn('poor'), 'shot', DEFAULT_WEAR, () => 1), null);
    assert.equal(wearItem({ type: 'gear', system: { craftsmanship: 'good' } }, 'shot', DEFAULT_WEAR, () => 1), null);
    assert.equal(wearItem({ type: 'armour', system: {} }, 'shot', DEFAULT_WEAR, () => 1), null);
});

test('lines: ammo skipped, marker set, once only, GM takes it back', () => {
    const { lines } = B.linesFromItems('Kultist', [{ name: 'Flak', type: 'armour', system: { craftsmanship: 'good', quantity: 1 } }, { name: 'Lasgun', type: 'weapon', system: { craftsmanship: 'common', quantity: 1 } }, { name: 'Medikit', type: 'gear', system: { quantity: 1 } }]);
    assert.equal(wearLines(lines, 'shot', DEFAULT_WEAR, () => 1), 2);
    assert.equal(wearLines(lines, 'shot', DEFAULT_WEAR, () => 1), 0);
    assert.equal(lines[0].data.system.craftsmanship, 'common');
    assert.ok(unwearLine(lines[0]));
    assert.equal(lines[0].data.system.craftsmanship, 'good');
    assert.equal(lines[0].wear, null);
});

test('suggestion by remaining wounds; unwear is GM only through the reducer', () => {
    assert.equal(suggestLevel(2), 'worn');
    assert.equal(suggestLevel(-5), 'shot');
    const b = B.emptyBoard({ id: 'x' });
    const { lines } = B.linesFromItems('K', [{ name: 'Flak', type: 'armour', system: { craftsmanship: 'good', quantity: 1 } }]);
    wearLines(lines, 'shot', DEFAULT_WEAR, () => 1);
    B.addLines(b, lines);
    const id = b.lines[0].id;
    assert.equal(B.applyOp(b, { op: 'unwear', args: { lineId: id } }, { userId: 'p', isGM: false }).reason, 'gm-only');
    assert.equal(B.applyOp(b, { op: 'unwear', args: { lineId: id } }, { userId: 'gm', isGM: true }).ok, true);
    assert.equal(b.lines[0].data.system.craftsmanship, 'good');
});
