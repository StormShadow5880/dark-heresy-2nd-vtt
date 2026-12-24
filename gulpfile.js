const gulp = require('gulp');
const prefix = require('gulp-autoprefixer');
const yaml = require("js-yaml");
const merge = require("merge-stream");
const clean = require("gulp-clean");
const sourcemaps = require('gulp-sourcemaps');
const sass = require('gulp-sass')(require('sass'));
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const zip = require("gulp-zip");
const { injectMarket } = require("./scripts/market-list/inject-market.cjs");
const { deriveOrigin } = require("./scripts/item-origin.cjs");

const util = require('util');
if (!util.isDate) {
  util.isDate = (d) => Object.prototype.toString.call(d) === '[object Date]';
}

const SYSTEM = JSON.parse(fs.readFileSync("src/system.json"));
const SYSTEM_SCSS = ["src/scss/**/*.scss"];
const STATIC_FILES = [
  "src/icons/**/*",
  "src/module/**/*",
  "!src/module/foundry-core/**",
  "src/templates/**/*",
  "src/images/**/*",
  "src/fonts/**/*",
  "src/lang/*.json",
  "src/*.json",
  "src/data/mrg-start-solar.json"
];
const PACK_SRC = "src/packs";
const BUILD_DIR = "build/dark-heresy-2nd";

/* ----------------------------------------- */
/*  Compile Packs
/* ----------------------------------------- */

/**
 * Compiles the YAML sources in src/packs/<name>/*.yml into LevelDB compendium packs
 * (the only format Foundry V13+ can load).
 * Documents are normalised on the way: legacy `data` is renamed to `system` and a stable
 * `_id` / `_key` is generated when the source does not provide one.
 */
async function compilePacks() {
  const { compilePack } = await import("@foundryvtt/foundryvtt-cli");
  const crypto = require("crypto");
  const folders = fs.readdirSync(PACK_SRC).filter((file) => fs.statSync(path.join(PACK_SRC, file)).isDirectory());
  const tmpRoot = path.resolve(__dirname, "build", ".pack-tmp");
  fs.rmSync(tmpRoot, { recursive: true, force: true });

  // Effects of psychic powers are maintained in src/data/psychic-effects.yml and written into the pack items
  const psychicEffects = yaml.load(fs.readFileSync(path.join("src", "data", "psychic-effects.yml"), "utf8")) ?? {};

  // Ammunition: effects, compatibility and status are maintained in src/data/ammo-effects.yml and written into the pack items
  const ammoData = yaml.load(fs.readFileSync(path.join("src", "data", "ammo-effects.yml"), "utf8")) ?? {};

  // Weapon modifications: effects are maintained in src/data/weapon-mod-effects.yml and written into system.effects (rules/weapon-mod-model.mjs)
  const weaponModEffects = yaml.load(fs.readFileSync(path.join("src", "data", "weapon-mod-effects.yml"), "utf8")) ?? {};
  const weaponModSeen = new Set();
  // Ordinary items (cybernetics, tools, traits ...): src/data/item-effects.yml, keyed "<pack>/<name>" (rules/item-effects.mjs)
  const itemEffects = yaml.load(fs.readFileSync(path.join("src", "data", "item-effects.yml"), "utf8")) ?? {};
  const itemEffectsSeen = new Set();

  // Prices (Solar) of the items are maintained in src/data/item-prices.yml and written into system.price
  const itemPrices = yaml.load(fs.readFileSync(path.join("src", "data", "item-prices.yml"), "utf8")) ?? {};

  // Market data of the approved list (src/data/market-list.json, made from the sheet "Marktliste"): the trade tags, the access (regular | gm | none)
  // and, only when it differs from the DH2 value of the item, the availability stage. It is assigned by the stable `_id` of the item and written into
  // `flags.dark-heresy-2nd.market`. A value that stands in the pack source itself (a manual assignment) always wins over the list.
  const marketList = JSON.parse(fs.readFileSync(path.join("src", "data", "market-list.json"), "utf8"));
  const marketUnmatched = new Set(Object.entries(marketList.items).flatMap(([pack, items]) => Object.keys(items).map((id) => `${pack}/${id}`)));
  const marketNameClash = [];

  // Imperium Maledictum "Tools and Equipment" (pp. 143-151): src/data/im-equipment.yml, applied by pack and name (rules/im-equipment.mjs)
  const imModule = await import(pathToFileURL(path.resolve(__dirname, "src", "module", "rules", "im-equipment.mjs")).href);
  const imEntries = yaml.load(fs.readFileSync(path.join("src", "data", "im-equipment.yml"), "utf8")) ?? [];
  const imByTarget = new Map(imEntries.flatMap((e) => (e.targets ?? []).map((t) => [`${t.pack}/${t.name}`, e])));
  const stableId = (pack, name, index) =>
    crypto.createHash("sha1").update(`${pack}:${name}:${index}`).digest("base64").replace(/[^A-Za-z0-9]/g, "").slice(0, 16);

  for (const folder of folders) {
    const meta = SYSTEM.packs.find((p) => p.name === folder);
    const docType = meta?.type ?? "Item";
    const collection = docType === "RollTable" ? "tables" : "items";
    const tmpDir = path.join(tmpRoot, folder);
    fs.mkdirSync(tmpDir, { recursive: true });

    const seen = new Set();
    let counter = 0;
    for (const file of fs.readdirSync(path.join(PACK_SRC, folder)).filter((f) => f.endsWith(".yml"))) {
      const docs = yaml.loadAll(fs.readFileSync(path.join(PACK_SRC, folder, file), "utf8")).filter(Boolean);
      for (const doc of docs) {
        if (doc.data !== undefined && doc.system === undefined) {
          doc.system = doc.data;
          delete doc.data;
        }
        if (folder === "psychic-powers" && Array.isArray(psychicEffects[doc.name]) && psychicEffects[doc.name].length) {
          doc.system = doc.system ?? {};
          doc.system.autoEffects = psychicEffects[doc.name];
        }
        if (folder === "ammo" && ammoData[doc.name]) {
          const a = ammoData[doc.name];
          doc.system = doc.system ?? {};
          Object.assign(doc.system, { effects: a.effects ?? [], compat: { types: [], names: [], nameIncludes: [], ...(a.compat ?? {}) }, capacity: a.capacity ?? 0, rounds: -1, verification: a.verification ?? "" });
        }
        if (Array.isArray(itemEffects[`${folder}/${doc.name}`])) {
          doc.system = doc.system ?? {};
          doc.system.effects = itemEffects[`${folder}/${doc.name}`];
          itemEffectsSeen.add(`${folder}/${doc.name}`);
        }
        if (folder === "weapon-mods") {
          if (!Array.isArray(weaponModEffects[doc.name])) throw new Error(`weapon-mod-effects.yml has no entry for "${doc.name}"`);
          doc.system = doc.system ?? {};
          doc.system.effects = weaponModEffects[doc.name];
          weaponModSeen.add(doc.name);
        }
        if (itemPrices[folder]?.[doc.name] && doc.type !== "RollTable") {
          doc.system = doc.system ?? {};
          doc.system.price = itemPrices[folder][doc.name].price;
        }
        const imEntry = imByTarget.get(`${folder}/${doc.name}`);
        if (imEntry && doc.type !== "RollTable") imModule.applyIm(doc, imEntry, !!imEntry.new && imEntry.new.id === doc._id);
        // a document with its own _id (e.g. the MRG goods) never moves the counter, so the generated ids of the other documents of the pack stay as they are
        const ownId = doc._id !== undefined;
        doc._id = doc._id ?? stableId(folder, doc.name, counter);
        while (seen.has(doc._id)) doc._id = stableId(folder, doc.name, ++counter);
        seen.add(doc._id);
        if (!ownId) counter++;
        // where the item comes from (see scripts/item-origin.cjs); not for tables
        if (doc.type !== "RollTable" && doc.system) doc.system.origin = deriveOrigin(doc);
        const listed = marketList.items[folder]?.[doc._id];
        if (listed) {
          marketUnmatched.delete(`${folder}/${doc._id}`);
          if (listed.name !== doc.name) marketNameClash.push(`${folder}/${doc._id}: list "${listed.name}" / pack "${doc.name}"`);
          injectMarket(doc, listed);
        }
        doc._key = `!${collection}!${doc._id}`;
        // Embedded documents need their own key as well
        for (const [i, result] of (doc.results ?? []).entries()) {
          result._id = result._id ?? stableId(`${folder}.results`, `${doc.name}${i}`, i);
          result._key = `!${collection}.results!${doc._id}.${result._id}`;
        }
        for (const [i, effect] of (doc.effects ?? []).entries()) {
          effect._id = effect._id ?? stableId(`${folder}.effects`, `${doc.name}${i}`, i);
          effect._key = `!${collection}.effects!${doc._id}.${effect._id}`;
        }
        fs.writeFileSync(path.join(tmpDir, `${doc._id}.json`), JSON.stringify(doc));
      }
    }
    const dest = path.resolve(__dirname, BUILD_DIR, "packs", folder);
    fs.rmSync(dest, { recursive: true, force: true });
    await compilePack(tmpDir, dest);
    console.log(`Compiled pack ${folder} (${seen.size} documents)`);
  }
  const orphanItemEffects = Object.keys(itemEffects).filter((k) => !itemEffectsSeen.has(k));
  if (orphanItemEffects.length) throw new Error(`item-effects.yml entries without an item: ${orphanItemEffects.join(", ")}`);
  const orphanMods = Object.keys(weaponModEffects).filter((n) => !weaponModSeen.has(n));
  if (orphanMods.length) throw new Error(`weapon-mod-effects.yml entries without a modification: ${orphanMods.join(", ")}`);
  // nothing of the approved list may get lost silently: an entry without an item (the item was renamed or removed) stops the build
  if (marketNameClash.length || marketUnmatched.size) {
    throw new Error(`Market list does not match the compendia.\n  names differ: ${marketNameClash.join("; ") || "none"}\n  no item for: ${[...marketUnmatched].join(", ") || "none"}`);
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

/* ----------------------------------------- */
/*  Compile Sass
/* ----------------------------------------- */

// Small error handler helper function.
function handleError(err) {
  console.log(err.toString());
  this.emit('end');
}

function compileScss() {
  // Configure options for sass output. For example, 'expanded' or 'nested'
  let options = {
    outputStyle: 'expanded'
  };
  return gulp.src(SYSTEM_SCSS)
    .pipe(
      sass(options)
        .on('error', handleError)
    )
    .pipe(prefix({
      cascade: false
    }))
    .pipe(gulp.dest(BUILD_DIR + "/css"))
}
const css = gulp.series(compileScss);

/* ----------------------------------------- */
/*  Copy Static
/* ----------------------------------------- */

function copyFiles() {
  return gulp.src(STATIC_FILES, {base: "src",}).pipe(gulp.dest(BUILD_DIR));
}

/* ----------------------------------------- */
/*  Other
/* ----------------------------------------- */

function cleanBuild() {
  return gulp.src(`${BUILD_DIR}`, { allowEmpty: true }, { read: false }).pipe(clean({force: true}));
}

function watchUpdates() {
  return gulp.watch(STATIC_FILES, gulp.series(cleanBuild, compileScss, compilePacks, copyFiles));
}

function watchCopy() {
  return gulp.watch(STATIC_FILES, gulp.series(copyFiles));
}

function createArchive() {
  return gulp.src(`${BUILD_DIR}/**`)
      .pipe(zip(`dark-heresy-2nd-${SYSTEM.version}.zip`))
      .pipe(gulp.dest('./archive'));
}

/* ----------------------------------------- */
/*  Export Tasks
/* ----------------------------------------- */

exports.clean = gulp.series(cleanBuild);
exports.scss = gulp.series(compileScss);
exports.packs = gulp.series(compilePacks);
exports.copy = gulp.series(copyFiles, watchCopy);
exports.build = gulp.series(cleanBuild, compileScss, copyFiles, compilePacks, createArchive);
exports.default = gulp.series(cleanBuild, compileScss, copyFiles, compilePacks, watchUpdates);
