import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SCALE, NEW_MATRIX, PROFILES, AMMO_FOR_WEAPON_INDEX, TIER_OF_INDEX } from '../scripts/availability-audit/scale.mjs';

const dir = new URL('../docs/availability-audit/', import.meta.url);
const audit = JSON.parse(readFileSync(new URL('dark-maledictum-availability-audit.json', dir), 'utf8'));
const STAGE_NAMES = SCALE.map((s) => s.en);

test('the scale has eleven stages with the names of the order', () => {
    assert.deepEqual(STAGE_NAMES, ['Ubiquitous', 'Abundant', 'Plentiful', 'Common', 'Average', 'Scarce', 'Rare', 'Very Rare', 'Extremely Rare', 'Near Unique', 'Unique']);
    assert.deepEqual(SCALE.map((s) => s.abbr), ['UB', 'AB', 'PL', 'CM', 'AV', 'SC', 'RA', 'VR', 'ER', 'NU', 'UN']);
    SCALE.forEach((s, i) => assert.equal(s.index, i));
});

test('the Phase 2 matrix has 66 values, harder stages never easier, richer worlds never harder', () => {
    const rows = SCALE.map((s) => NEW_MATRIX[s.key]);
    assert.equal(rows.flat().length, 66);
    for (let p = 0; p < PROFILES.length; p++) for (let i = 1; i < rows.length; i++) assert.ok(rows[i][p] <= rows[i - 1][p], `stage ${i} profile ${p}`);
    for (const row of rows) for (let p = 1; p < row.length; p++) assert.ok(row[p] >= row[p - 1]);
    assert.deepEqual(NEW_MATRIX.nearUnique, [0, 0, 0, 0, 1, 5]);
    assert.deepEqual(NEW_MATRIX.unique, [0, 0, 0, 0, 0, 0]);
    assert.equal(NEW_MATRIX.extremelyRare[5], 15);
    // the official IM reference values of Scarce and Rare stay untouched
    assert.deepEqual(NEW_MATRIX.scarce, [15, 30, 45, 60, 75, 90]);
    assert.deepEqual(NEW_MATRIX.rare, [0, 5, 15, 25, 35, 45]);
});

test('every audit item is identified, valued and justified', () => {
    assert.ok(audit.items.length >= 377);
    assert.equal(new Set(audit.items.map((i) => i.itemUuid)).size, audit.items.length, 'UUIDs unique');
    assert.equal(new Set(audit.items.map((i) => i.itemId)).size, audit.items.length, 'item ids unique');
    for (const i of audit.items) {
        assert.match(i.itemUuid, /^Compendium\.dark-heresy-2nd\.[a-z-]+\.Item\.[A-Za-z0-9]{16}$/);
        assert.ok(i.proposedAvailability === null || STAGE_NAMES.includes(i.proposedAvailability), i.name);
        assert.ok(i.originalAvailability === null || STAGE_NAMES.includes(i.originalAvailability), i.name);
        assert.ok(['DH2', 'IM', 'DM', 'OTHER', 'UNKNOWN'].includes(i.source), i.name);
        assert.ok(['high', 'medium', 'low'].includes(i.confidence), i.name);
        assert.ok(i.reason && i.reason.length > 10, `reason: ${i.name}`);
        assert.equal(i.approved, false, 'nothing is approved in Phase 1');
        assert.equal(i.manualOverride, null);
        if (i.proposedAvailability !== i.originalAvailability && i.proposedAvailability) assert.ok(['reassessed', 'review', 'gmExclusive'].includes(i.reviewStatus), `${i.name} ${i.reviewStatus}`);
    }
});

test('Unique is never proposed, and the standard ammunition follows the weapon by the IM p. 132 table', () => {
    assert.equal(audit.items.filter((i) => i.proposedAvailability === 'Unique').length, 0);
    const weapons = new Map(audit.items.filter((i) => i.type === 'weapon').map((i) => [i.name, i]));
    const derived = audit.items.filter((i) => i.ruleDerived);
    assert.ok(derived.length > 50);
    for (const a of derived) {
        const w = weapons.get(a.name.slice('Standard Ammunition ('.length, -1));
        assert.ok(w, a.name);
        assert.equal(a.proposedIndex, AMMO_FOR_WEAPON_INDEX[w.proposedIndex], a.name);
        assert.ok(a.proposedIndex <= w.proposedIndex, 'ammunition is never harder than its weapon');
    }
    // the ladder really is "one tier better" in today's four-tier mapping wherever the weapon is not widespread yet
    const order = ['widespread', 'scarce', 'rare', 'exotic'];
    for (let w = 5; w <= 9; w++) assert.equal(order.indexOf(TIER_OF_INDEX[AMMO_FOR_WEAPON_INDEX[w]]), order.indexOf(TIER_OF_INDEX[w]) - 1, `weapon stage ${w}`);
});

test('the audit changes no compendium: the scripts write only below docs/ or to --out', () => {
    for (const f of readdirSync(new URL('../scripts/availability-audit/', import.meta.url))) {
        const text = readFileSync(new URL(`../scripts/availability-audit/${f}`, import.meta.url), 'utf8');
        assert.doesNotMatch(text, /writeFileSync\(\s*new URL\([^)]*src\//, `${f} must not write into src/`);
    }
});

const python = spawnSync('python3', ['-c', 'import openpyxl'], { encoding: 'utf8' });
const hasPython = python.status === 0;
const workbook = new URL('Dark_Maledictum_Availability_Audit.xlsx', dir).pathname;
const importer = new URL('../scripts/availability-audit/import-audit.py', import.meta.url).pathname;

test('the import script accepts the delivered workbook, applies manual corrections and rejects bad input', { skip: !hasPython || !existsSync(workbook) }, () => {
    const tmp = mkdtempSync(join(tmpdir(), 'audit-'));
    try {
        const run = (...args) => spawnSync('python3', ['-I', importer, ...args], { encoding: 'utf8' });
        const ok = run(workbook, '--out', join(tmp, 'm.json'));
        assert.equal(ok.status, 0, ok.stderr);
        const migration = JSON.parse(readFileSync(join(tmp, 'm.json'), 'utf8'));
        assert.equal(migration.items.length, audit.items.length);
        assert.ok(migration.items.every((i) => i.approved === false), 'not approved without --approve');
        assert.equal(Object.keys(migration.backup).length, audit.items.length);
        assert.equal(run(workbook, '--out', new URL('../src/x.json', import.meta.url).pathname).status, 2, 'never writes into src/');
        // a corrected copy: Y filled in on row 2, plus one invalid value on row 3
        const edit = (value, row, name) => spawnSync('python3', ['-I', '-c', `
import sys, openpyxl
wb = openpyxl.load_workbook(sys.argv[1]); ws = wb['Gegenstände']; ws['Y${row}'] = ${JSON.stringify(value)}; wb.save(sys.argv[2])`, workbook, join(tmp, name)], { encoding: 'utf8' });
        assert.equal(edit('Common', 2, 'good.xlsx').status, 0);
        const good = run(join(tmp, 'good.xlsx'), '--approve', '--out', join(tmp, 'g.json'));
        assert.equal(good.status, 0, good.stderr);
        const g = JSON.parse(readFileSync(join(tmp, 'g.json'), 'utf8'));
        assert.equal(g.items[0].finalAvailability, 'Common');
        assert.equal(g.items[0].decision, 'manual');
        assert.equal(g.items[0].approved, true);
        assert.equal(edit('Selten', 3, 'bad.xlsx').status, 0);
        assert.equal(run(join(tmp, 'bad.xlsx')).status, 1, 'a value outside the eleven stages is an error');
    } finally {
        rmSync(tmp, { recursive: true, force: true });
    }
});
