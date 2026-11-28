import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs, makeActor } from './helpers.mjs';

installFoundryStubs();
foundry.utils.escapeHTML = (t) => String(t);
const chat = [];
globalThis.ChatMessage = {
    create: async (d) => (chat.push(d), d),
    getWhisperRecipients: () => [],
    getSpeaker: () => ({}),
};
let nextRoll = 7;
globalThis.Roll = class {
    constructor(formula) {
        this.formula = formula;
    }
    async evaluate() {
        this.total = nextRoll;
        this.dice = [{ results: [{ result: nextRoll - 3 }] }];
        return this;
    }
    async toMessage() {}
};
ui.notifications.error = () => {};
const rules = await import('../src/module/rules/elite-purchase.mjs');
const mgr = await import('../src/module/actions/elite-manager.mjs');
const lock = await import('../src/module/rules/aptitude-lock.mjs');

const snap = (o = {}) => rules.snapshotOf({ totals: { willpower: 40, influence: 75, fellowship: 30 }, xpAvailable: 2000, ...o });
const ev = (id, o, choice) => rules.evaluate(rules.defOf(id), snap(o), choice);
const status = (r, id) => r.lines.find((l) => l.id === id)?.status;

/* ---------- rules ---------- */

test('Psyker: Willpower 39 fails, 40 passes', () => {
    assert.equal(status(ev('psyker', { totals: { willpower: 39 } }), 'willpower'), 'unmet');
    assert.equal(ev('psyker', { totals: { willpower: 40 } }).canRequest, true);
});

test('Psyker is not possible for an Untouchable (advance or old bio text)', () => {
    assert.equal(ev('psyker', { flagList: [{ id: 'untouchable' }] }).canRequest, false);
    assert.equal(ev('psyker', { bioElite: 'Untouchable' }).canRequest, false);
});

test('Psyker unsanctioned: rating 1 and a corruption roll is needed; Sanctioned: rating 2, no corruption', () => {
    const uns = rules.plan(rules.defOf('psyker'), snap(), {}, null);
    assert.deepEqual([uns.psy.rating, uns.corruptionPending], [1, true]);
    assert.deepEqual(uns.items.map((i) => i.label), ['Psyker', 'Psyker']);
    assert.deepEqual(uns.items.map((i) => i.kind), ['trait', 'aptitude']);
    const withRoll = rules.plan(rules.defOf('psyker'), snap(), {}, { total: 9 });
    assert.deepEqual([withRoll.corruption, withRoll.corruptionPending], [9, false]);
    const sanc = rules.plan(rules.defOf('psyker'), snap({ traits: ['Sanctioned'] }), {}, null);
    assert.deepEqual([sanc.psy.rating, sanc.corruption, sanc.corruptionPending], [2, 0, false]);
});

test('Psyker: no free power and the Psyker kind is left alone (manual notes)', () => {
    const p = rules.plan(rules.defOf('psyker'), snap(), {}, null);
    assert.ok(p.items.every((i) => ['trait', 'aptitude'].includes(i.kind)));
    assert.ok(p.manual.some((m) => /no power is free/.test(m)));
});

test('Psyker: existing Psyker data is a conflict, nothing is reset or doubled; AAT without the trait needs a decision', () => {
    assert.equal(status(ev('psyker', { traits: ['Psyker'] }), 'psyker-data'), 'conflict');
    assert.equal(status(ev('psyker', { psyRating: 2 }), 'psyker-data'), 'conflict');
    assert.equal(status(ev('psyker', { background: 'Adeptus Astra Telepathica' }), 'sanctioned'), 'conflict');
    assert.equal(ev('psyker', { background: 'Adeptus Astra Telepathica', traits: ['Sanctioned'] }).canRequest, true);
    assert.equal(ev('psyker', { flagList: [{ id: 'psyker' }] }).canRequest, false, 'already owned');
    // an owned aptitude is not given twice
    const p = rules.plan(rules.defOf('psyker'), snap({ aptitudes: ['Psyker'] }), {}, null);
    assert.deepEqual(p.items.map((i) => i.kind), ['trait']);
    assert.equal(p.skipped.length, 1);
});

test('Untouchable: blocked by the Psyker trait or advance; grants Resistance (Psychic Powers); effective Fellowship rounds up', () => {
    assert.equal(ev('untouchable', {}).canRequest, true);
    assert.equal(ev('untouchable', { traits: ['Psyker'] }).canRequest, false);
    assert.equal(ev('untouchable', { flagList: [{ id: 'psyker' }] }).canRequest, false);
    const p = rules.plan(rules.defOf('untouchable'), snap(), {}, null);
    assert.equal(p.items[0].label, 'Resistance (Psychic Powers)');
    assert.deepEqual([rules.untouchableFellowship(31), rules.untouchableFellowship(30), rules.untouchableFellowship(1)], [16, 15, 1]);
    assert.ok(p.manual.some((m) => /counts as 1/.test(m)), 'the Psyniscience rule is a note');
    assert.ok(p.manual.some((m) => /NOT immune to Corruption/.test(m)));
    assert.ok(p.derived.length === 1);
});

test('Inquisitor: Influence 74 fails, 75 passes; the Forbidden Lore choice is needed; the GM line is not automatic', () => {
    const low = ev('inquisitor', { totals: { influence: 74 } }, { forbiddenLore: 'The Warp' });
    assert.equal(status(low, 'influence'), 'unmet');
    assert.equal(low.canRequest, false);
    assert.equal(ev('inquisitor', { totals: { influence: 75 } }, { forbiddenLore: 'The Warp' }).canRequest, true);
    assert.equal(status(ev('inquisitor', {}, {}), 'choice'), 'unmet');
    assert.equal(ev('inquisitor', {}, {}).canStart, true, 'the choice is asked when the request starts');
    assert.equal(status(ev('inquisitor', {}, { forbiddenLore: 'x' }), 'narrative'), 'gm');
});

test('Inquisitor: grants Peer (Inquisition), the chosen speciality and Leadership; duplicates are skipped', () => {
    const p = rules.plan(rules.defOf('inquisitor'), snap(), { forbiddenLore: 'The Warp' }, null);
    assert.deepEqual(p.items.map((i) => i.label), ['Peer (Inquisition)', 'Leadership']);
    assert.deepEqual([p.skill.key, p.skill.isNew, p.skill.rank], ['theWarp', true, 1]);
    const have = rules.plan(rules.defOf('inquisitor'), snap({ talents: ['Peer (Inquisition)'], aptitudes: ['Leadership'], forbiddenLore: { theWarp: { label: 'The Warp', taken: true, advance: 2 } } }), { forbiddenLore: 'The Warp' }, null);
    assert.deepEqual(have.items, []);
    assert.equal(have.skill, null);
    assert.equal(have.skipped.length, 3);
    const raise = rules.plan(rules.defOf('inquisitor'), snap({ forbiddenLore: { theWarp: { label: 'The Warp', taken: true, advance: 0 } } }), { forbiddenLore: 'The Warp' }, null);
    assert.deepEqual([raise.skill.isNew, raise.skill.rank], [false, 1]);
});

test('XP: not enough XP blocks, exactly enough passes', () => {
    assert.equal(ev('psyker', { xpAvailable: 299 }).canRequest, false);
    assert.equal(ev('psyker', { xpAvailable: 300 }).canRequest, true);
});

test('expansion advances are listed but not bought here', () => {
    assert.equal(rules.defOf('astropath').available, false);
    assert.equal(rules.defOf('sister-of-battle').available, false);
});

test('the aptitude lock lets an Elite Advance grant through', () => {
    assert.equal(lock.isCreatorGranted({ flags: { 'dark-heresy-2nd': { eliteGranted: true } } }), true);
    assert.equal(lock.isCreatorGranted({ flags: {} }), false);
});

/* ---------- manager ---------- */

const resolve = async () => null;
function acolyte({ xp = 1000, willpower = 40, influence = 75, rating = 0 } = {}) {
    const a = makeActor({ total: xp });
    a.system.characteristics.willpower.total = willpower;
    a.system.characteristics.influence.total = influence;
    a.system.bio = { background: 'Adept', elite: '' };
    a.system.psy = { rating };
    a.system.corruption = 0;
    a.system.skills.forbiddenLore = { label: 'Forbidden Lore', specialities: {} };
    a.isOwner = true;
    a.name = 'Test';
    return a;
}
const asUser = (isGM, id = 'u1') => Object.assign(game.user, { isGM, id, name: isGM ? 'GM' : 'Player' });

test('a request stores the request, spends nothing and changes nothing', async () => {
    const a = acolyte();
    asUser(false);
    const r = await mgr.requestElite(a, 'psyker', {}, 'please');
    assert.equal(r.ok, true);
    assert.deepEqual([a.system.experience.used, a.items.length, a.system.psy.rating], [0, 0, 0]);
    const list = mgr.requestsOf(a);
    assert.deepEqual([list.length, list[0].status, list[0].userId, list[0].cost, list[0].advance], [1, 'pending', 'u1', 300, 'psyker']);
    // a second request for the same advance is refused
    await mgr.requestElite(a, 'psyker');
    assert.equal(mgr.requestsOf(a).length, 1);
});

test('a user who does not own the character may not ask; unmet prerequisites are refused', async () => {
    const a = acolyte();
    a.isOwner = false;
    asUser(false);
    await mgr.requestElite(a, 'psyker');
    assert.equal(mgr.requestsOf(a).length, 0);
    const b = acolyte({ willpower: 30 });
    await mgr.requestElite(b, 'psyker');
    assert.equal(mgr.requestsOf(b).length, 0);
});

test('only a GM approves: a player approval does nothing', async () => {
    const a = acolyte();
    asUser(false);
    await mgr.requestElite(a, 'untouchable');
    const id = mgr.requestsOf(a)[0].id;
    const res = await mgr.approveElite(a, id, { resolve });
    assert.equal(res.ok, false);
    assert.deepEqual([a.system.experience.used, a.items.length, mgr.requestsOf(a)[0].status], [0, 0, 'pending']);
});

test('approval: Untouchable costs 300 once, grants the talent, logs and records the advance', async () => {
    const a = acolyte();
    asUser(false);
    await mgr.requestElite(a, 'untouchable');
    const id = mgr.requestsOf(a)[0].id;
    asUser(true, 'gm1');
    const res = await mgr.approveElite(a, id, { resolve });
    assert.equal(res.ok, true);
    assert.equal(a.system.experience.used, 300);
    assert.deepEqual(a.items.map((i) => i.name), ['Resistance (Psychic Powers)']);
    assert.equal(a.items[0].system.cost, 0);
    assert.equal(a.items[0].flags['dark-heresy-2nd'].eliteGranted, true);
    const log = a.getFlag('dark-heresy-2nd', 'xpLog');
    assert.deepEqual([log.length, log[0].cost, log[0].gm, log[0].elite], [1, 300, 'GM', 'untouchable']);
    assert.deepEqual(mgr.owned(a).map((x) => x.id), ['untouchable']);
    assert.deepEqual([mgr.requestsOf(a)[0].status, mgr.requestsOf(a)[0].decidedBy], ['approved', 'GM']);
});

test('double approval and repeated messages: one cost, one set of benefits', async () => {
    const a = acolyte();
    asUser(false);
    await mgr.requestElite(a, 'untouchable');
    const id = mgr.requestsOf(a)[0].id;
    asUser(true, 'gm1');
    const results = await Promise.all([mgr.approveElite(a, id, { resolve }), mgr.approveElite(a, id, { resolve })]);
    await mgr.approveElite(a, id, { resolve });
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal(a.system.experience.used, 300);
    assert.equal(a.items.length, 1);
    assert.equal(mgr.owned(a).length, 1);
});

test('Psyker approval: unsanctioned rolls corruption once, rating 1, trait and aptitude; the roll is stored', async () => {
    const a = acolyte();
    asUser(false);
    await mgr.requestElite(a, 'psyker');
    asUser(true, 'gm1');
    nextRoll = 8;
    const id = mgr.requestsOf(a)[0].id;
    await mgr.approveElite(a, id, { resolve });
    assert.deepEqual([a.system.experience.used, a.system.psy.rating, a.system.corruption], [300, 1, 8]);
    assert.deepEqual(a.items.map((i) => i.type).sort(), ['aptitude', 'trait']);
    assert.equal(mgr.requestsOf(a)[0].result.corruptionRoll.total, 8);
    assert.equal(a.getFlag('dark-heresy-2nd', 'xpLog')[0].corruptionRoll.total, 8);
});

test('Psyker approval: Sanctioned gets rating 2 and no corruption', async () => {
    const a = acolyte();
    a.items.push({ id: 'sanc', type: 'trait', name: 'Sanctioned' });
    asUser(true, 'gm1');
    const res = await mgr.grantElite(a, 'psyker', {}, { resolve });
    assert.equal(res.ok, true);
    assert.deepEqual([a.system.psy.rating, a.system.corruption, a.system.experience.used], [2, 0, 300]);
});

test('approval checks again: XP spent in the meantime blocks it, the request stays pending', async () => {
    const a = acolyte({ xp: 400 });
    asUser(false);
    await mgr.requestElite(a, 'psyker');
    a.system.experience.used = 200; // spent elsewhere meanwhile
    asUser(true, 'gm1');
    const id = mgr.requestsOf(a)[0].id;
    const res = await mgr.approveElite(a, id, { resolve });
    assert.equal(res.ok, false);
    assert.deepEqual([a.system.experience.used, a.items.length, mgr.requestsOf(a)[0].status], [200, 0, 'pending']);
});

test('approval checks again: a value that dropped meanwhile blocks it', async () => {
    const a = acolyte();
    asUser(false);
    await mgr.requestElite(a, 'psyker');
    a.system.characteristics.willpower.total = 35;
    asUser(true, 'gm1');
    const res = await mgr.approveElite(a, mgr.requestsOf(a)[0].id, { resolve });
    assert.equal(res.ok, false);
    assert.equal(a.system.experience.used, 0);
});

test('decline: nothing is spent, the request is closed; only a GM declines', async () => {
    const a = acolyte();
    asUser(false);
    await mgr.requestElite(a, 'untouchable');
    const id = mgr.requestsOf(a)[0].id;
    await mgr.declineElite(a, id, 'no');
    assert.equal(mgr.requestsOf(a)[0].status, 'pending');
    asUser(true, 'gm1');
    await mgr.declineElite(a, id, 'not now');
    assert.deepEqual([mgr.requestsOf(a)[0].status, mgr.requestsOf(a)[0].reason, a.system.experience.used], ['declined', 'not now', 0]);
});

test('Inquisitor: the choice becomes a new speciality at rank 1, Peer and Leadership are granted, 1000 XP', async () => {
    const a = acolyte({ xp: 1500 });
    asUser(true, 'gm1');
    const res = await mgr.grantElite(a, 'inquisitor', { forbiddenLore: 'Xenos Cults' }, { resolve });
    assert.equal(res.ok, true);
    assert.equal(a.system.experience.used, 1000);
    assert.deepEqual(a.items.map((i) => i.name).sort(), ['Leadership', 'Peer (Inquisition)']);
    const spec = a.system.skills.forbiddenLore.specialities.xenosCults;
    assert.deepEqual([spec.label, spec.advance, spec.taken], ['Xenos Cults', 1, true]);
});

test('Inquisitor with Influence 74 can not be granted', async () => {
    const a = acolyte({ xp: 1500, influence: 74 });
    asUser(true, 'gm1');
    const res = await mgr.grantElite(a, 'inquisitor', { forbiddenLore: 'The Warp' });
    assert.equal(res.ok, false);
    assert.equal(a.system.experience.used, 0);
});

test('a failure leaves nothing half-finished: created items are removed, the request stays pending, the roll is kept', async () => {
    const a = acolyte();
    asUser(true, 'gm1');
    nextRoll = 6;
    const original = a.update.bind(a);
    let fail = true;
    a.update = async (d) => {
        if (fail && d['system.experience.used'] !== undefined) throw new Error('boom');
        return original(d);
    };
    asUser(true, 'gm1');
    await mgr.requestElite(a, 'psyker');
    const id = mgr.requestsOf(a)[0].id;
    const res = await mgr.approveElite(a, id, { resolve });
    assert.equal(res.ok, false);
    assert.deepEqual([a.items.length, a.system.experience.used, mgr.requestsOf(a)[0].status], [0, 0, 'pending']);
    assert.equal(mgr.requestsOf(a)[0].result.corruptionRoll.total, 6);
    // a retry reuses the stored roll
    fail = false;
    nextRoll = 10;
    const again = await mgr.approveElite(a, id, { resolve });
    assert.equal(again.ok, true);
    assert.equal(a.system.corruption, 6, 'the stored roll, not a new one');
});

test('an existing character: the old bio.elite text counts as owned, an existing Psyker trait is a conflict (nothing doubled)', async () => {
    const a = acolyte();
    a.system.bio.elite = 'Psyker';
    asUser(true, 'gm1');
    const res = await mgr.grantElite(a, 'psyker', {}, { resolve });
    assert.equal(res.ok, false);
    const b = acolyte({ rating: 2 });
    b.items.push({ id: 't', type: 'trait', name: 'Psyker' });
    const r2 = await mgr.grantElite(b, 'psyker');
    assert.equal(r2.ok, false);
    assert.deepEqual([b.system.psy.rating, b.system.experience.used], [2, 0]);
});

test('Untouchable cannot be granted to a character with the Psyker trait', async () => {
    const a = acolyte();
    a.items.push({ id: 't', type: 'trait', name: 'Psyker' });
    asUser(true, 'gm1');
    assert.equal((await mgr.grantElite(a, 'untouchable')).ok, false);
});

test('the view lists every advance with its checks; the request button follows the rules', () => {
    const a = acolyte({ willpower: 30 });
    asUser(false);
    const view = mgr.eliteView(a, game.user);
    assert.equal(view.length, 5);
    const psyker = view.find((v) => v.id === 'psyker');
    assert.equal(psyker.canRequest, false);
    assert.equal(psyker.lines.find((l) => l.id === 'willpower').status, 'unmet');
    assert.equal(view.find((v) => v.id === 'untouchable').canRequest, true);
    assert.equal(view.find((v) => v.id === 'untouchable').canGrant, false, 'only a GM grants');
    assert.equal(view.find((v) => v.id === 'astropath').available, false);
});
