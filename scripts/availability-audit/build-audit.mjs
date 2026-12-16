/**
 * Availability audit, Phase 1: reads the compendium sources and the price list (READ ONLY), applies the hand-written assessments and writes
 *   docs/availability-audit/dark-maledictum-availability-audit.json
 * Phase 1b: source check status per item, separate ammunition house-rule proposal, strict tag classification, duplicate analysis.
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
import { ASSESSMENTS, DUPLICATE_GROUPS, TOOL_SUBCATEGORY, TAG_FIXES, FORMER_IDEAS, SOURCE_CHECKS, SOURCE_CHECK_META } from './assessments.mjs';
import { classifyStrict } from './strict-classify.mjs';
import { isDeepStrictEqual } from 'node:util';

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
        description: String(sys.description ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        _doc: doc,
    };
    return rec;
});

const byKey = new Map(records.map((r) => [r.key, r]));
const flagsOf = new Map(records.map((r) => [r.key, []]));
const flag = (key, text) => flagsOf.get(key)?.push(String(text).replace(/\.$/, ''));


// ------------------------------------------------------------------------------------------------ assessments (individual proposals: none in Phase 1b)
for (const k of Object.keys(ASSESSMENTS)) if (!byKey.has(k)) throw new Error(`assessments.mjs: unknown item ${k}`);
for (const k of [...Object.keys(TAG_FIXES), ...Object.keys(FORMER_IDEAS), ...Object.keys(SOURCE_CHECKS)]) if (!byKey.has(k)) throw new Error(`assessments.mjs: unknown item ${k}`);
for (const [k, v] of Object.entries(FORMER_IDEAS)) if (!byEnglish(v.to)) throw new Error(`FORMER_IDEAS: unknown stage ${v.to} for ${k}`);

const STAGE_IM = { Verbreitet: 'widespread', Knapp: 'scarce', Selten: 'rare', Exotisch: 'exotic' };
for (const rec of records) {
    const a = ASSESSMENTS[rec.key] ?? null;
    const missingAvail = !rec.currentAvailability;
    const invalidAvail = rec.currentAvailability && rec.currentIndex === null;
    const verified = SOURCE_CHECKS[rec.key] ?? null;
    let status = 'unchanged';
    if (a?.status === 'nonTradable') status = 'nonTradable';
    else if (missingAvail || invalidAvail || (!(rec.price > 0) && a?.status !== 'nonTradable')) status = 'error';
    else if (a?.status === 'review' || a?.status === 'gmExclusive') status = a.status;
    if (missingAvail && status !== 'nonTradable') flag(rec.key, 'Verfügbarkeit fehlt');
    if (invalidAvail) flag(rec.key, `Ungültige Verfügbarkeit „${rec.currentAvailability}“`);
    if (!(rec.price > 0) && status !== 'nonTradable') flag(rec.key, 'Preis fehlt (0): im Manufactorum nicht kaufbar');
    if (a?.note) flag(rec.key, a.status === 'hint' ? `Hinweis (kein Änderungsgrund): ${a.note}` : a.note);
    if (a?.auth) flag(rec.key, `Autorisierung/Fraktion statt Seltenheit: ${a.auth}`);
    rec.reviewStatus = status;
    rec.proposedIndex = missingAvail || invalidAvail ? null : rec.currentIndex; // Phase 1b: the stored DH2 value is kept everywhere
    rec.ruleDerived = false;
    rec.authorizationHint = a?.auth ?? null;
    rec.nonTradable = status === 'nonTradable';
    rec.confidence = verified ? 'high' : (a?.conf ?? 'medium');
    rec.reason = verified
        ? `Vom SL am Regelwerk geprüft: DH2 ${verified.dh2}${verified.im ? `, IM ${verified.im}` : ', IM noch offen'}. Bestehende Verfügbarkeit bleibt.`
        : status === 'nonTradable' ? 'Nicht regulär handelbar (Preis 0, keine Verfügbarkeit): aus der Katalogansicht auszuschließen; der Systemgegenstand bleibt erhalten.'
        : status === 'gmExclusive' ? 'Narrativer oder fraktionsgebundener Gegenstand: Wert unverändert, nur die SL gibt ihn frei (siehe Auffälligkeiten). Einstufung ist ein Hausvorschlag ohne Quellenprüfung.'
        : status === 'review' ? 'Wert unverändert; Datenproblem, manuelle Entscheidung nötig (siehe Auffälligkeiten).'
        : 'Gespeicherter DH2-Wert bleibt (Vorrang der Originalverfügbarkeit); Quellenabgleich noch nicht möglich.';

    // ---- source check (Phase 1b)
    let sc;
    if (verified) {
        sc = { status: 'VERIFIED', verifiedBy: SOURCE_CHECK_META.by, officialDh2: verified.dh2, officialIm: verified.im, officialImTier: verified.im ? STAGE_IM[verified.im] : null, dh2Book: SOURCE_CHECK_META.dh2Book, imBook: verified.im ? SOURCE_CHECK_META.imBook : null, page: verified.im ? 'IM S. 151 (DH2-Seite nicht angegeben)' : 'DH2-Seite nicht angegeben', matchesDataset: verified.dh2 === rec.currentAvailability, note: 'Geprüft durch den SL; von Claude nicht eigenständig am Buch verifiziert.' };
    } else if (rec.origin === 'DM') {
        sc = { status: 'CUSTOM', verifiedBy: null, officialDh2: null, officialIm: null, officialImTier: null, dh2Book: null, imBook: null, page: null, matchesDataset: null, note: 'Eigene Dark-Maledictum-Erweiterung (aus den Waffendaten erzeugt, kein gedruckter Eintrag).' };
    } else if (/^IM-Tabellenpreis/.test(rec.priceStatus ?? '')) {
        sc = { status: 'MATCHED', verifiedBy: null, officialDh2: null, officialIm: null, officialImTier: null, dh2Book: null, imBook: 'Imperium Maledictum (Preistabelle des Projekts)', page: null, matchesDataset: null, note: 'Über den Preis einem Eintrag der IM-Tabelle zugeordnet (Projektdatei). Verfügbarkeit nicht am Buch geprüft.' };
    } else {
        sc = { status: 'UNVERIFIED', verifiedBy: null, officialDh2: null, officialIm: null, officialImTier: null, dh2Book: null, imBook: null, page: null, matchesDataset: null, note: rec.origin === 'DH2' ? 'Quellenangabe nur im Item-Datensatz (genügt nicht für VERIFIED); kein Regelbuch verfügbar.' : 'Keine Quellenangabe, kein Regelbuch verfügbar.' };
    }
    rec.sourceCheck = sc;
}

// ---- withdrawn individual proposals of Phase 1
const withdrawn = Object.entries(FORMER_IDEAS).map(([key, idea]) => {
    const rec = byKey.get(key);
    const refuted = SOURCE_CHECKS[key] ?? null;
    return { itemId: rec.itemId, name: rec.name, compendium: rec.compendium, kept: rec.currentAvailability, formerProposal: idea.to, formerReason: idea.why, price: rec.price, outcome: refuted ? `Durch den SL am Regelwerk widerlegt (DH2 ${refuted.dh2}${refuted.im ? `, IM ${refuted.im}` : ''}); Wert bleibt.` : 'Zurückgezogen: Vorschlag beruhte auf Preis/Vergleich innerhalb des Datensatzes, nicht auf einer Quelle. Wert bleibt, Quellenprüfung ausstehend.', refuted: !!refuted };
});

// ---- standard ammunition: a SEPARATE house-rule proposal (chapter 10 of the Phase 1b order)
const weaponsByName = new Map(records.filter((r) => r.type === 'weapon').map((r) => [r.name, r]));
for (const rec of records) rec.houseRuleAmmo = null;
for (const rec of records.filter((r) => r.name.startsWith('Standard Ammunition (') && r.origin === 'DM')) {
    const w = weaponsByName.get(rec.name.slice('Standard Ammunition ('.length, -1));
    if (!w || w.proposedIndex === null) { rec.houseRuleAmmo = { index: null, note: 'Zugehörige Waffe nicht eindeutig auffindbar.' }; continue; }
    const to = AMMO_FOR_WEAPON_INDEX[w.proposedIndex];
    rec.pairedWeapon = w.name;
    if (to === undefined) { rec.houseRuleAmmo = { index: null, weapon: w.name, weaponIndex: w.proposedIndex, note: 'Waffe ist Unique: Munition bleibt SL-Freigabe.' }; continue; }
    rec.houseRuleAmmo = { index: to, weapon: w.name, weaponIndex: w.proposedIndex, note: `Hausregel nach IM S. 132 (Standardmunition eine Stufe besser als die Waffe): ${w.name} = ${byIndex(w.proposedIndex).en} → ${byIndex(to).en}.` };
    rec.reason = 'Standardmunition = Waffenwert (so erzeugt). Der Hausregelvorschlag nach IM S. 132 steht getrennt in den Spalten AK/AL und gilt nur, wenn er übernommen wird.';
}

// ------------------------------------------------------------------------------------------------ generic findings
for (const group of DUPLICATE_GROUPS) for (const k of group.keys) { if (!byKey.has(k)) throw new Error(`DUPLICATE_GROUPS: unknown ${k}`); flag(k, `Mögliche Dublette: ${group.note}`); }
for (const rec of records) {
    if (/[.\s]$/.test(rec.name) || /^\s/.test(rec.name)) flag(rec.key, 'Name mit Satzzeichen/Leerzeichen am Ende');
    if (rec.priceStatus && /Vorschlag/.test(rec.priceStatus)) flag(rec.key, `Preis nur ${rec.priceStatus === 'Vorschlag – Einheit prüfen' ? 'Vorschlag (Einheit prüfen)' : 'Vorschlag (prüfen)'}`);
    if (rec.proposedIndex !== null && rec.price > 0 && rec.price <= 100 && rec.proposedIndex >= 7 && !ASSESSMENTS[rec.key] && !rec.houseRuleAmmo) {
        flag(rec.key, `Hinweis (kein Änderungsgrund): niedriger Preis (${rec.price} Solar) bei ${byIndex(rec.proposedIndex).en}`);
        rec.confidence = 'low';
    }
    if (rec.origin === 'UNKNOWN') flag(rec.key, 'Regelherkunft nicht feststellbar (kein Quellenfeld)');
    if (!rec.tagsCurrent.length && rec.type !== 'weapon') flag(rec.key, 'Kein Handelstag (nur über Kategorie/Unterkategorie/Gegenstand modifizierbar)');
}
for (const g of DUPLICATE_GROUPS) for (const k of g.keys) if (byKey.get(k).reviewStatus === 'unchanged') byKey.get(k).reviewStatus = 'review';

// ------------------------------------------------------------------------------------------------ duplicates: full data comparison
const flatten = (o, prefix = '', out = {}) => { for (const [k, v] of Object.entries(o ?? {})) { if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, `${prefix}${k}.`, out); else out[`${prefix}${k}`] = v; } return out; };
const normName = (n) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '');
const dupAdvice = (identical, differing) => {
    const fields = differing.map((d) => d.field);
    const tail = ' Keine automatische Zusammenführung oder Löschung; vor einer Zusammenführung Charakterinventare und Verknüpfungen auf beide UUIDs prüfen.';
    if (identical) return `Daten identisch.${tail}`;
    if (fields.length === 1 && fields[0] === 'source') return `Gleiche Werte, nur die Quellenangabe unterscheidet sich (derselbe Gegenstand in zwei Büchern gedruckt). Zusammenführung möglich, zweite Quelle als Nebenangabe.${tail}`;
    if (fields.length === 1 && fields[0] === 'damageType') return `Gleiche Werte, nur die Schreibweise von damageType unterscheidet sich (Energy / E): vermutlich Datenfehler im zweiten Eintrag; prüfen, ob „E“ vom Waffensystem erkannt wird.${tail}`;
    if (fields.every((f) => ['description', 'source', 'weight', '__img', 'verification'].includes(f))) return `Regelwerte gleich, Text/Quelle/Gewicht unterscheiden sich (verschiedene Quellenstände derselben Ausrüstung).${tail}`;
    return `Regeltechnische Unterschiede in: ${fields.join(', ')}. Bewusst getrennte Varianten (z. B. Nahkampf/Wurf) oder Quellenunterschied; SL entscheidet.${tail}`;
};
const dupGroups = [];
const seenGroup = new Set();
const autoGroups = {};
for (const r of records) (autoGroups[normName(r.name)] ??= []).push(r);
const groupDefs = [
    ...DUPLICATE_GROUPS.map((g) => ({ keys: g.keys, note: g.note, declared: true })),
    ...Object.values(autoGroups).filter((g) => g.length > 1 && !DUPLICATE_GROUPS.some((d) => d.keys.includes(g[0].key))).map((g) => ({ keys: g.map((r) => r.key), note: 'Automatisch gefunden (gleicher normalisierter Name).', declared: false })),
];
for (const g of groupDefs) {
    const members = g.keys.map((k) => byKey.get(k));
    const flats = members.map((m) => { const f = flatten(m._doc.data ?? m._doc.system ?? {}); f['__img'] = m._doc.img; f['__type'] = m._doc.type; return f; });
    const fields = [...new Set(flats.flatMap((f) => Object.keys(f)))].sort();
    const differing = fields.filter((f) => !flats.every((x) => isDeepStrictEqual(x[f], flats[0][f]))).map((f) => ({ field: f, values: flats.map((x) => x[f] ?? null) }));
    const identical = differing.length === 0;
    dupGroups.push({ name: members[0].name, note: g.note, members: members.map((m) => ({ itemId: m.itemId, itemUuid: m.itemUuid, compendium: m.compendium, source: m.sourceRaw, price: m.price, availability: m.currentAvailability })), identicalData: identical, differingFields: differing,
        recommendation: dupAdvice(identical, differing) });
}

// ------------------------------------------------------------------------------------------------ tags (strict classifier + evidence)
const KEEP_CURRENT_TAGS = new Set(['consumables:De-Tox', 'consumables:Tranq', 'armour:Mould Suit']); // strict result is doubtful here: stays as is, the GM decides
const tagReview = [];
for (const rec of records) {
    const strict = classifyStrict({ type: rec.type, name: rec.name, description: rec.description });
    const fix = TAG_FIXES[rec.key] ?? null;
    const proposed = KEEP_CURRENT_TAGS.has(rec.key) ? [...rec.tagsCurrent] : strict;
    rec.tagsProposed = proposed;
    const added = proposed.filter((t) => !rec.tagsCurrent.includes(t));
    const removed = rec.tagsCurrent.filter((t) => !proposed.includes(t));
    const doubtful = KEEP_CURRENT_TAGS.has(rec.key) && JSON.stringify([...strict].sort()) !== JSON.stringify([...rec.tagsCurrent].sort());
    if (!added.length && !removed.length && !doubtful) { rec.tagChange = null; continue; }
    const combat = rec.type === 'weapon' || rec.type === 'ammunition';
    const evidence = doubtful ? 'Strittig: strikte Regel und Beschreibung führen zu unterschiedlichen Ergebnissen; Wert bleibt, SL entscheidet.'
        : combat && removed.length ? 'Typregel: Waffe/Munition erhält aus dem Namen keine Werkzeug-, Kleidungs-, Schreib-, Nahrungs- oder Messgeräte-Tags.'
        : rec.description ? `Beschreibung gelesen: „${rec.description.slice(0, 110)}${rec.description.length > 110 ? '…' : ''}“` : 'Keine Beschreibung vorhanden; Entscheidung nach Gegenstandstyp und ganzem Wort.';
    const verdict = doubtful ? 'strittig' : (fix && JSON.stringify([...(fix.set ?? rec.tagsCurrent.filter((t) => !(fix.drop ?? []).includes(t)))].sort()) !== JSON.stringify([...proposed].sort())) ? 'abweichend von Phase 1' : 'bestätigt';
    rec.tagChange = doubtful ? null : (fix?.why ?? 'Strikte Klassifikation (Wortanfang, Typfilter)');
    tagReview.push({ itemId: rec.itemId, name: rec.name, type: rec.type, current: rec.tagsCurrent, strict, proposed, added, removed, reason: fix?.why ?? 'Strikte Klassifikation (Wortanfang, Typfilter)', evidence, verdict, description: rec.description.slice(0, 220) });
    if (!doubtful) flag(rec.key, `Handelstags ändern: ${rec.tagChange}`);
    else flag(rec.key, 'Handelstags strittig (strikte Regel würde abweichen) – keine Änderung vorgeschlagen');
}

// ------------------------------------------------------------------------------------------------ finish records
for (const rec of records) {
    const p = rec.proposedIndex === null ? null : byIndex(rec.proposedIndex);
    rec.proposedAvailability = p?.en ?? null;
    rec.proposedAvailabilityDe = p?.de ?? null;
    rec.changeSteps = p && rec.currentIndex !== null ? p.index - rec.currentIndex : null;
    rec.proposedManufactorumTier = p ? TIER_OF_INDEX[p.index] : null;
    rec.flags = flagsOf.get(rec.key);
    rec.proposalType = rec.houseRuleAmmo?.index != null && rec.houseRuleAmmo.index !== rec.currentIndex ? 'houseRuleStandardAmmo' : 'none';
    rec.marketChancePercent = p ? Object.fromEntries(PROFILES.map((pr) => [pr, chanceOf(p.index, pr)])) : null;
    rec.houseRuleAmmoChancePercent = rec.houseRuleAmmo?.index != null ? Object.fromEntries(PROFILES.map((pr) => [pr, chanceOf(rec.houseRuleAmmo.index, pr)])) : null;
}

// ------------------------------------------------------------------------------------------------ statistics
const count = (list, fn) => list.filter(fn).length;
const dist = SCALE.map((s) => ({ stage: s.en, before: count(records, (r) => r.currentIndex === s.index), after: count(records, (r) => r.proposedIndex === s.index), withAmmoRule: count(records, (r) => (r.proposalType === 'houseRuleStandardAmmo' ? r.houseRuleAmmo.index : r.proposedIndex) === s.index) }));
const sourceStatuses = ['VERIFIED', 'MATCHED', 'DERIVED', 'UNVERIFIED', 'CONFLICT', 'CUSTOM'];
const bookClaims = {};
for (const r of records) if (r.origin === 'DH2' && r.source) { const book = r.source.split(',')[0]; bookClaims[book] = (bookClaims[book] ?? 0) + 1; }
const statistics = {
    totalAnalysed: records.length,
    tradable: count(records, (r) => r.price > 0 && r.currentAvailability),
    nonTradable: count(records, (r) => r.nonTradable),
    byOrigin: Object.fromEntries(['DH2', 'IM', 'DM', 'OTHER', 'UNKNOWN'].map((o) => [o, count(records, (r) => r.origin === o)])),
    bySourceCheck: Object.fromEntries(sourceStatuses.map((s) => [s, count(records, (r) => r.sourceCheck.status === s)])),
    bookClaimsInDataset: bookClaims,
    unchanged: count(records, (r) => r.proposedIndex === r.currentIndex && r.proposedIndex !== null),
    proposedChanges: count(records, (r) => r.proposedIndex !== r.currentIndex && r.proposedIndex !== null),
    withdrawnProposals: withdrawn.length,
    withdrawnRefutedByBook: withdrawn.filter((w) => w.refuted).length,
    houseRuleAmmoProposals: count(records, (r) => r.proposalType === 'houseRuleStandardAmmo'),
    missingAvailability: count(records, (r) => !r.currentAvailability),
    missingPrice: count(records, (r) => !(r.price > 0)),
    possibleDuplicateGroups: dupGroups.length,
    possibleDuplicateEntries: dupGroups.reduce((n, g) => n + g.members.length, 0),
    identicalDuplicateGroups: dupGroups.filter((g) => g.identicalData).length,
    manualReview: count(records, (r) => r.reviewStatus === 'review' || r.confidence === 'low' || r.reviewStatus === 'error'),
    byReviewStatus: Object.fromEntries(['unchanged', 'reassessed', 'review', 'error', 'gmExclusive', 'nonTradable'].map((s) => [s, count(records, (r) => r.reviewStatus === s)])),
    distribution: dist,
    nonTradableCompendiumItems: otherItems,
    tagCorrections: count(records, (r) => r.tagChange),
    tagCorrectionsDoubtful: tagReview.filter((t) => t.verdict === 'strittig').length,
};

const DECISIONS = {
    note: 'Regelentscheidungen des SL (Phase 1b). Die Freigabe einzelner Regelentscheidungen ist KEINE Freigabe der Migration; es gilt: kein Merge, keine produktive Migration ohne ausdrückliche Freigabe.',
    sale: { variant: 'B', stagesPerHalving: 2, floor: 'Ubiquitous', uniqueStaysLocked: true },
    stock: { multipliers: { Ubiquitous: 'unlimited', Abundant: 'unlimited', Plentiful: 4, Common: 3, Average: 2, Scarce: 1, Rare: '1/2 round up', 'Very Rare': '1/2 round up', 'Extremely Rare': 'exactly 1', 'Near Unique': 'exactly 1', Unique: 'GM release only' }, unlimitedMeansQuantityOnly: true, simpleModeStaysAsSetting: true },
    localModifiers: { existingStepsFactor: 2, markerField: 'unit', markerValue: 'stage', newModifiersConfigurablePerStage: true, craftsmanshipUnchanged: { Poor: -1, Common: 0, Good: 2, Best: 4 } },
    nonTradable: ['weapons:Improvised', 'weapons:Unarmed'],
    individualValues: Object.fromEntries(Object.entries(SOURCE_CHECKS).map(([k, v]) => [k, v.dh2])),
    standardAmmunition: 'separate house-rule proposal, not part of the individual reassessments',
    duplicates: 'analysis only, no merge or deletion',
};

mkdirSync(OUT, { recursive: true });
const doc = {
    schema: 'dark-maledictum-availability-audit/2',
    phase: '1b',
    note: 'Phase 1b of the availability audit. Nothing in the compendia or the market code was changed. No individual reassessment is proposed (the stored DH2 values stay); the standard ammunition house rule is a separate proposal. Fill in `manualOverride` (workbook column Y) and the source-check columns, then run scripts/availability-audit/import-audit.py.',
    systemId: SYSTEM_ID,
    scale: SCALE,
    statistics,
    decisions: DECISIONS,
    sourceCoverage: { rulebooksAvailableToClaude: [], missing: ['Dark Heresy 2 Core Rulebook', 'Imperium Maledictum Grundregelwerk (deutsch)', 'Enemies Within', 'Enemies Without', 'Enemies Beyond'], verifiedBy: SOURCE_CHECK_META },
    withdrawnProposals: withdrawn,
    duplicateAnalysis: dupGroups,
    tagReview,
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
        sourceCheck: r.sourceCheck,
        priceSolar: r.price,
        priceStatus: r.priceStatus,
        tradable: !r.nonTradable,
        originalDh2Availability: r.originalDh2Availability,
        originalImAvailability: r.sourceCheck.officialIm,
        originalAvailability: r.currentAvailability,
        currentManufactorumAvailability: r.currentManufactorumTier,
        proposedAvailability: r.proposedAvailability,
        proposedIndex: r.proposedIndex,
        changeSteps: r.changeSteps,
        proposalType: r.proposalType,
        houseRuleAmmo: r.houseRuleAmmo ? { proposedAvailability: r.houseRuleAmmo.index != null ? byIndex(r.houseRuleAmmo.index).en : null, proposedIndex: r.houseRuleAmmo.index, pairedWeapon: r.houseRuleAmmo.weapon ?? null, note: r.houseRuleAmmo.note, marketChancePercent: r.houseRuleAmmoChancePercent } : null,
        confidence: r.confidence,
        reviewStatus: r.reviewStatus,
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
