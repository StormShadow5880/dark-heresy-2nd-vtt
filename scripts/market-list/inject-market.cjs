/**
 * The market data of the approved list (src/data/market-list.json) put into a compendium item at build time (used by gulpfile.js, tested in
 * test/market-phase2.test.mjs). A value that already stands in the pack source of the item (a manual assignment) always wins over the list, so a
 * rebuild never loses a manual assignment. The list never changes the DH2 availability or the price of the item: the stage is written (as
 * `flags.dark-heresy-2nd.market.availability`) only when the list differs from the DH2 value.
 */
const STAGE_DH2 = { ubiquitous: 'ubiquitous', abundant: 'abundant', plentiful: 'plentiful', common: 'common', average: 'average', scarce: 'scarce', rare: 'rare', veryRare: 'very rare', extremelyRare: 'extremely rare', nearUnique: 'near unique', unique: 'unique' };

/** @returns {{ doc, stageDiffers }} the same document, changed in place */
function injectMarket(doc, listed, systemId = 'dark-heresy-2nd') {
  const flags = (doc.flags ??= {});
  const market = ((flags[systemId] ??= {}).market ??= {});
  if (!Array.isArray(market.tags)) market.tags = [...(listed.tags ?? [])];
  if (listed.access === 'gm' && market.access === undefined) market.access = 'gm';
  if (listed.access === 'none' && market.tradable === undefined) market.tradable = false;
  const stageDiffers = !!listed.stage && STAGE_DH2[listed.stage] !== String(doc.system?.availability ?? '').trim().toLowerCase();
  if (stageDiffers && market.availability === undefined) market.availability = listed.stage;
  return { doc, stageDiffers };
}

module.exports = { injectMarket, STAGE_DH2 };
