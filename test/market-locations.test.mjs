import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_TEMPLATES, PRIVATE_FIELDS, activate, activeLocation, adoptSpecialisations, addLocation, byIdOf, canEnableTrade, clockLine, deactivate, duplicateLocation, emptyState, fromTemplate, mergeLocation, newLocation, publicView, removeLocation, sampleKeys, splitLocation, startVisit, suggestedProfile, updateLocation, validateLocation } from '../src/module/rules/market/location-model.mjs';
import { tradeStatus } from '../src/module/rules/market/location.mjs';
import { resolveModifier } from '../src/module/rules/market/modifiers.mjs';
import { evaluate } from '../src/module/rules/market/availability.mjs';

const withLoc = (state, id, data) => addLocation(state, newLocation(id, { name: id, worldName: data?.worldName ?? id, ...data }));

test('first install: no location, no trade, nothing is assumed', () => {
    const state = emptyState();
    assert.equal(activeLocation(state), null);
    assert.equal(tradeStatus(activeLocation(state)).ok, false);
    assert.equal(clockLine(null), null);
    assert.equal(publicView(null), null);
});

test('a new location has the defaults of the order; trade stays off', () => {
    const l = newLocation('a');
    assert.deepEqual([l.tradeEnabled, l.buyEnabled, l.sellEnabled, l.routesOpen, l.buyFactor, l.sellFactor, l.kind, l.worldType, l.marketProfile], [false, true, true, true, 100, 100, 'planet', null, null]);
    assert.equal(l.worldId, 'a');
    assert.equal(l.modifiers.length, 0);
});

test('the private half never goes to the public half', () => {
    const l = newLocation('a', { gmNotes: 'secret', modifiers: [{ mode: 'always' }], blockedItems: ['u'], authorizations: ['x'], publicText: 'hello' });
    const { public: pub, private: priv } = splitLocation(l);
    for (const f of PRIVATE_FIELDS) assert.ok(!(f in pub), f);
    assert.deepEqual(Object.keys(priv).sort(), [...PRIVATE_FIELDS].sort());
    assert.equal(pub.publicText, 'hello');
    assert.deepEqual(mergeLocation(pub, priv), l);
    const view = publicView(l);
    for (const f of PRIVATE_FIELDS) assert.ok(!(f in view), f);
    assert.ok(!JSON.stringify(view).includes('secret'));
});

test('validation: name, kind, factors, reference worlds', () => {
    const codes = (l, byId) => validateLocation(l, byId).map((p) => `${p.field}:${p.code}`);
    assert.deepEqual(codes(newLocation('a', { name: 'X' })), []);
    assert.ok(codes(newLocation('a')).includes('name:required'));
    assert.ok(codes(newLocation('a', { name: 'X', kind: 'nonsense' })).includes('kind:invalid'));
    assert.ok(codes(newLocation('a', { name: 'X', worldType: 'nonsense' })).includes('worldType:invalid'));
    assert.ok(codes(newLocation('a', { name: 'X', marketProfile: 'weird' })).includes('marketProfile:invalid'));
    assert.ok(codes(newLocation('a', { name: 'X', buyFactor: 0 })).includes('buyFactor:factor'));
    assert.ok(codes(newLocation('a', { name: 'X', sellFactor: 12.5 })).includes('sellFactor:factor'));
    const ship = newLocation('s', { name: 'S', kind: 'station' });
    assert.ok(codes(ship, () => null).includes('referenceId:required'));
    assert.ok(codes({ ...ship, referenceId: 'gone' }, () => null).includes('referenceId:missing'));
    assert.ok(codes({ ...ship, referenceId: 's' }, () => ({})).includes('referenceId:self'));
    assert.ok(codes(newLocation('a', { name: 'X', modifiers: [{ mode: 'bogus' }] })).includes('modifiers:invalid-mode'));
});

test('trade can only be switched on with a valid profile', () => {
    assert.equal(canEnableTrade(newLocation('a', { name: 'X' })).ok, false); // no world type
    assert.equal(canEnableTrade(newLocation('a', { name: 'X', worldType: 'custom' })).reason, 'custom-without-profile');
    assert.equal(canEnableTrade(newLocation('a', { name: 'X', worldType: 'dead' })).reason, 'no-trade');
    assert.equal(canEnableTrade(newLocation('a', { name: 'X', worldType: 'mining' })).ok, true);
    assert.equal(canEnableTrade(newLocation('a', { name: 'X', worldType: 'custom', marketProfile: 'feudal' })).ok, true);
    assert.deepEqual(suggestedProfile('mining'), { profile: 'agrarian', origin: 'HOUSE_RULE' });
    assert.deepEqual(suggestedProfile('forge'), { profile: 'forge', origin: 'RAW' });
    assert.equal(suggestedProfile('custom'), null);
    assert.equal(suggestedProfile('dead').profile, 'none');
});

test('activating, deleting the active location gives "-none-"; the visit logic', () => {
    let s = withLoc(emptyState(), 'a', { worldId: 'w1' });
    s = withLoc(s, 'b', { worldId: 'w1' }); // another city of the same planet
    s = withLoc(s, 'c', { worldId: 'w2' });
    s = activate(s, 'a', { newVisitId: 'v1' });
    assert.deepEqual([s.activeId, s.visit.visitId, s.visit.worldId], ['a', 'v1', 'w1']);
    s = activate(s, 'b', { newVisitId: 'v2' });
    assert.equal(s.visit.visitId, 'v1'); // same planet: no new visit
    s = deactivate(s);
    assert.equal(activeLocation(s), null);
    s = activate(s, 'a', { newVisitId: 'v3' });
    assert.equal(s.visit.visitId, 'v1'); // -none- and back: no new visit
    s = activate(s, 'c', { newVisitId: 'v4' });
    assert.equal(s.visit.visitId, 'v4'); // another planet
    s = activate(s, 'c', { newVisitId: 'v5', explicitTravel: true });
    assert.equal(s.visit.visitId, 'v5'); // explicit trip
    s = startVisit(s, 'v6');
    assert.equal(s.visit.visitId, 'v6');
    s = removeLocation(s, 'c');
    assert.equal(s.activeId, null);
    assert.equal(byIdOf(s)('c'), null);
    assert.equal(removeLocation(s, 'zzz'), s);
});

test('editing a location (rename, profile, specialisations) is no new visit and keeps the id', () => {
    let s = activate(withLoc(emptyState(), 'a', { worldId: 'w1' }), 'a', { newVisitId: 'v1' });
    const before = s.visit;
    s = updateLocation(s, 'a', { id: 'hacked', name: 'Renamed', marketProfile: 'forge' });
    assert.deepEqual(s.visit, before);
    assert.equal(s.locations.a.name, 'Renamed');
    assert.equal(s.locations.hacked, undefined);
    assert.equal(updateLocation(s, 'nope', { name: 'x' }), s);
});

test('duplicating: new id, same world, trade off; the original stays untouched', () => {
    let s = withLoc(emptyState(), 'a', { worldId: 'w1', tradeEnabled: true, modifiers: [{ mode: 'always' }] });
    s = duplicateLocation(s, 'a', 'b');
    assert.equal(s.locations.b.worldId, 'w1');
    assert.equal(s.locations.b.tradeEnabled, false);
    assert.equal(s.locations.b.name, 'a (copy)');
    assert.equal(s.locations.a.tradeEnabled, true);
    s.locations.b.modifiers.push({ mode: 'steps' });
    assert.equal(s.locations.a.modifiers.length, 1); // a real copy
    assert.equal(duplicateLocation(s, 'a', 'b'), s); // the id exists
});

test('specialisations: taken over on request, replaced not stacked', () => {
    let l = newLocation('a', { name: 'X', worldType: 'mining', modifiers: [{ id: 'mine', source: 'location', scope: { level: 'tag', key: 'x' }, mode: 'always' }] });
    l = adoptSpecialisations(l);
    assert.equal(l.modifiers.length, 1 + 4);
    l = adoptSpecialisations(l);
    assert.equal(l.modifiers.length, 1 + 4); // not twice
    assert.equal(adoptSpecialisations(newLocation('a', { worldType: 'dead' })).modifiers.length, 0);
});

test('sample templates: importable, never active by themselves; Krathos IV gives the expected chances', () => {
    assert.deepEqual(sampleKeys(), ['krathos', 'gloria', 'codex']);
    const s = emptyState();
    assert.equal(s.activeId, null);
    const krathos = fromTemplate(SAMPLE_TEMPLATES.krathos, 'k1');
    assert.equal(tradeStatus(krathos).profile, 'agrarian');
    const chance = (base, tags) => evaluate({ baseTier: base, profile: 'agrarian', modifier: resolveModifier(krathos.modifiers, { uuid: 'i', tags }).modifier }).chance;
    assert.deepEqual([chance('widespread', []), chance('scarce', ['industrialEquipment']), chance('rare', ['industrialEquipment']), chance('scarce', []), chance('rare', ['luxury'])], [100, 100, 45, 45, 0]);
    const gloria = fromTemplate(SAMPLE_TEMPLATES.gloria, 'g1');
    assert.equal(tradeStatus(gloria).profile, 'hive');
    assert.equal(evaluate({ baseTier: 'scarce', profile: 'hive', modifier: resolveModifier(gloria.modifiers, { uuid: 'i', tags: ['medicine'] }).modifier }).tier, 'widespread');
    assert.equal(evaluate({ baseTier: 'scarce', profile: 'hive', modifier: resolveModifier(gloria.modifiers, { uuid: 'i', tags: ['houseEquipment'] }).modifier }).authorization, true);
    const codex = fromTemplate(SAMPLE_TEMPLATES.codex, 'c1');
    assert.deepEqual([tradeStatus(codex).ok, codex.buyEnabled, codex.sellEnabled, codex.routesOpen], [false, false, false, false]);
    // a template is copied, not shared
    fromTemplate(SAMPLE_TEMPLATES.krathos, 'k2').modifiers.pop();
    assert.equal(SAMPLE_TEMPLATES.krathos.modifiers.length, 4);
});

test('the clock line: world and place', () => {
    assert.deepEqual(clockLine(newLocation('a', { worldName: 'Krathos IV', name: 'Galgen-9', worldType: 'mining' })), { world: 'Krathos IV', place: 'Galgen-9', kind: 'planet', worldType: 'mining' });
    assert.equal(clockLine(newLocation('a', { worldName: 'Gloria', name: 'Gloria' })).place, '');
    assert.equal(clockLine(newLocation('a', { name: 'Only' })).world, 'Only');
});
