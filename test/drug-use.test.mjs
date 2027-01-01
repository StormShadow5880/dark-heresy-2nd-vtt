import test from 'node:test';
import assert from 'node:assert/strict';
import { administration, afterUse, effectDuration, immediateEffects, isInhaler, parseDuration } from '../src/module/rules/drug-use.mjs';

test('only an Inhaler/Injector tool holds drugs', () => {
    assert.equal(isInhaler({ type: 'tool', name: 'Inhaler/Injector' }), true);
    assert.equal(isInhaler({ type: 'consumable', name: 'Auto-coagulant Injector' }), false);
    assert.equal(isInhaler({ type: 'tool', name: 'Lascutter' }), false);
});

test('the duration is read from the text', () => {
    assert.deepEqual(parseDuration('A dose of lasts 1d10 rounds, and'), { formula: '1d10', unit: 'rounds' });
    assert.deepEqual(parseDuration('for 2d10 minutes. When'), { formula: '2d10', unit: 'minutes' });
    assert.deepEqual(parseDuration('ignore Fatigued for the next hour'), null);
    assert.deepEqual(parseDuration('lasts 3 hours'), { formula: '3', unit: 'hours' });
    assert.equal(parseDuration('no time given'), null);
    assert.deepEqual(effectDuration(5, 'rounds'), { rounds: 5 });
    assert.deepEqual(effectDuration(3, 'minutes'), { seconds: 180 });
    assert.deepEqual(effectDuration(2, 'hours'), { seconds: 7200 });
});

test('the action: Half Action from an inhaler/injector, Full Action by hand, none for food', () => {
    assert.equal(administration({ type: 'drug', loadedIn: 'Inhaler/Injector' }).cost, 1);
    assert.equal(administration({ type: 'drug' }).cost, 2);
    assert.equal(administration({ type: 'consumable' }).cost, null);
});

test('immediate effects are only those the text states', () => {
    assert.deepEqual(immediateEffects('Recaf').map((e) => [e.type, e.value]), [['fatigue', -1]]);
    assert.deepEqual(immediateEffects('Adrenaline Shot')[0].condition, 'stunned');
    assert.deepEqual(immediateEffects('Hyper-coagulant')[0].condition, 'bleeding');
    assert.deepEqual(immediateEffects('Frenzon'), []);
});

test('one use takes one from the stack; the last one uses it up', () => {
    assert.deepEqual(afterUse(3), { left: 2, gone: false });
    assert.deepEqual(afterUse(1), { left: 0, gone: true });
});
