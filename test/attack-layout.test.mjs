import test from 'node:test';
import assert from 'node:assert/strict';
import { fitCount, fitTags, placeTwoWeapon, toggleTagDetail } from '../src/module/ui/attack-layout.mjs';
import { dualView, weaponSummary, weaponTags } from '../src/module/rules/attack-view.mjs';

test('fitCount: as many tags as fit in one row, room kept for +N, no tag cut', () => {
    const w = [80, 80, 80, 80];
    assert.equal(fitCount(w, 1000, 30), 4);              // all fit, no +N needed
    assert.equal(fitCount(w, 4 * 80 + 3 * 4, 30), 4);   // exactly full row, still no +N
    assert.equal(fitCount(w, 300, 30), 3);               // 3*80+2*4 = 248, +4+30 = 282 <= 300
    assert.equal(fitCount(w, 270, 30), 2);               // the third would leave no room for +N
    assert.equal(fitCount(w, 100, 30), 0);               // nothing fits next to +N: only +N
    assert.equal(fitCount([], 500, 30), 0);
    // never more than fits, for any width
    for (let a = 0; a < 500; a += 7) {
        const n = fitCount(w, a, 30);
        const used = n ? n * 80 + (n - 1) * 4 : 0;
        if (n < 4) assert.ok(used + (n ? 4 : 0) + 30 <= a || n === 0);
        else assert.ok(used <= a);
    }
});

// a small stand-in for the DOM: elements with hidden, widths and children
const el = (o = {}) => {
    const attrs = new Map(Object.entries(o.attrs ?? {}));
    const node = {
        hidden: false, textContent: o.text ?? '', title: '', parentNode: null, children: o.children ?? [], clientWidth: o.clientWidth ?? 0, w: o.w ?? 0,
        getBoundingClientRect() { return { width: this.w }; },
        setAttribute(k, v) { attrs.set(k, v); if (k === 'hidden') this.hiddenAttr = true; },
        removeAttribute(k) { attrs.delete(k); if (k === 'hidden') this.hiddenAttr = false; },
        hasAttribute(k) { return k === 'hidden' ? !!this.hiddenAttr : attrs.has(k); },
        getAttribute(k) { return attrs.get(k); },
        appendChild(c) { if (c.parentNode) c.parentNode.children = c.parentNode.children.filter((x) => x !== c); c.parentNode = this; this.children.push(c); },
        querySelector(sel) { return (this.map?.[sel] ?? [])[0] ?? null; },
        querySelectorAll(sel) { return this.map?.[sel] ?? []; },
        map: o.map,
    };
    node.children.forEach((c) => { c.parentNode = node; });
    return node;
};

test('fitTags: shows the tags that fit, +N for the rest with their names; hides +N when all fit', () => {
    globalThis.getComputedStyle = () => ({ columnGap: '4px' });
    const label = el();
    const more = el({ w: 30, map: { span: [label] } });
    more.querySelector = (sel) => (sel === 'span' ? label : null);
    const tags = ['Red-Dot', 'Custom Grip', 'Mono-Edge', 'Suspensor'].map((t) => el({ text: t, w: 80 }));
    const detail = el();
    const row = el({ clientWidth: 300, map: { '.dm-tag[data-tag]': tags, '.dm-tag--more': [more] } });
    const wrap = el({ map: { '.dm-tags__row': [row], '.dm-tags__detail': [detail] } });
    const root = el({ map: { '[data-tags]': [wrap] } });
    fitTags(root);
    assert.deepEqual(tags.map((t) => t.hidden), [false, false, false, true]);
    assert.equal(more.hidden, false);
    assert.equal(label.textContent, '1');
    assert.equal(more.title, 'Suspensor');
    row.clientWidth = 1000;
    fitTags(root);
    assert.deepEqual(tags.map((t) => t.hidden), [false, false, false, false]);
    assert.equal(more.hidden, true);
    // a narrower window shows fewer, one step at a time
    row.clientWidth = 180;
    fitTags(root);
    assert.deepEqual(tags.map((t) => t.hidden), [false, true, true, true]);
    assert.equal(label.textContent, '3');
});

test('the +N detail list opens and closes (aria-expanded follows)', () => {
    const detail = el(); detail.setAttribute('hidden', '');
    const more = el();
    const wrap = el({ map: { '.dm-tags__detail': [detail], '.dm-tag--more': [more] } });
    const root = el({ map: { '[data-tags]': [wrap] } });
    assert.equal(toggleTagDetail(root), true);
    assert.equal(more.getAttribute('aria-expanded'), 'true');
    assert.equal(toggleTagDetail(root), false);
    assert.equal(more.getAttribute('aria-expanded'), 'false');
    assert.equal(toggleTagDetail(root, true), true);
});

test('the two-weapon block is moved to its slot, not copied (one set of fields)', () => {
    const slot = el();
    const block = el();
    const old = el({ children: [block] });
    const root = el({ map: { '.dm-twoweapon-slot': [slot], '.dh-twoweapon': [block] } });
    assert.equal(placeTwoWeapon(root), true);
    assert.equal(block.parentNode, slot);
    assert.deepEqual(old.children, []);
    assert.equal(slot.children.length, 1);
    assert.equal(placeTwoWeapon(root), false);      // a second call changes nothing
    assert.equal(placeTwoWeapon(el()), false);      // classic view: no slot, nothing moves
});

test('weaponTags keeps all tags for the fitting, in order', () => {
    const t = weaponTags([{ name: 'A', isWeaponModification: true }, { name: 'B', isAttackSpecial: true }, { name: 'C', type: 'weaponModification' }]);
    assert.deepEqual(t.all.map((x) => [x.name, x.kind]), [['A', 'mod'], ['B', 'special'], ['C', 'mod']]);
});

test('dual view: only when the rules offer a second weapon; the second card shows what the plan holds, nothing is calculated', () => {
    assert.deepEqual(dualView({ options: [] }), { available: false, on: false, second: null });
    const options = [{ id: 'w3' }];
    const off = dualView({ options, choice: { enabled: false } });
    assert.deepEqual([off.available, off.on, off.second], [true, false, null]);
    const item = { id: 'w3', name: 'Laspistol', img: 'x.png', isRanged: true, usesAmmo: true, system: { damage: '1d10+2', damageType: 'Energy', penetration: 3, clip: { value: 18, max: 30 } } };
    const on = dualView({ options, choice: { enabled: true, weaponId: 'w3', action: 'Swift Attack' }, plan: { allowed: true, penalty: -20, penaltyFrom: 'Two-Weapon Attack' }, lookup: () => item });
    assert.equal(on.on, true);
    assert.deepEqual(on.second, { id: 'w3', name: 'Laspistol', img: 'x.png', damage: '1d10+2', damageType: 'Energy', penetration: 3, isRanged: true, magazine: '18 / 30', action: 'Swift Attack', penalty: -20, penaltyFrom: 'Two-Weapon Attack', problem: '' });
    const blocked = dualView({ options, choice: { enabled: true, weaponId: 'w3' }, plan: { allowed: false, reasons: ['needs Two-Weapon Wielder'] }, lookup: () => item });
    assert.equal(blocked.second.penalty, null);
    assert.equal(blocked.second.problem, 'needs Two-Weapon Wielder');
    assert.equal(weaponSummary(null), null);
    assert.equal(weaponSummary({ name: 'Sword', system: { damage: '1d10' } }).magazine, '');
});

test('the dual switch keeps its fields once: the template has one block of twoWeaponChoice fields, and the compact card holds none', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../src/templates/prompt/weapon-roll-prompt.hbs', import.meta.url), 'utf8');
    assert.equal((src.match(/name="twoWeaponChoice\./g) ?? []).length, 3);
    const card = src.slice(src.indexOf('dm-card dm-card--off'), src.indexOf('<div class="dh-field__wrapper">', src.indexOf('dm-card dm-card--off')));
    assert.ok(!/<(input|select)\b/.test(card));
});
