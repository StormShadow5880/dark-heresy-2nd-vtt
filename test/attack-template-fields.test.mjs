import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/templates/prompt/weapon-roll-prompt.hbs', import.meta.url), 'utf8');
const names = [...src.matchAll(/<(?:input|select)\b[^>]*\bname="([^"]+)"/g)].map((m) => m[1]);

test('every form field of the attack window exists exactly once (tiles, quick bar and lists hold no field of their own)', () => {
    const seen = new Map();
    for (const n of names) seen.set(n, (seen.get(n) ?? 0) + 1);
    for (const [n, c] of seen) assert.equal(c, 1, `${n} appears ${c} times`);
});

test('the fields of the old window are all still there', () => {
    for (const n of ['action', 'calledShotLocation', 'lasMode', 'eyeOfVengeance', 'armedChoice', 'visibility', 'targetStunnedManual', 'braced', 'intoMelee', 'outnumbering',
        'twoWeaponChoice.enabled', 'twoWeaponChoice.weaponId', 'twoWeaponChoice.action', 'modifiers.difficulty', 'modifiers.aim', 'modifiers.modifier', 'distance'])
        assert.ok(names.includes(n), `${n} is missing`);
    assert.ok(names.some((n) => n.startsWith('talentSelected.')));
});
