import test from 'node:test';
import assert from 'node:assert/strict';
import { TRADABLE_TYPES, buildEntry, catalogIssues, classify, facets, isBuyable, isTradable, searchCatalog } from '../src/module/rules/market/catalog.mjs';
import { TRADE_TAGS } from '../src/module/rules/market/worlds.mjs';

const raw = (name, type, system = {}) => ({ uuid: `Compendium.dark-heresy-2nd.x.Item.${name}`, name, type, system: { price: 100, availability: 'Average', craftsmanship: 'Common', ...system } });

test('tradable types', () => {
    assert.ok(isTradable('weapon') && isTradable('forceField'));
    assert.ok(!isTradable('talent') && !isTradable('trait') && !isTradable('psychicPower'));
    assert.ok(isTradable('armourModification'));
    assert.equal(TRADABLE_TYPES.length, 11);
});

test('classification: item tags win; only known tags; automatic by type and name', () => {
    assert.deepEqual(classify({ type: 'tool', name: 'X', itemTags: ['luxury', 'bogus'] }), [{ tag: 'luxury', source: 'item' }]);
    assert.deepEqual(classify({ type: 'tool', name: 'X', itemTags: [] }), []); // an empty list is a decision: no tags
    const tags = (type, name) => classify({ type, name }).map((t) => t.tag);
    assert.ok(tags('cybernetic', 'Mechadendrite').includes('augmentation'));
    assert.ok(tags('ammunition', 'Las Cell').includes('massProducedGoods'));
    assert.ok(tags('tool', 'Respirator').includes('respiratoryProtection'));
    assert.ok(tags('tool', 'Data-Slate').includes('dataSlates'));
    assert.ok(tags('consumable', 'Ration').includes('food'));
    assert.ok(tags('drug', 'Stimm').includes('medicine'));
    assert.ok(tags('tool', 'Hammer').includes('simpleTools') && !tags('tool', 'Hammer').includes('industrialEquipment'));
    assert.deepEqual(tags('weapon', 'Lasgun'), []);
    for (const t of ['tool', 'gear', 'drug', 'consumable', 'cybernetic', 'forceField', 'weaponModification'])
        for (const n of ['Aquila Icon', 'Servo-Skull', 'Amasec', 'Rebreather', 'Alien Relic']) for (const x of tags(t, n)) assert.ok(TRADE_TAGS.includes(x), x);
});

test('entry: price, tier by the conversion, craftsmanship variant, issues', () => {
    const e = buildEntry(raw('Lasgun', 'weapon', { class: 'basic', availability: 'Scarce', craftsmanship: 'Good' }));
    assert.deepEqual([e.price, e.baseTier, e.variant, e.subcategory, e.category], [100, 'scarce', 'good', 'basic', 'weapon']);
    assert.deepEqual(e.issues, ['no-tags']);
    assert.ok(isBuyable(e));
    const bad = buildEntry(raw('Odd', 'gear', { price: 0, availability: 'Strange' }));
    assert.deepEqual(bad.issues, ['no-price', 'no-availability']); // gear gets tag tools
    assert.ok(!isBuyable(bad));
    assert.equal(buildEntry(raw('Odd', 'weapon', { availability: 'Strange' }), { explicitTier: 'rare' }).baseTier, 'rare');
});

test('search: text, category, tag, tier, price, buyable, sort, paging', () => {
    const list = [
        buildEntry(raw('Lasgun', 'weapon', { class: 'basic', price: 800 })),
        buildEntry(raw('Bolter', 'weapon', { class: 'basic', price: 5000, availability: 'Rare' })),
        buildEntry(raw('Respirator', 'tool', { price: 50, availability: 'Common' })),
        buildEntry(raw('Free Thing', 'tool', { price: 0 })),
    ];
    const names = (f, o) => searchCatalog(list, f, o).rows.map((e) => e.name);
    assert.deepEqual(names({}), ['Bolter', 'Free Thing', 'Lasgun', 'Respirator']);
    assert.deepEqual(names({ text: 'las' }), ['Lasgun']);
    assert.deepEqual(names({ category: 'tool', buyableOnly: true }), ['Respirator']);
    assert.deepEqual(names({ tag: 'respiratoryProtection' }), ['Respirator']);
    assert.deepEqual(names({ tier: 'rare' }), ['Bolter']);
    assert.deepEqual(names({ minPrice: 100, maxPrice: 1000 }), ['Lasgun']);
    assert.deepEqual(names({}, { sort: 'priceDesc' }).slice(0, 2), ['Bolter', 'Lasgun']);
    assert.deepEqual(names({ ids: new Set([list[2].key]) }), ['Respirator']);
    const p = searchCatalog(list, {}, { perPage: 3, page: 9 });
    assert.deepEqual([p.page, p.pages, p.total, p.rows.length], [2, 2, 4, 1]);
    assert.equal(searchCatalog([], {}).pages, 1);
});

test('facets and issues', () => {
    const list = [buildEntry(raw('Respirator', 'tool')), buildEntry(raw('Lasgun', 'weapon', { price: 0 }))];
    assert.deepEqual(facets(list).categories, ['tool', 'weapon']);
    assert.ok(facets(list).tags.includes('respiratoryProtection'));
    const i = catalogIssues(list);
    assert.deepEqual([i.total, i.noPrice.length, i.noTags.length], [2, 1, 1]);
});
