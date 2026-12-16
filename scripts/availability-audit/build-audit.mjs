/**
 * Availability audit, Phase 1: reads the compendium sources and the price list (READ ONLY), applies the hand-written assessments and writes
 *   docs/availability-audit/dark-maledictum-availability-audit.json
 * Run:  node scripts/availability-audit/build-audit.mjs      (needs js-yaml: npm install)
 * It never writes to src/. The workbook is built from the JSON by build-audit-xlsx.py.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import yaml from 'js-yaml';
import { TRADABLE_TYPES, classify } from '../../src/module/rules/market/catalog.mjs';
import { baseTierOf } from '../../src/module/rules/market/availability.mjs';
import { BOOKS } from '../../src/module/rules/sources.mjs';
import { SCALE, byEnglish, byIndex, PROFILES, PROFILE_DE, chanceOf, TIER_OF_INDEX, TIER_DE, AMMO_FOR_WEAPON_INDEX } from './scale.mjs';
import { ASSESSMENTS, DUPLICATE_GROUPS, TOOL_SUBCATEGORY, TAG_FIXES } from './assessments.mjs';

const SYSTEM_ID = 'dark-heresy-2nd';
const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('docs/availability-audit/', ROOT);
const CONFIDENCE_DE = { high: 'Hoch', medium: 'Mittel', low: 'Niedrig' };

/** Same algorithm as gulpfile.js compilePacks(): the _id of every pack document is derived from folder, name and running counter */
const stableId = (pack, name, index) => createHash('sha1').update(`${pack}:${name}:${index}`).digest('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);

// ------------------------------------------------------------------------------------------------ prices
const prices = yaml.load(readFileSync(new URL('src/data/item-prices.yml', ROOT), 'utf8')) ?? {};

// ------------------------------------------------------------------------------------------------ read the packs
const raw = []; // every tradable document, with its id, in pack order
const otherItems = {}; // not tradable: counts per type
for (const folder of readdirSync(new URL('src/packs/', ROOT)).sort()) {
    const seen = new Set();
    let counter = 0;
    for (const file of readdirSync(new URL(`src/packs/${folder}/`, ROOT)).filter((f) => f.endsWith('.yml')).sort()) {
        for (const doc of yaml.loadAll(readFileSync(new URL(`src/packs/${folder}/${file}`, ROOT), 'utf8')).filter(Boolean)) {
            let id = doc._id ?? stableId(folder, doc.name, counter);
            while (seen.has(id)) id = stableId(folder, doc.name, ++counter);
            seen.add(id);
            counter++;
            const sys = doc.data ?? doc.system ?? {};
            if (TRADABLE_TYPES.includes(doc.type)) raw.push({ pack: folder, file, doc, sys, id });
            else if (doc.type) otherItems[doc.type] = (otherItems[doc.type] ?? 0) + 1;
        }
    }
}

// ------------------------------------------------------------------------------------------------ helpers
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const nameCount = {};
for (const r of raw) nameCount[`${r.pack}:${r.doc.name}`] = (nameCount[`${r.pack}:${r.doc.name}`] ?? 0) + 1;
const occurrence = {};

function originOf(sys, priceStatus) {
    const src = String(sys.source ?? '').trim();
    let m;
    if ((m = /^DH2\s*-\s*(\d+)$/i.exec(src))) return { origin: 'DH2', book: 'Dark Heresy 2 Grundregelwerk', page: Number(m[1]), evidence: 'Quelle im Datensatz' };
    if ((m = /^PG\s+(\d+)\s+([A-Z]{2})$/i.exec(src))) return { origin: 'DH2', book: BOOKS[m[2].toUpperCase()]?.name ?? m[2], page: Number(m[1]), evidence: 'Quelle im Datensatz (Erweiterung)' };
    if (/^Core Rulebook/i.test(src)) return { origin: 'DH2', book: 'Dark Heresy 2 Grundregelwerk', page: null, evidence: 'Quelle im Datensatz (ohne Seite)' };
    if (/^Generated/i.test(src)) return { origin: 'DM', book: 'Eigene Dark-Maledictum-Ableitung', page: null, evidence: 'Aus den Waffendaten erzeugt (build-standard-ammo.mjs)' };
    if (/^IM-Tabellenpreis/.test(priceStatus ?? '')) return { origin: 'IM', book: 'Imperium Maledictum (Preistabelle)', page: null, evidence: 'Nur über den Preis belegt: Preisstatus „IM-Tabellenpreis“; Herkunft des Gegenstands sonst nicht belegt' };
    return { origin: 'UNKNOWN', book: null, page: null, evidence: 'Kein Quellenfeld und kein Preisbeleg' };
}

const mainCategory = (r) => {
    const t = r.doc.type;
    const cls = String(r.sys.class ?? '');
    if (t === 'weapon') return /melee/i.test(cls) ? 'Nahkampfwaffen' : /thrown/i.test(cls) || /explosives|grenades/i.test(String(r.sys.type ?? '')) ? 'Wurfwaffen und Sprengmittel' : 'Fernkampfwaffen';
    if (t === 'armour') return /force field/i.test(String(r.sys.type ?? '')) ? 'Kraftfelder' : 'Rüstungen';
    if (t === 'ammunition') return 'Munition';
    if (t === 'weaponModification') return 'Waffenmodifikationen';
    if (t === 'cybernetic') return 'Augmetik und Cybernetik';
    if (t === 'drug') return 'Medikamente und Drogen';
    if (t === 'consumable') return 'Verbrauchsgüter';
    if (t === 'tool' || t === 'gear') return 'Ausrüstung';
    if (t === 'forceField') return 'Kraftfelder';
    return 'Sonstiges';
};
const subCategory = (r, main) => {
    if (main === 'Ausrüstung') {
        for (const [label, names] of Object.entries(TOOL_SUBCATEGORY)) if (names.includes(r.doc.name)) return label;
        return 'Nicht zugeordnet';
    }
    if (main === 'Munition') return r.doc.name.startsWith('Standard Ammunition') ? 'Standardmunition (erzeugt)' : 'Spezialmunition';
    if (main === 'Rüstungen' || main === 'Kraftfelder') return String(r.sys.type ?? '') || null;
    if (main.endsWith('waffen') || main.startsWith('Wurf')) return [r.sys.class, r.sys.type].filter(Boolean).join(' · ') || null;
    return null;
};

// ------------------------------------------------------------------------------------------------ build the records
const records = raw.map((r) => {
    const { doc, sys, pack, id } = r;
    const base = `${pack}:${doc.name}`;
    occurrence[base] = (occurrence[base] ?? 0) + 1;
    const dup = nameCount[base] > 1;
    const key = dup ? `${base}#${occurrence[base]}` : base;
    const priceRow = prices[pack]?.[doc.name] ?? null;
    const price = Number(priceRow?.price ?? sys.price ?? 0) || 0;
    const o = originOf(sys, priceRow?.status);
    const cur = String(sys.availability ?? '').trim();
    const curStage = byEnglish(cur);
    const main = mainCategory(r);
    const rec = {
        itemId: `${pack}/${slug(doc.name)}${dup ? `-${occurrence[base]}` : ''}`,
        key,
        itemUuid: `Compendium.${SYSTEM_ID}.${pack}.Item.${id}`,
        compendium: pack,
        name: doc.name,
        nameDe: null,
        type: doc.type,
        category: main,
        subcategory: subCategory(r, main),
        origin: o.origin,
        originEvidence: o.evidence,
        source: o.book ? (o.page ? `${o.book}, S. ${o.page}` : o.book) : null,
        sourceRaw: sys.source ?? null,
        price,
        priceStatus: priceRow?.status ?? null,
        originalDh2Availability: o.origin === 'DH2' && curStage ? cur : null,
        originalImAvailability: null,
        currentAvailability: cur || null,
        currentIndex: curStage?.index ?? null,
        currentManufactorumTier: baseTierOf(cur),
        currentManufactorumTierDe: TIER_DE[baseTierOf(cur)] ?? null,
        tagsCurrent: classify({ type: doc.type, name: doc.name }).map((t) => t.tag),
    };
    return rec;
});

const byKey = new Map(records.map((r) => [r.key, r]));
const flagsOf = new Map(records.map((r) => [r.key, []]));
const flag = (key, text) => flagsOf.get(key)?.push(String(text).replace(/\.$/, ''));

// ------------------------------------------------------------------------------------------------ assessments
for (const k of Object.keys(ASSESSMENTS)) if (!byKey.has(k)) throw new Error(`assessments.mjs: unknown item ${k}`);
for (const k of Object.keys(TAG_FIXES)) if (!byKey.has(k)) throw new Error(`TAG_FIXES: unknown item ${k}`);

for (const rec of records) {
    const a = ASSESSMENTS[rec.key] ?? null;
    const missingAvail = !rec.currentAvailability;
    const invalidAvail = rec.currentAvailability && rec.currentIndex === null;
    let proposed = rec.currentIndex;
    let status;
    let reason;
    let confidence;
    if (a?.to) {
        const stage = byEnglish(a.to);
        if (!stage) throw new Error(`Unknown availability ${a.to} for ${rec.key}`);
        proposed = stage.index;
    }
    if (missingAvail || invalidAvail || !(rec.price > 0)) {
        status = 'error';
        if (missingAvail) flag(rec.key, 'Verfügbarkeit fehlt');
        if (invalidAvail) flag(rec.key, `Ungültige Verfügbarkeit „${rec.currentAvailability}“`);
        if (!(rec.price > 0)) flag(rec.key, 'Preis fehlt (0): im Manufactorum nicht kaufbar');
    }
    if (a?.status && a.status !== 'error') status = a.status;
    else if (a?.status === 'error') status = 'error';
    if (!status) status = proposed !== rec.currentIndex ? 'reassessed' : 'unchanged';
    if (status === 'reassessed' && proposed === rec.currentIndex) status = 'unchanged';
    reason = a?.why ?? (a?.status === 'gmExclusive' ? 'Narrativer oder fraktionsgebundener Gegenstand: Wert unverändert, nur die SL gibt ihn frei (siehe Auffälligkeiten).' : a?.note ? 'Wert unverändert vorgeschlagen; manuelle Entscheidung nötig (siehe Auffälligkeiten).' : null);
    confidence = a?.conf ?? (rec.origin === 'DH2' && rec.originEvidence.startsWith('Quelle') ? 'high' : 'medium');
    if (!reason) {
        reason = rec.origin === 'DH2'
            ? 'Bestehende DH2-Verfügbarkeit (laut Systemdaten) im Kategorievergleich plausibel.'
            : 'Bestehende Systemverfügbarkeit im Kategorievergleich plausibel; Regelherkunft nicht belegt.';
        if (rec.origin !== 'DH2' && confidence === 'high') confidence = 'medium';
    }
    if (a?.note && a.why) flag(rec.key, a.note);
    if (a?.note && !a.why) flag(rec.key, a.note);
    if (a?.auth) flag(rec.key, `Autorisierung/Fraktion statt Seltenheit: ${a.auth}`);
    rec.reviewStatus = status;
    rec.confidence = confidence;
    rec.reason = reason;
    rec.proposedIndex = missingAvail || invalidAvail ? null : proposed;
    rec.ruleDerived = false;
    rec.authorizationHint = a?.auth ?? null;
}

// Standard ammunition (chapter 6): derived from the weapon's PROPOSED stage
const weaponsByName = new Map(records.filter((r) => r.type === 'weapon').map((r) => [r.name, r]));
for (const rec of records.filter((r) => r.name.startsWith('Standard Ammunition (') && r.origin === 'DM')) {
    const w = weaponsByName.get(rec.name.slice('Standard Ammunition ('.length, -1));
    if (!w || w.proposedIndex === null) { rec.reviewStatus = 'review'; rec.reason = 'Zugehörige Waffe nicht eindeutig auffindbar.'; rec.confidence = 'low'; continue; }
    const to = AMMO_FOR_WEAPON_INDEX[w.proposedIndex];
    rec.ruleDerived = true;
    rec.pairedWeapon = w.name;
    if (to === undefined) {
        rec.proposedIndex = rec.currentIndex;
        rec.reviewStatus = 'review';
        rec.confidence = 'low';
        rec.reason = `Waffe (${byIndex(w.proposedIndex).en}) ist Unique: Munition bleibt unverändert, SL entscheidet.`;
        continue;
    }
    rec.proposedIndex = to;
    rec.confidence = 'medium';
    rec.reviewStatus = to !== rec.currentIndex ? 'reassessed' : 'unchanged';
    rec.reason = `Regelableitung IM S. 132 (Standardmunition eine Stufe besser als die Waffe): ${w.name} = ${byIndex(w.proposedIndex).en} → Munition ${byIndex(to).en}. Bisher war die Munition mit der Waffe gleichgesetzt (${rec.currentAvailability}).`;
}

// ------------------------------------------------------------------------------------------------ generic findings
const sameName = {};
for (const rec of records) (sameName[`${rec.compendium}:${rec.name}`] ??= []).push(rec);
for (const group of DUPLICATE_GROUPS) for (const k of group.keys) { if (!byKey.has(k)) throw new Error(`DUPLICATE_GROUPS: unknown ${k}`); flag(k, `Mögliche Dublette: ${group.note}`); }
for (const rec of records) {
    if (/[.\s]$/.test(rec.name) || /^\s/.test(rec.name)) flag(rec.key, 'Name mit Satzzeichen/Leerzeichen am Ende');
    if (rec.priceStatus && /Vorschlag/.test(rec.priceStatus)) flag(rec.key, `Preis nur ${rec.priceStatus === 'Vorschlag – Einheit prüfen' ? 'Vorschlag (Einheit prüfen)' : 'Vorschlag (prüfen)'}`);
    if (rec.proposedIndex !== null && rec.price > 0 && !rec.ruleDerived) {
        if (rec.price <= 100 && rec.proposedIndex >= 7 && !ASSESSMENTS[rec.key]) {
            flag(rec.key, `Auffällig: sehr niedriger Preis (${rec.price} Solar) bei ${byIndex(rec.proposedIndex).en}`);
            if (rec.reviewStatus === 'unchanged') { rec.reviewStatus = 'review'; rec.confidence = 'low'; rec.reason = 'Preis und Seltenheit passen im Kategorievergleich nicht zusammen; Wert unverändert vorgeschlagen.'; }
        }
    }
    if (rec.origin === 'UNKNOWN') flag(rec.key, 'Regelherkunft nicht feststellbar (kein Quellenfeld)');
    if (!rec.tagsCurrent.length && !['weapon'].includes(rec.type)) flag(rec.key, 'Kein Handelstag (nur über Kategorie/Unterkategorie/Gegenstand modifizierbar)');
}

// ------------------------------------------------------------------------------------------------ tags
for (const rec of records) {
    const fix = TAG_FIXES[rec.key];
    let tags = [...rec.tagsCurrent];
    if (fix?.set) tags = [...fix.set];
    if (fix?.drop) tags = tags.filter((t) => !fix.drop.includes(t));
    rec.tagsProposed = tags;
    rec.tagChange = tags.join(',') !== rec.tagsCurrent.join(',') ? fix?.why ?? null : null;
    if (rec.tagChange) flag(rec.key, `Handelstags korrigieren: ${rec.tagChange}`);
}

// ------------------------------------------------------------------------------------------------ finish records
for (const rec of records) {
    const p = rec.proposedIndex === null ? null : byIndex(rec.proposedIndex);
    rec.proposedAvailability = p?.en ?? null;
    rec.proposedAvailabilityDe = p?.de ?? null;
    rec.proposedAbbr = p?.abbr ?? null;
    rec.changeSteps = p && rec.currentIndex !== null ? p.index - rec.currentIndex : null;
    rec.proposedManufactorumTier = p ? TIER_OF_INDEX[p.index] : null;
    rec.flags = flagsOf.get(rec.key);
    rec.manualOverride = null;
    rec.approved = false;
    rec.finalAvailability = rec.proposedAvailability;
    rec.marketChancePercent = p ? Object.fromEntries(PROFILES.map((pr) => [pr, chanceOf(p.index, pr)])) : null;
}

// ------------------------------------------------------------------------------------------------ statistics
const count = (list, fn) => list.filter(fn).length;
const dist = SCALE.map((s) => ({
    stage: s.en,
    before: count(records, (r) => r.currentIndex === s.index),
    after: count(records, (r) => r.proposedIndex === s.index),
}));
const statistics = {
    totalAnalysed: records.length,
    tradable: count(records, (r) => r.price > 0 && r.currentAvailability),
    byOrigin: Object.fromEntries(['DH2', 'IM', 'DM', 'OTHER', 'UNKNOWN'].map((o) => [o, count(records, (r) => r.origin === o)])),
    unchanged: count(records, (r) => r.proposedIndex === r.currentIndex),
    proposedChanges: count(records, (r) => r.proposedIndex !== r.currentIndex && r.proposedIndex !== null),
    proposedChangesManual: count(records, (r) => r.proposedIndex !== r.currentIndex && r.proposedIndex !== null && !r.ruleDerived),
    proposedChangesAmmoRule: count(records, (r) => r.ruleDerived && r.proposedIndex !== r.currentIndex),
    missingAvailability: count(records, (r) => !r.currentAvailability),
    missingPrice: count(records, (r) => !(r.price > 0)),
    possibleDuplicates: DUPLICATE_GROUPS.reduce((n, g) => n + g.keys.length, 0),
    manualReview: count(records, (r) => r.reviewStatus === 'review' || r.confidence === 'low' || r.reviewStatus === 'error'),
    byReviewStatus: Object.fromEntries(['unchanged', 'reassessed', 'review', 'error', 'gmExclusive'].map((s) => [s, count(records, (r) => r.reviewStatus === s)])),
    distribution: dist,
    nonTradableCompendiumItems: otherItems,
    tagCorrections: count(records, (r) => r.tagChange),
};

mkdirSync(OUT, { recursive: true });
const doc = {
    schema: 'dark-maledictum-availability-audit/1',
    note: 'Phase 1 of the availability audit. Nothing in the compendia or the market code was changed. Fill in `manualOverride` (or approve in the workbook) and run scripts/availability-audit/import-audit.py to obtain the migration data set.',
    systemId: SYSTEM_ID,
    scale: SCALE,
    statistics,
    items: records.map((r) => ({
        itemId: r.itemId,
        itemUuid: r.itemUuid,
        name: r.name,
        nameDe: r.nameDe,
        compendium: r.compendium,
        category: r.category,
        subcategory: r.subcategory,
        type: r.type,
        source: r.origin,
        sourceBook: r.source,
        originEvidence: r.originEvidence,
        priceSolar: r.price,
        priceStatus: r.priceStatus,
        originalDh2Availability: r.originalDh2Availability,
        originalImAvailability: r.originalImAvailability,
        originalAvailability: r.currentAvailability,
        currentManufactorumAvailability: r.currentManufactorumTier,
        proposedAvailability: r.proposedAvailability,
        proposedIndex: r.proposedIndex,
        changeSteps: r.changeSteps,
        confidence: r.confidence,
        reviewStatus: r.reviewStatus,
        ruleDerived: r.ruleDerived,
        reason: r.reason,
        tagsCurrent: r.tagsCurrent,
        tagsProposed: r.tagsProposed,
        authorizationHint: r.authorizationHint,
        flags: r.flags,
        marketChancePercent: r.marketChancePercent,
        manualOverride: null,
        approved: false,
    })),
};
writeFileSync(new URL('dark-maledictum-availability-audit.json', OUT), `${JSON.stringify(doc, null, 2)}\n`);
console.log(JSON.stringify({ ...statistics, distribution: undefined, nonTradableCompendiumItems: undefined }, null, 1));
console.table(dist);
