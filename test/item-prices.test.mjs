import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import yaml from 'js-yaml';

const prices = yaml.load(readFileSync(new URL('../src/data/item-prices.yml', import.meta.url), 'utf8'));
const packItems = (pack) => readdirSync(new URL(`../src/packs/${pack}/`, import.meta.url))
    .filter((f) => f.endsWith('.yml') && f !== 'mrg.yml') // the MRG goods carry their own prices
    .flatMap((f) => yaml.loadAll(readFileSync(new URL(`../src/packs/${pack}/${f}`, import.meta.url), 'utf8')).filter(Boolean))
    .filter((d) => d.name && d.type);

test('every price is a whole number of Solar, not negative', () => {
    for (const [pack, items] of Object.entries(prices)) {
        for (const [name, entry] of Object.entries(items)) assert.ok(Number.isInteger(entry.price) && entry.price >= 0, `${pack}/${name}`);
    }
});

test('every price belongs to an item of its pack, and every priced pack item has one', () => {
    for (const [pack, items] of Object.entries(prices)) {
        const names = new Set(packItems(pack).map((d) => d.name));
        for (const name of Object.keys(items)) assert.ok(names.has(name), `${pack}/${name} is not in the pack`);
        for (const name of names) assert.ok(items[name], `${pack}/${name} has no price`);
    }
});

test('the item data model has a price', () => {
    const t = JSON.parse(readFileSync(new URL('../src/template.json', import.meta.url), 'utf8'));
    assert.equal(t.Item.templates.physicalItem.price, 0);
});
