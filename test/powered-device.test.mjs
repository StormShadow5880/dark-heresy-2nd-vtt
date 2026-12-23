import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../src/module/rules/powered-device.mjs';

const lamp = D.deviceSpec('Stablight');
const reb = D.deviceSpec('Rebreather');
const H = 3600;

test('the four kinds of equipment are known by name, also the combined entry of the lights', () => {
    assert.equal(D.deviceSpec('Glow-globe/stab light').capacity, 5 * H);
    assert.equal(D.deviceSpec(' glow-globe ').kind, 'light');
    assert.equal(D.deviceSpec('Rebreather').capacity, H);
    assert.equal(D.deviceSpec('Signal Jammer').capacity, 2 * H);
    assert.equal(D.deviceSpec('Stummer').capacity, 20 * 60);
    assert.equal(D.deviceSpec('Lasgun'), null);
});

test('remaining time follows the world time; a jump, a pause (no change of time) and a clock set back are consistent', () => {
    const on = D.switchOn(lamp, D.blank(), 1000).state;
    assert.equal(D.remainingAt(lamp, on, 1000 + 2 * H), 3 * H);
    assert.equal(D.remainingAt(lamp, on, 1000), 5 * H, 'time standing still costs nothing');
    assert.equal(D.remainingAt(lamp, on, 500), 5 * H, 'a clock set back gives nothing back and costs nothing');
    assert.equal(D.statusAt(lamp, on, 1000 + 5 * H), 'empty');
    assert.equal(D.statusAt(lamp, on, 1000 + 99 * H), 'empty', 'a long jump never goes below zero');
});

test('59 and 60 minutes of the rebreather: still air, then empty', () => {
    const on = D.switchOn(reb, D.blank(), 0).state;
    assert.equal(D.statusAt(reb, on, 59 * 60), 'on');
    assert.equal(D.remainingAt(reb, on, 59 * 60), 60);
    assert.equal(D.statusAt(reb, on, 60 * 60), 'empty');
    assert.equal(D.settle(reb, on, 60 * 60).on, false);
});

test('switch off keeps the used time; switching on an empty device is refused; a second switch is refused (double click)', () => {
    const on = D.switchOn(lamp, D.blank(), 0).state;
    assert.equal(D.switchOn(lamp, on, 10).reason, 'already');
    const off = D.switchOff(lamp, on, 2 * H).state;
    assert.deepEqual([off.on, off.used], [false, 2 * H]);
    assert.equal(D.switchOff(lamp, off, 2 * H).reason, 'already');
    const dry = D.settle(lamp, D.switchOn(lamp, D.blank(), 0).state, 5 * H + 60);
    assert.equal(D.switchOn(lamp, dry, 5 * H + 60).reason, 'empty');
});

test('lights: after two hours without use they are full again; shorter rests are not; charging fills at once', () => {
    const used = D.switchOff(lamp, D.switchOn(lamp, D.blank(), 0).state, 3 * H).state;
    assert.equal(D.remainingAt(lamp, D.settle(lamp, used, 3 * H + 119 * 60), 3 * H + 119 * 60), 2 * H);
    assert.equal(D.remainingAt(lamp, D.settle(lamp, used, 5 * H), 5 * H), 5 * H);
    const empty = D.settle(lamp, D.switchOn(lamp, D.blank(), 0).state, 6 * H);
    assert.equal(empty.idleSince, 5 * H, 'the rest starts when it ran dry');
    assert.equal(D.remainingAt(lamp, D.charge(lamp, empty, 6 * H).state, 6 * H), 5 * H);
    assert.equal(D.settle(D.deviceSpec('Stummer'), D.switchOff(D.deviceSpec('Stummer'), D.switchOn(D.deviceSpec('Stummer'), D.blank(), 0).state, 600).state, 99 * H).used, 600, 'no idle charge without a source value');
});

test('tank change: needs a reserve, uses exactly one, an empty reserve or a non-tank device costs nothing', () => {
    let s = D.settle(reb, D.switchOn(reb, D.blank(), 0).state, 2 * H);
    assert.equal(D.swapTank(reb, s, 2 * H).reason, 'reserve');
    s = D.addTank(reb, s, 2 * H).state;
    const swapped = D.swapTank(reb, s, 2 * H);
    assert.equal(swapped.ok, true);
    assert.deepEqual([swapped.state.tanks, D.remainingAt(reb, swapped.state, 2 * H)], [0, H]);
    assert.equal(D.swapTank(lamp, D.blank(), 0).reason, 'notank');
    const running = D.addTank(reb, D.switchOn(reb, D.blank(), 0).state, 30 * 60).state;
    const swapRun = D.swapTank(reb, running, 30 * 60).state;
    assert.deepEqual([swapRun.on, D.remainingAt(reb, swapRun, 30 * 60 + 10 * 60)], [true, 50 * 60], 'a running device keeps running on the fresh tank');
});

test('two instances never share state; broken stored state is repaired; text of durations', () => {
    const a = D.switchOn(lamp, D.blank(), 0).state;
    const b = D.blank();
    assert.equal(D.statusAt(lamp, a, 10), 'on');
    assert.equal(D.statusAt(lamp, b, 10), 'off');
    assert.deepEqual(D.normalize({ used: -5, tanks: 'x', on: 1 }), { on: true, since: 0, used: 0, idleSince: null, tanks: 0 });
    assert.deepEqual([D.durationText(0), D.durationText(30), D.durationText(35 * 60), D.durationText(4 * H + 12 * 60), D.durationText(2 * H)], ['0', '< 1 min', '35 min', '4 h 12 min', '2 h']);
});

test('void suit: 10 h of air, 3 h of rest in a normal atmosphere refill it, a canister costs 30 Solar and one reserve', () => {
    const suit = D.deviceSpec('Void Suit');
    assert.deepEqual([suit.capacity, suit.idleCharge, suit.tank.price], [10 * H, 3 * H, 30]);
    const on = D.switchOn(suit, D.blank(), 0).state;
    assert.equal(D.statusAt(suit, on, 10 * H - 1), 'on');
    assert.equal(D.statusAt(suit, on, 10 * H), 'empty');
    const off = D.switchOff(suit, on, 6 * H).state;
    assert.equal(D.remainingAt(suit, D.settle(suit, off, 6 * H + 3 * H), 6 * H + 3 * H), 10 * H);
    assert.equal(D.swapTank(suit, off, 6 * H).reason, 'reserve');
    assert.equal(D.viewAt(suit, off, 6 * H).canCharge, false);
});

test('grav chute: ten minutes of operation like the other devices', async () => {
    const { deviceSpec } = await import('../src/module/rules/powered-device.mjs');
    assert.equal(deviceSpec('Grav Chute').capacity, 600);
});
