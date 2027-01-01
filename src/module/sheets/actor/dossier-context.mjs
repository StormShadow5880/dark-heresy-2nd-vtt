import { canStore, isStore, spec, stowedIn } from '../../rules/containers.mjs';
import { nextThresholds, trackOf } from '../../rules/corruption-track.mjs';
import { isBraced, weaponSupport } from '../../combat/heavy-state.mjs';
import { UNBRACED_PENALTY } from '../../rules/bracing.mjs';
import { containerLoad } from '../../combat/container-state.mjs';
import { hasRequirement, powerState } from '../../rules/heavy.mjs';
import { itemStatus, statusText, weaponStatus } from '../../combat/heavy-state.mjs';
import { SCREAMER_FLAG, normalize as screamState } from '../../rules/screamer.mjs';
import { ROPE_FLAG, isHarness, isLauncher, liftedAt, normalize as ropeNormalize } from '../../rules/rope-gear.mjs';
import { skullFunction, testSpec } from '../../rules/equipment-tests.mjs';
import { ANOINT_FLAG, USES_FLAG, anointActive, useSpec, usesLeft } from '../../rules/item-uses.mjs';
import { sessionKey } from '../../rules/tarot.mjs';
import { BOND_FLAG, isManacles } from '../../rules/restraints.mjs';
import { COLLAR_FLAG, DETONATOR_FLAG, isCollar, isDetonator } from '../../rules/explosive-collar.mjs';
import { DEVICE_FLAG, deviceSpec, viewAt } from '../../rules/powered-device.mjs';
import { damageText } from '../../rules/unarmed.mjs';
import { ammoView } from '../../actions/ammo-manager.mjs';
import { defaultShort, overrideShort, standardShort } from '../../rules/skill-characteristic.mjs';
import { fearInsanityBonus } from '../../rules/origin-costs.mjs';
import { TRAINING_LEVELS } from '../../rules/skill-training.mjs';
/**
 * Builds the view model for the Dark Heresy dossier character sheet.
 * Everything here only READS existing actor data (computed in documents/acolyte.mjs);
 * rules are not re-implemented in the templates.
 */
import { prettifyDescription, prettyRange } from '../../rules/psy-text.mjs';
import { fatigueOrigin, fatigueState } from '../../rules/fatigue.mjs';
import { hasDescription } from '../../rules/item-description.mjs';
import { specialFluff } from '../../rules/special-fluff.mjs';
import { SYSTEM_ID } from '../../system-id.mjs';
import { handOfWeapon, handsOfActor } from '../../rules/hands.mjs';
import { pendingView } from '../../combat/two-weapon.mjs';
import { SKILL_DESCRIPTIONS } from '../../rules/skill-descriptions.mjs';
import { buildQuotes, describeQuote, skillQuote } from '../../rules/advancement.mjs';
import { woundBar } from '../../rules/wounds.mjs';
import { soundConstitution } from '../../rules/sound-constitution.mjs';

/** Sound Constitution of an actor: purchases = talent items of that name; applied = the stored count */
export function soundOf(actor) {
    const purchases = [...(actor.items ?? [])].filter((i) => i.type === 'talent' && /^sound constitution$/i.test(i.name)).length;
    const tb = actor.characteristics?.toughness?.woundBonus ?? actor.characteristics?.toughness?.bonus ?? 0;
    return soundConstitution({ purchases, applied: actor.getFlag?.(SYSTEM_ID, 'soundConstitution') ?? 0, toughnessBonus: tb });
}
import { isDeadByCritical, roleOfActor } from '../../rules/npc-critical.mjs';
import { critSettings } from '../../combat/death-service.mjs';

/** A Troop with any real critical damage is dead too (house rule): the bar shows it like 10 critical damage */
function deadByRole(bar, actor) {
    if (bar.dead || actor?.type !== 'npc') return bar;
    return isDeadByCritical({ role: roleOfActor(actor), critical: bar.critical, settings: critSettings() }) ? { ...bar, dead: true, state: 'dead' } : bar;
}
import { canSustain, describeEffects, effectLine, hasEffect } from '../../rules/psychic-effects.mjs';

export const CHARACTERISTIC_ORDER = [
    'weaponSkill',
    'ballisticSkill',
    'strength',
    'toughness',
    'agility',
    'intelligence',
    'perception',
    'willpower',
    'fellowship',
    'influence',
];

export { TRAINING_LEVELS };

/** Sheet text: the translation inside Foundry, the English text without Foundry (tests) */
export const st = (key, en) => (globalThis.game?.i18n?.localize ? tr(`DH2.Sheet.${key}`) : en);

export const TRAINING_PIP_LABELS = { 1: 'Known', 2: '+10', 3: '+20', 4: '+30' };

export const CHARACTERISTIC_ADVANCE_LEVELS = {
    0: 'None',
    1: 'Simple',
    2: 'Intermediate',
    3: 'Trained',
    4: 'Proficient',
    5: 'Expert',
};

const MAX_CHARACTERISTIC_PIPS = 5;
const MAX_CHARACTERISTIC_ADVANCE_LEVEL = 5;
const DEFAULT_FAVORITE_SKILLS = ['awareness', 'dodge', 'inquiry', 'techUse'];

const zoneKey = (key) => key[0].toUpperCase() + key.slice(1);
const ARMOUR_ZONES = [
    ['head', 'Head'],
    ['body', 'Body'],
    ['leftArm', 'Left Arm'],
    ['rightArm', 'Right Arm'],
    ['leftLeg', 'Left Leg'],
    ['rightLeg', 'Right Leg'],
];

const GEAR_GROUPS = [
    { id: 'weapon', label: 'Weapons', types: ['weapon'] },
    { id: 'armour', label: 'Armour', types: ['armour', 'forceField'] },
    { id: 'ammo', label: 'Ammunition', types: ['ammunition'] },
    { id: 'tools', label: 'Tools', types: ['tool'] },
    { id: 'consumables', label: 'Consumables', types: ['consumable', 'drug'] },
    { id: 'cybernetic', label: 'Cybernetics', types: ['cybernetic'] },
    { id: 'gear', label: 'Other Gear', types: ['gear', 'backpack', 'weaponModification', 'armourModification'] },
];

export function getFavoriteSkills(actor) {
    return actor.getFlag(SYSTEM_ID, 'favoriteSkills') ?? DEFAULT_FAVORITE_SKILLS;
}

export function getExperienceLog(actor) {
    return actor.getFlag(SYSTEM_ID, 'xpLog') ?? [];
}

function toNumber(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function percent(value, max) {
    if (!max || max <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((toNumber(value) / max) * 100)));
}

export function buildCharacteristics(actor) {
    return CHARACTERISTIC_ORDER.filter((key) => actor.characteristics[key]).map((key) => {
        const c = actor.characteristics[key];
        // The form fields must show the stored values: actor.characteristics already contains Active Effects
        // (e.g. Unnatural from a sustained power), and saving those back would make them permanent.
        const stored = actor._source?.system?.characteristics?.[key] ?? c;
        const tens = Math.floor(toNumber(c.total) / 10);
        return {
            key,
            short: c.short,
            label: c.label,
            base: stored.base,
            advance: stored.advance,
            advanceLabel: CHARACTERISTIC_ADVANCE_LEVELS[stored.advance] ?? stored.advance,
            advancePips: Array.from({ length: MAX_CHARACTERISTIC_PIPS }, (_, i) => i < toNumber(stored.advance)),
            modifier: stored.modifier,
            unnatural: stored.unnatural,
            effectiveUnnatural: c.unnatural,
            fromEffects: toNumber(c.unnatural) !== toNumber(stored.unnatural) || toNumber(c.modifier) !== toNumber(stored.modifier),
            total: c.total,
            bonus: c.bonus,
            bonusText: `${tens} (tens digit)${toNumber(c.unnatural) ? ` + ${toNumber(c.unnatural)} (unnatural)` : ''}`,
            hasBonus: !!c.has_bonus,
            hasNegative: !!c.has_negative,
            // raised by an effect (a power, an Active Effect): the prepared value is higher than the stored one
            boosted: toNumber(c.unnatural) > toNumber(stored.unnatural) || toNumber(c.modifier) > toNumber(stored.modifier),
            boostTip: [
                toNumber(c.modifier) > toNumber(stored.modifier) ? `+${toNumber(c.modifier) - toNumber(stored.modifier)} characteristic` : '',
                toNumber(c.unnatural) > toNumber(stored.unnatural) ? `+${toNumber(c.unnatural) - toNumber(stored.unnatural)} unnatural` : '',
            ]
                .filter(Boolean)
                .join(', '),
            fatigued: !!c.fatigued,
            fatigueTip: c.fatigued ? `Fatigue: halved (${c.totalBeforeFatigue} → ${c.total})` : '',
        };
    });
}

/** Fatigue level of the actor (ok, tired, limit, unconscious, dead) with the text for the sheet */
export function fatigueStateOf(actor) {
    const t = actor.characteristics?.toughness;
    return fatigueState({ value: actor.system?.fatigue?.value, max: actor.system?.fatigue?.max, toughnessBonus: t?.bonusBeforeFatigue ?? t?.bonus, ignoredLevels: fatigueOrigin(actor.bio).ignoredLevels });
}

export function buildResources(actor) {
    const s = actor.system;
    return [
        {
            id: 'wounds',
            label: st('Res.Wounds', 'Wounds'),
            valuePath: 'system.wounds.value',
            value: s.wounds.value,
            maxPath: 'system.wounds.max',
            max: s.wounds.max,
            derived: !!s.wounds.derived,
            sound: soundOf(actor),
            breakdown: s.wounds.breakdown ?? '',
            modifier: Number(s.wounds.modifier) || 0,
            pct: percent(s.wounds.value, s.wounds.max),
            bar: deadByRole(woundBar(s.wounds.value, s.wounds.max, s.wounds.critical, actor.characteristics.toughness?.woundBonus ?? actor.characteristics.toughness?.bonus), actor),
            tone: 'wounds',
            note: s.wounds.critical ? `Critical: ${s.wounds.critical}` : '',
        },
        {
            id: 'fatigue',
            label: st('Res.Fatigue', 'Fatigue'),
            valuePath: 'system.fatigue.value',
            value: s.fatigue.value,
            max: s.fatigue.max,
            pct: percent(s.fatigue.value, s.fatigue.max),
            tone: 'fatigue',
            note: '',
        },
        {
            id: 'fate',
            label: st('Res.Fate', 'Fate'),
            valuePath: 'system.fate.value',
            value: s.fate.value,
            maxPath: 'system.fate.max',
            max: s.fate.max,
            pct: percent(s.fate.value, s.fate.max),
            tone: 'fate',
            note: '',
            pips: s.fate.max > 0 && s.fate.max <= 12 ? Array.from({ length: s.fate.max }, (_, i) => ({ level: i + 1, filled: i < s.fate.value })) : null,
        },
        {
            id: 'corruption',
            label: st('Res.Corruption', 'Corruption'),
            valuePath: 'system.corruption',
            value: s.corruption,
            pct: 0,
            tone: 'corruption',
            note: `Bonus: ${s.corruptionBonus ?? 0}`,
        },
        {
            id: 'insanity',
            label: st('Res.Insanity', 'Insanity'),
            valuePath: 'system.insanity',
            value: s.insanity,
            pct: 0,
            tone: 'insanity',
            note: `Bonus: ${s.insanityBonus ?? 0}`,
        },
    ];
}

/**
 * Flat list of all basic skills and all "taken" specialities.
 */
/** Facts for the fold-out of a skill: aptitudes, next advance with its price, description if the data has one */
function skillDetail(actor, skillKey, specKey) {
    const q = skillQuote(actor, skillKey, specKey);
    return {
        specialist: !!actor.skills[skillKey]?.isSpecialist,
        aptitudes: q.required.join(' + '),
        matches: q.matches,
        next: q.maxed ? 'Maximum' : q.advanceable ? `${q.fromName} → ${q.toName}` : '',
        cost: q.maxed || !q.advanceable ? null : q.cost,
        description: SKILL_DESCRIPTIONS[skillKey] ?? '',
    };
}

export function buildSkills(actor) {
    const favorites = getFavoriteSkills(actor);
    const fatiguedShort = new Set(CHARACTERISTIC_ORDER.map((k) => actor.characteristics[k]).filter((c) => c?.fatigued).map((c) => c.short));
    const charIndex = (short) => CHARACTERISTIC_ORDER.findIndex((k) => actor.characteristics[k]?.short === short);
    const rows = [];

    const makeRow = ({ id, skillKey, specKey, label, skill, basePath }) => {
        const short = defaultShort(skill) || '';
        const advance = toNumber(skill.advance);
        return {
            id,
            skillKey,
            specKey,
            label,
            characteristic: short,
            standardCharacteristic: standardShort(skill),
            // a stored value that differs from the standard is a GM override (kept as it is)
            overridden: !!overrideShort(skill),
            canOverride: !!game.user?.isGM,
            charOrder: charIndex(short),
            advance,
            training: TRAINING_LEVELS[advance] ?? advance,
            trainingBonus: actor._skillAdvanceToValue(advance),
            total: skill.current,
            fatigued: fatiguedShort.has(short),
            trained: advance >= 1,
            pips: [1, 2, 3, 4].map((level) => ({ level, filled: advance >= level, label: level === 1 ? st('Training.Known', 'Known') : TRAINING_PIP_LABELS[level] })),
            favorite: favorites.includes(id),
            advancePath: `${basePath}.advance`,
            charPath: specKey ? null : `${basePath}.characteristic`,
            characteristicOptions: skill.characteristics ?? [],
            cost: skill.cost,
            detail: skillDetail(actor, skillKey, specKey),
        };
    };

    for (const [skillKey, skill] of Object.entries(actor.skills)) {
        if (!skill.isSpecialist) {
            rows.push(makeRow({ id: skillKey, skillKey, label: skill.label, skill, basePath: `system.skills.${skillKey}` }));
        } else {
            for (const [specKey, spec] of Object.entries(skill.specialities ?? {})) {
                if (!spec.taken) continue;
                rows.push(
                    makeRow({
                        id: `${skillKey}:${specKey}`,
                        skillKey,
                        specKey,
                        label: `${skill.label}: ${spec.label}`,
                        skill: { ...spec, characteristic: skill.characteristic, characteristics: skill.characteristics },
                        basePath: `system.skills.${skillKey}.specialities.${specKey}`,
                    }),
                );
            }
        }
    }
    const sorted = [...rows].sort((a, b) => a.label.localeCompare(b.label));
    sorted.forEach((row, i) => (row.nameOrder = i));
    return rows.map((r) => ({ ...r, nameOrder: sorted.findIndex((s) => s.id === r.id) }));
}

export function buildSpecialistGroups(actor) {
    return Object.entries(actor.skills)
        .filter(([, skill]) => skill.isSpecialist)
        .map(([skillKey, skill]) => ({
            skillKey,
            label: skill.label,
            specialities: Object.entries(skill.specialities ?? {}).map(([specKey, spec]) => ({
                key: specKey,
                label: spec.label,
                taken: !!spec.taken,
                path: `system.skills.${skillKey}.specialities.${specKey}.taken`,
            })),
        }));
}

export function buildQuickSkills(actor, skills) {
    const favorites = getFavoriteSkills(actor);
    return favorites.map((id) => skills.find((s) => s.id === id)).filter(Boolean);
}

/** The overview list of an NPC: its trained skills, the best values first (an NPC has no favourite skills) */
export function buildTrainedSkills(skills, max = 8) {
    return skills
        .filter((s) => s.trained)
        .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label))
        .slice(0, max);
}

/** The innate Unarmed Attack as a row of the weapon table: always there, once, not an inventory item */
function unarmedRow(actor) {
    const item = actor.unarmedWeapon;
    if (!item) return null;
    const profile = item.unarmedProfile;
    const sb = actor.characteristics?.strength?.bonus ?? 0;
    const ws = actor.characteristics?.weaponSkill?.total ?? 0;
    return {
        id: item.id,
        innate: true,
        name: item.name,
        img: item.img,
        class: 'Melee',
        type: 'Unarmed',
        isRanged: false,
        range: '—',
        // the Strength Bonus counts now (the melee damage rules add it once)
        damage: damageText(profile, sb),
        damageType: profile.damageType,
        penetration: 0,
        rateOfFire: '—',
        usesAmmo: false,
        clipValue: 0,
        clipMax: 0,
        reload: '',
        specials: profile.primitive ? [`Primitive (${profile.primitive})`] : [],
        ammo: null,
        mods: [],
        weaponSkill: ws,
        profileNote: [`Weapon Skill ${ws}`, ...profile.sources, ...profile.notes].join(' · '),
        equipped: true,
    };
}

import { troubleView } from '../../combat/weapon-state.mjs';

export function buildWeapons(actor) {
    const unarmed = unarmedRow(actor);
    return [
        ...(unarmed ? [unarmed] : []),
        ...buildInventoryWeapons(actor),
    ];
}

function buildInventoryWeapons(actor) {
    return actor.items
        // the former compendium item "Unarmed" is replaced by the innate attack: it is not listed a second time
        .filter((item) => item.isWeapon && item.name !== 'Unarmed')
        .map((item) => {
            const sys = item.system;
            const rof = sys.rateOfFire ?? {};
            const specials = [...(item.items ?? [])]
                .filter((n) => n.type === 'attackSpecial')
                .map((n) => (n.system.hasLevel && n.system.level ? `${n.name} (${n.system.level})` : n.name));
            return {
                id: item.id,
                name: item.name,
                img: item.img,
                class: sys.class,
                type: sys.type,
                isRanged: item.isRanged,
                range: item.isMelee ? '—' : sys.range || '—',
                damage: sys.damage,
                damageType: sys.damageType,
                penetration: sys.penetration ?? 0,
                rateOfFire: item.isMelee ? '—' : `${rof.single ?? 0}/${rof.burst ?? 0}/${rof.full ?? 0}`,
                usesAmmo: item.usesAmmo,
                clipValue: sys.clip?.value ?? 0,
                clipMax: sys.clip?.max ?? 0,
                reload: sys.reload,
                specials,
                ammo: ammoView(actor, item),
                // installed modifications (nested weapon modifications that are switched on)
                mods: [...(item.items ?? [])].filter((n) => n.type === 'weaponModification' && (n.system?.equipped || n.system?.enabled)).map((n) => n.name),
                equipped: item.equipped,
                canButt: item.canWeaponButt,
                canDisarm: item.isMelee && hasDisarm(actor),
                trouble: item.isRanged ? troubleView(item) : null,
            };
        });
}

export function buildArmour(actor) {
    return ARMOUR_ZONES.map(([key, enLabel]) => {
        const label = st(`Zones.${zoneKey(key)}`, enLabel);
        const zone = actor.armour[key];
        return {
            key,
            label,
            armour: zone.value,
            toughnessBonus: zone.toughnessBonus,
            traitBonus: zone.traitBonus,
            total: zone.total,
            monger: zone.monger ?? 0,
        };
    });
}

/** Armor-Monger on the armour panel: the inputs (names point at the flag, the sheet form saves them) and the origin text */
export function buildArmorMonger(actor) {
    const m = actor.system?.armorMonger;
    if (!m?.has) return null;
    return {
        today: m.today,
        limit: m.limit,
        total: m.total,
        notes: m.notes,
        zones: ARMOUR_ZONES.map(([key, enLabel]) => ({ key, label: st(`Zones.${zoneKey(key)}`, enLabel), value: Number(m.zones?.[key]) || 0, applied: m.applied?.[key] ?? 0, name: `flags.${SYSTEM_ID}.armorMonger.zones.${key}` })),
        todayName: `flags.${SYSTEM_ID}.armorMonger.today`,
        tooltip: `Armor-Monger: up to Intelligence Bonus (${m.limit}) extra armour points on zones the armour covers; only after cleaning and repairing it today. Applied: ${m.total}.`,
    };
}

/** Worn armour as list entries: name and the armour points per body part */
export function buildEquippedArmour(actor) {
    return actor.items
        .filter((item) => item.type === 'armour' && item.equipped && !item.isNestedItem?.())
        .map((item) => {
            const ap = item.system.armourPoints ?? {};
            const parts = ARMOUR_ZONES.map(([key, enLabel]) => ({ label: st(`Zones.${zoneKey(key)}`, enLabel), value: toNumber(ap[key]) })).filter((p) => p.value > 0);
            return {
                id: item.id,
                name: item.name,
                img: item.img,
                summary: parts.map((p) => `${p.label} ${p.value}`).join(' · ') || 'no armour points',
            };
        });
}

import { solarView } from '../../actions/transfers-view.mjs';
import { tr } from '../../i18n.mjs';
import { hasDisarm } from '../../combat/disarm.mjs';
import { drugView } from '../../combat/drug-use.mjs';
import { conditionOf } from '../../rules/loot/condition.mjs';
import { TRANSFERABLE, quantityOf } from '../../rules/item-transfer.mjs';

/** Manacles, Explosive Collar and Remote Detonator: state text and the buttons that fit the state */
function specialView(item) {
    const own = !!item.parent?.isOwner;
    if (!own) return null;
    const op = (id, icon, key) => ({ op: id, icon, tip: key.startsWith('DH2.') ? tr(key) : key });
    const plain = String(item.name).toLowerCase().replace(/[’]/g, "'");
    const uses = useSpec(item.name);
    if (uses) {
        const left = usesLeft(uses, item.getFlag(SYSTEM_ID, USES_FLAG));
        const text = tr('DH2.Sheet.Gear.SpecialUses', { n: left, max: uses.uses });
        return plain.includes('unguent')
            ? { text, ops: [op('oilAnoint', 'fa-oil-can', 'DH2.Sheet.Gear.SpecialAnoint')] }
            : { text, ops: [op('kitUse', 'fa-kit-medical', 'DH2.Sheet.Gear.SpecialKit'), op('kitRefill', 'fa-rotate', tr('DH2.Sheet.Gear.SpecialRefill', { price: uses.refill }))] };
    }
    if (plain === "emperor's tarot") {
        const used = item.parent?.getFlag?.(SYSTEM_ID, 'tarot')?.session === sessionKey(null);
        return { text: used ? tr('DH2.Sheet.Gear.SpecialTarotUsed') : '', ops: [op('tarotRead', 'fa-layer-group', 'DH2.Sheet.Gear.SpecialTarot'), ...(game.user.isGM ? [op('tarotReset', 'fa-rotate-left', 'DH2.Sheet.Gear.SpecialTarotReset')] : [])] };
    }
    if (plain === 'auspex/scanner') return { text: '', ops: [op('scan', 'fa-satellite-dish', 'DH2.Sheet.Gear.SpecialScan')] };
    if (plain === 'magboots') { const on = !!item.getFlag(SYSTEM_ID, 'engaged'); return { text: on ? tr('DH2.Sheet.Gear.SpecialEngaged') : '', ops: [op('boots', 'fa-magnet', 'DH2.Sheet.Gear.SpecialBoots')] }; }
    if (plain === 'monotask servo-skull') { const f = skullFunction(item.getFlag(SYSTEM_ID, 'function')); return { text: f ? f.label : tr('DH2.Sheet.Gear.SpecialNoFunction'), ops: [op('skull', 'fa-skull', 'DH2.Sheet.Gear.SpecialSkull')] }; }
    if (plain === 'screamer') {
        const st = screamState(item.getFlag(SYSTEM_ID, SCREAMER_FLAG));
        if (st.status === 'armed') return { text: tr('DH2.Sheet.Gear.SpecialArmed', { zone: st.zone || '—', n: st.degrees }), ops: [op('screamIntrude', 'fa-person-walking', 'DH2.Sheet.Gear.SpecialIntrude'), op('screamOff', 'fa-power-off', 'DH2.Sheet.Gear.SpecialDisarm')] };
        return { text: st.status === 'triggered' ? tr('DH2.Sheet.Gear.SpecialSpent') : '', ops: [op('screamArm', 'fa-bell', 'DH2.Sheet.Gear.SpecialArm')] };
    }
    if (isHarness(item.name)) {
        const st = ropeNormalize(item.getFlag(SYSTEM_ID, ROPE_FLAG));
        const parts = [];
        if (st.rig) parts.push(tr('DH2.Sheet.Gear.SpecialRigged', { load: st.rig.load }));
        if (st.anchor) parts.push(st.lift ? tr('DH2.Sheet.Gear.SpecialLifting', { h: liftedAt(st, Number(game.time?.worldTime) || 0, CONFIG.time?.roundTime ?? 6), max: st.anchor.height }) : tr('DH2.Sheet.Gear.SpecialAnchored', { max: st.anchor.height }));
        const ops = st.rig ? [op('ropeFall', 'fa-person-falling', 'DH2.Sheet.Gear.SpecialFall'), op('ropeUnrig', 'fa-link-slash', 'DH2.Sheet.Gear.SpecialUnrig')] : [op('ropeRig', 'fa-link', 'DH2.Sheet.Gear.SpecialRig')];
        if (isLauncher(item.name)) {
            if (!st.anchor) ops.push(op('ropeShoot', 'fa-bullseye', 'DH2.Sheet.Gear.SpecialShoot'));
            else ops.push(...(st.lift ? [op('ropeStop', 'fa-stop', 'DH2.Sheet.Gear.SpecialStop')] : [op('ropeLift', 'fa-arrow-up', 'DH2.Sheet.Gear.SpecialLift')]), op('ropeCut', 'fa-scissors', 'DH2.Sheet.Gear.SpecialCut'));
        }
        return { text: parts.join(' · '), ops };
    }
    const test = testSpec(item.name);
    if (test) return { text: '', ops: [op('test', 'fa-dice-d20', test.label)] };
    const anointed = item.getFlag(SYSTEM_ID, ANOINT_FLAG);
    if (anointed && anointActive(anointed, Number(game.time?.worldTime) || 0)) return { text: tr('DH2.Sheet.Gear.SpecialAnointed'), ops: [op('oilRepeat', 'fa-dice', 'DH2.Sheet.Gear.SpecialRepeat')] };
    if (isManacles(item.name)) {
        const bond = item.getFlag(SYSTEM_ID, BOND_FLAG);
        if (!bond?.limb) return { text: '', ops: [op('bind', 'fa-link', 'DH2.Sheet.Gear.SpecialBind')] };
        return { text: tr('DH2.Sheet.Gear.SpecialBound', { limb: bond.limb, name: bond.targetName, damage: Number(bond.damage) || 0 }), ops: [op('open', 'fa-unlock', 'DH2.Sheet.Gear.SpecialOpen'), op('escape', 'fa-person-running', 'DH2.Sheet.Gear.SpecialEscape'), op('damage', 'fa-hammer', 'DH2.Sheet.Gear.SpecialDamage')] };
    }
    if (isCollar(item.name)) {
        const st = item.getFlag(SYSTEM_ID, COLLAR_FLAG);
        if (!st?.wornByUuid) return { text: '', ops: [op('fit', 'fa-circle-notch', 'DH2.Sheet.Gear.SpecialFit')] };
        return { text: tr('DH2.Sheet.Gear.SpecialWorn', { name: st.wornByName }), ops: [op('remove', 'fa-screwdriver-wrench', 'DH2.Sheet.Gear.SpecialRemove')] };
    }
    if (isDetonator(item.name)) {
        const st = item.getFlag(SYSTEM_ID, DETONATOR_FLAG) ?? {};
        if (st.used) return { text: tr('DH2.Sheet.Gear.SpecialUsed'), ops: game.user.isGM ? [op('takeBack', 'fa-rotate-left', 'DH2.Sheet.Gear.SpecialTakeBack')] : [] };
        if (st.collarUuid) return { text: tr('DH2.Sheet.Gear.SpecialLinked'), ops: [op('trigger', 'fa-bomb', 'DH2.Sheet.Gear.SpecialTrigger')] };
        return { text: tr('DH2.Sheet.Gear.SpecialFree'), ops: [] };
    }
    return null;
}

/** Lines at the top of the gear tab: what holds THIS character (bonds of manacles, a collar), derived from the items that name them */
function holdsOn(actor) {
    const lines = [];
    try {
        for (const a of [...(game.actors ?? []), ...(canvas?.scene?.tokens ?? []).map((t) => t.actor).filter(Boolean)]) {
            for (const i of a.items) {
                if (isManacles(i.name)) { const b = i.getFlag(SYSTEM_ID, BOND_FLAG); if (b?.targetUuid === actor.uuid && b.limb) lines.push(tr('DH2.Sheet.Gear.HeldBound', { limb: b.limb })); }
                if (isCollar(i.name)) { const c = i.getFlag(SYSTEM_ID, COLLAR_FLAG); if (c?.wornByUuid === actor.uuid) lines.push(tr('DH2.Sheet.Gear.HeldCollar')); }
            }
        }
    } catch { /* no scene: nothing to show */ }
    return [...new Set(lines)];
}

/** Operating time of powered equipment (rules/powered-device.mjs), derived from the world time of the clock */
/** Heavy (X) of a weapon / armour for the owner: { text, state, penalty, canPower, power } or null without a rule */
function heavyView(actor, item) {
    if (!['weapon', 'armour'].includes(item.type) || !hasRequirement(item)) return null;
    const st = item.type === 'weapon' ? weaponStatus(actor, item) : itemStatus(actor, item);
    const canPower = item.type === 'armour' && Number(item.system?.heavyUnpowered) > 0;
    const power = canPower ? powerState(item) : null;
    return {
        text: statusText(st),
        label: tr('DH2.Heavy.Name', { x: st.x }),
        state: st.state,
        penalty: st.penalty,
        canPower: canPower && !!actor.isOwner,
        power: power === null ? 'unknown' : power ? 'on' : 'off',
        powerLabel: tr('DH2.Heavy.Powered') + ': ' + tr(power === null ? 'DH2.Heavy.PoweredUnknown' : power ? 'DH2.Heavy.PoweredOn' : 'DH2.Heavy.PoweredOff'),
    };
}

/** Bracing of a Heavy-class ranged weapon (rules/bracing.mjs): the state chip and the Brace button */
function braceView(actor, item) {
    if (item.type !== 'weapon') return null;
    const sup = weaponSupport(actor, item);
    if (!sup.heavyClass) return null;
    const braced = isBraced(actor, item);
    const text = braced ? tr('DH2.Brace.Braced') : sup.supported ? tr(`DH2.Heavy.Why.${sup.by}`) : tr('DH2.Heavy.Unbraced', { p: UNBRACED_PENALTY });
    return {
        label: braced || sup.supported ? tr('DH2.Brace.Braced') : `${UNBRACED_PENALTY}`,
        text, ok: sup.supported, braced,
        canToggle: !!actor.isOwner && !!item.system.equipped && (braced || !sup.supported),
        button: braced ? tr('DH2.Brace.Release') : tr('DH2.Brace.Button'),
    };
}

/** A backpack / combat vest in the list: what it adds to the carrying capacity, and whether it is the active one */
function containerView(actor, item) {
    const sp = spec(item);
    if (!sp) return null;
    const active = containerLoad(actor).container?.id === item.id;
    return {
        label: tr('DH2.Container.Bonus', { n: sp.capacity }),
        text: tr(active ? 'DH2.Container.Active' : 'DH2.Container.Inactive', { n: sp.capacity }),
        active,
    };
}

function deviceView(item) {
    const spec = deviceSpec(item.name);
    if (!spec) return null;
    const v = viewAt(spec, item.getFlag(SYSTEM_ID, DEVICE_FLAG), Number(game.time?.worldTime) || 0);
    const statusLabel = { on: tr('DH2.Sheet.Gear.DeviceOn'), off: tr('DH2.Sheet.Gear.DeviceOff'), empty: tr('DH2.Sheet.Gear.DeviceEmpty') }[v.status];
    return { ...v, statusLabel, canEdit: !!item.parent?.isOwner };
}

/** The own containers of the character (item type storageLocation): what is inside, without encumbrance */
export function buildStores(actor) {
    const all = [...actor.items].filter((i) => !i.isNestedItem?.());
    const owner = !!actor.isOwner;
    const stores = all.filter((i) => isStore(i));
    const list = stores.map((s) => {
        const contents = all.filter((i) => stowedIn(i) === s.id);
        return {
            id: s.id, name: s.name, img: s.img, canEdit: owner, count: contents.length,
            weight: Math.round(contents.reduce((n, i) => n + i.totalWeight, 0) * 100) / 100,
            items: contents.map((i) => ({ id: i.id, name: i.name, img: i.img, qty: Number(i.system.quantity) || 1, stack: (Number(i.system.quantity) || 1) > 1, weight: Math.round(i.totalWeight * 100) / 100, canRetrieve: owner })).sort((a, b) => a.name.localeCompare(b.name)),
        };
    }).sort((a, b) => a.name.localeCompare(b.name));
    return { list, any: list.length > 0, canCreate: owner };
}

export function buildGear(actor) {
    // items in an own container are shown there, not in the groups
    const storeIds = new Set([...actor.items].filter((i) => !i.isNestedItem?.() && isStore(i)).map((i) => i.id));
    const storeView = buildStores(actor);
    const groups = GEAR_GROUPS.map((group) => ({
        ...group,
        label: st(`Groups.${group.id}`, group.label),
        items: actor.items
            .filter((item) => group.types.includes(item.type) && !item.isNestedItem?.() && !storeIds.has(stowedIn(item)))
            .map((item) => ({
                id: item.id,
                name: item.name,
                img: item.img,
                type: item.type,
                weight: item.totalWeight,
                quantity: quantityOf(item),
                stack: quantityOf(item) > 1 || item.system?.stack === true,
                // a stock of ammunition shows its rounds
                quantityText: item.system?.stack === true ? `${Number(item.system.stock) || 0} rounds` : tr('DH2.Transfer.Qty', { n: quantityOf(item) }),
                condition: conditionOf(item).state,
                conditionLabel: conditionOf(item).state === 'intact' ? '' : tr(`DH2.Loot.Condition.${conditionOf(item).state}`),
                canRepair: conditionOf(item).state === 'damaged' && !!actor.isOwner,
                canGive: TRANSFERABLE.includes(item.type) && !item.equipped && !!actor.isOwner,
                equipped: item.equipped,
                canStow: !!actor.isOwner && storeView.any && !item.system?.equipped && canStore(item, { id: '', type: 'storageLocation' }).ok,
                canEquip: ['weapon', 'armour', 'forceField', 'cybernetic', 'backpack'].includes(item.type) || 'equipped' in item.system,
                container: containerView(actor, item),
                isWeapon: item.type === 'weapon',
                heavy: heavyView(actor, item),
                brace: braceView(actor, item),
                inBackpack: item.isInBackpack,
                drug: drugView(actor, item),
                device: deviceView(item),
                special: specialView(item),
                craftsmanship: item.system.craftsmanship,
                hasDescription: hasDescription(item.system?.description),
                // active weapon qualities (nested attackSpecial items) with a line of flavour
                specials: [...(item.items ?? [])]
                    .filter((n) => n.type === 'attackSpecial' && (n.system?.enabled || n.system?.equipped))
                    .map((n) => {
                        const level = n.system?.hasLevel && Number(n.system?.level) > 0 ? ` (${n.system.level})` : '';
                        const fluff = specialFluff(n.name);
                        return { id: n.id, text: `${n.name}${level}`, fluff, tip: fluff ? `${n.name}${level} – ${fluff}` : `${n.name}${level}` };
                    }),
                // modifications installed in this item (nested items), with their state
                mods: [...(item.items ?? [])]
                    .filter((m) => m.type === 'weaponModification')
                    .map((m) => ({ id: m.id, name: m.name, on: !!(m.system?.equipped || m.system?.enabled) })),
            }))
            .sort((a, b) => a.name.localeCompare(b.name)),
    }));
    const enc = actor.encumbrance;
    return {
        solar: solarView(actor),
        holds: holdsOn(actor),
        stores: storeView,
        groups: groups.filter((g) => g.items.length),
        allGroups: GEAR_GROUPS.map((g) => ({ id: g.id, label: st(`Groups.${g.id}`, g.label) })),
        encumbrance: {
            value: Math.round(enc.value * 100) / 100,
            // the capacity of the character; in brackets the higher one with the active backpack / combat vest (and other gear that raises it)
            max: enc.base ?? enc.max,
            withBonus: enc.bonus > 0 ? enc.max : null,
            bonusText: enc.bonus > 0 ? [enc.container ? `${enc.container.name} +${enc.container.capacity}` : '', enc.carryBonusFrom].filter(Boolean).join(', ') : '',
            pct: percent(enc.value, enc.max),
            encumbered: enc.encumbered,
        },
    };
}

export async function buildTalentsAndTraits(actor) {
    const enrich = (text, item) =>
        foundry.applications.ux.TextEditor.implementation.enrichHTML(prettifyDescription(text ?? '', actor.psy?.rating ?? 0), {
            rollData: { actor, item, pr: actor.psy?.rating },
        });

    const talents = [];
    for (const item of actor.items.filter((i) => i.isTalent)) {
        talents.push({
            id: item.id,
            name: item.name,
            tier: item.system.tier,
            cost: item.system.cost,
            prerequisites: item.system.prerequisites,
            aptitudes: item.system.aptitudes,
            benefit: await enrich(item.system.benefit || item.system.description, item),
        });
    }
    talents.sort((a, b) => a.name.localeCompare(b.name));

    const traits = [];
    for (const item of actor.items.filter((i) => i.isTrait)) {
        traits.push({
            id: item.id,
            name: item.name,
            level: item.system.level,
            mindLock: !!game.user?.isGM && /^mind lock$/i.test(String(item.name ?? '').trim()),
            description: await enrich(item.system.description, item),
        });
    }
    // Unnatural characteristics that an effect adds (a psychic power, an Active Effect): shown as read-only rows, they are not items
    for (const key of CHARACTERISTIC_ORDER) {
        const c = actor.characteristics[key];
        const stored = actor._source?.system?.characteristics?.[key];
        if (!c || !stored) continue;
        const delta = toNumber(c.unnatural) - toNumber(stored.unnatural);
        if (delta <= 0) continue;
        const sources = [...(actor.effects ?? [])]
            .filter((e) => !e.disabled && e.changes?.some((ch) => ch.key === `system.characteristics.${key}.unnatural`))
            .map((e) => e.name);
        traits.push({
            id: '',
            derived: true,
            name: `Unnatural ${c.label}`,
            level: delta,
            description: `<p>Raised by ${sources.length ? sources.join(', ') : 'an effect'} for as long as it lasts: +${delta} Unnatural ${c.label} (bonus now ${c.bonus}). This row is not an item; it disappears with the effect.</p>`,
        });
    }
    traits.sort((a, b) => a.name.localeCompare(b.name));

    const aptitudes = actor.items
        .filter((i) => i.isAptitude)
        .map((i) => ({ id: i.id, name: i.name, img: i.img }))
        .sort((a, b) => a.name.localeCompare(b.name));

    return {
        talents,
        traits,
        aptitudes,
        abilities: actor.backgroundEffects?.abilities ?? [],
    };
}

const DISCIPLINE_ICONS = {
    Biomancy: 'fa-shield-halved',
    Telepathy: 'fa-eye',
    Telekinesis: 'fa-bolt',
    Pyromancy: 'fa-fire',
    Divination: 'fa-eye',
    'Void Frost': 'fa-snowflake',
    Minor: 'fa-eye',
    default: 'fa-wand-sparkles',
};

export function buildPsychic(actor) {
    const psy = actor.psy;
    const powers = actor.items
        .filter((i) => i.isPsychicPower)
        .map((item) => ({
            id: item.id,
            name: item.name,
            discipline: item.system.discipline,
            cost: item.system.cost,
            action: item.system.action,
            subtype: item.system.subtype,
            sustained: item.system.sustained,
            range: prettyRange(item.system.range, item.actor?.psy?.rating),
            prerequisite: item.system.prerequisite,
            damage: item.system.damage,
            penetration: item.system.penetration,
            attackType: item.system.attackType,
            icon: DISCIPLINE_ICONS[item.system.discipline] ?? DISCIPLINE_ICONS.default,
            subtitle: item.system.sustained && item.system.sustained !== 'No' ? 'Sustained' : (item.system.damage && item.system.damage !== 0 && item.system.damage !== '0' ? 'Attack' : (item.system.subtype ?? '')),
            hasEffect: hasEffect(item),
            effectLine: effectLine(item),
            canSustain: canSustain(item),
            activatable: canSustain(item) || hasEffect(item),
            active: !!item.getFlag(SYSTEM_ID, 'sustainedActive') || actor.effects.some((e) => e.getFlag(SYSTEM_ID, 'psyEffect')?.powerId === item.id),
            isAttack: !!item.system.damage && item.system.damage !== 0 && item.system.damage !== '0',
        }))
        .sort((a, b) => (a.discipline ?? '').localeCompare(b.discipline ?? '') || a.name.localeCompare(b.name));
    const disciplines = [...new Set(powers.map((p) => p.discipline).filter(Boolean))];
    const sustainedPowers = buildSustainedPowers(actor, powers);
    return {
        sustainedPowers,
        hasSustained: sustainedPowers.length > 0,
        rating: psy.rating,
        current: psy.currentRating,
        sustained: psy.sustained,
        class: psy.class,
        hasFocus: psy.hasFocus,
        isPsyker: psy.rating > 0 || powers.length > 0,
        powers,
        disciplines,
    };
}

/**
 * The powers that are currently sustained, in the order they are listed on the sheet.
 * `effectText` shows what the power changes at the psy rating it was manifested with.
 */
export function buildSustainedPowers(actor, powers) {
    return powers
        .filter((p) => p.active)
        .map((p) => {
            const item = actor.items.get(p.id);
            const effect = actor.effects.find((e) => e.getFlag(SYSTEM_ID, 'psyEffect')?.powerId === p.id);
            const pr = effect?.getFlag(SYSTEM_ID, 'psyEffect')?.pr ?? actor.psy.rating;
            return {
                id: p.id,
                name: p.name,
                discipline: p.discipline,
                sustainAction: p.sustained,
                pr,
                effectText: p.hasEffect && item ? describeEffects(item, pr) : '',
            };
        });
}

export function buildDevelopment(actor) {
    const xp = actor.experience ?? {};
    const log = getExperienceLog(actor)
        .slice()
        .sort((a, b) => b.timestamp - a.timestamp)
        .map((entry) => ({
            ...entry,
            date: new Date(entry.timestamp).toLocaleString(game.i18n.lang),
            isSpend: entry.type === 'spend',
            isRefund: entry.type === 'refund',
            isRefunded: !!entry.refunded,
            canRollback: entry.type === 'spend' && !entry.refunded,
            hasPurchase: !!entry.purchase,
        }));
    return {
        total: xp.total ?? 0,
        used: xp.used ?? 0,
        available: xp.available ?? (xp.total ?? 0) - (xp.used ?? 0),
        calculatedTotal: xp.calculatedTotal ?? 0,
        spentCharacteristics: xp.spentCharacteristics ?? 0,
        spentSkills: xp.spentSkills ?? 0,
        spentTalents: xp.spentTalents ?? 0,
        spentPsychicPowers: xp.spentPsychicPowers ?? 0,
        spentElite: xp.spentElite ?? 0,
        pct: percent(xp.used, xp.total),
        mismatch: (xp.calculatedTotal ?? 0) !== (xp.used ?? 0),
        log,
    };
}

export function buildRelations(actor) {
    const map = (item) => ({ id: item.id, name: item.name, img: item.img, type: item.type });
    return {
        peers: actor.items.filter((i) => i.type === 'peer').map(map),
        enemies: actor.items.filter((i) => i.type === 'enemy').map(map),
        journal: actor.items.filter((i) => i.type === 'journalEntry').map(map),
    };
}

export function buildCombatProfile(actor, skills) {
    const find = (id) => skills.find((s) => s.id === id);
    const c = actor.characteristics;
    return {
        initiativeBase: actor.initiative.base,
        initiativeBonus: actor.initiative.bonus,
        initiativeCharacteristic: c[actor.initiative.characteristic]?.short,
        movement: actor.movement,
        movementNote: actor.system?.movementNote ?? '',
        dodge: find('dodge')?.total,
        parry: find('parry')?.total,
        strengthBonus: c.strength.bonus,
        toughnessBonus: c.toughness.bonus,
        weaponSkill: c.weaponSkill.total,
        ballisticSkill: c.ballisticSkill.total,
        wounds: actor.wounds,
        size: actor.size,
    };
}

export function buildCriticalInjuries(actor) {
    return actor.items
        .filter((i) => i.type === 'criticalInjury')
        .map((i) => ({ id: i.id, name: i.name, img: i.img, part: i.system.part, type: i.system.type }));
}

/**
 * Overview of the next advance of every characteristic and skill with aptitudes, matches and price.
 * The calculation lives in rules/advancement.mjs; this only shapes it for the template.
 */
export function buildProgression(actor) {
    const quotes = buildQuotes(actor);
    const shape = (q) => ({
        kind: q.kind,
        key: q.key,
        label: q.label,
        short: q.short ?? q.label,
        from: q.fromName,
        to: q.toName,
        maxed: q.maxed,
        advanceable: q.advanceable && !q.maxed,
        cost: q.cost,
        valueFrom: q.valueFrom ?? null,
        valueTo: q.valueTo ?? null,
        matches: q.matches,
        required: q.required.join(' + '),
        detail: describeQuote(q),
    });
    return {
        characteristics: quotes.characteristics.map(shape),
        skills: quotes.skills.map(shape),
        aptitudes: quotes.aptitudes,
    };
}

/**
 * The four counters next to the characteristics. The value is shown inside the symbol, the maximum (where there is
 * one) stays in the data and is only shown as tooltip.
 */
export function buildStatusTiles(actor) {
    const r = Object.fromEntries(buildResources(actor).map((res) => [res.id, res]));
    const withMax = (res, label) => `${label} ${res.value}${res.max ? ' / ' + res.max : ''}`;
    return [
        { id: 'fatigue', label: st('Res.Fatigue', 'Fatigue'), path: 'system.fatigue.value', value: r.fatigue.value, max: r.fatigue.max, tooltip: `${withMax(r.fatigue, 'Fatigue')}${fatigueStateOf(actor).ignored ? ` · effect as ${fatigueStateOf(actor).value} (the first level has no effect)` : ''}${fatigueOrigin(actor.bio).thresholdToughnessExtra ? ' · limit includes +2 Toughness Bonus (Outcast)' : ''}`, level: fatigueStateOf(actor).level, effective: fatigueStateOf(actor).value, hasEffective: fatigueStateOf(actor).ignored > 0 },
        {
            id: 'fate',
            label: st('Res.Fate', 'Fate'),
            path: 'system.fate.value',
            value: r.fate.value,
            max: r.fate.max,
            maxPath: 'system.fate.max',
            tooltip: withMax(r.fate, 'Fate'),
        },
        (() => {
            const track = trackOf(r.corruption.value);
            const next = nextThresholds(r.corruption.value);
            const open = (actor.getFlag?.(SYSTEM_ID, 'corruptionTrack')?.queue ?? []).length;
            return { id: 'corruption', label: st('Res.Corruption', 'Corruption'), path: 'system.corruption', value: r.corruption.value, max: null, track: track.en, trackColor: track.color, openTests: open, tooltip: `Corruption ${r.corruption.value} · ${track.en}${track.malignancy === null ? '' : ` · Malignancy test ${track.malignancy >= 0 ? '+' : ''}${track.malignancy}`} · next Malignancy test at ${next.malignancy}, next Mutation test at ${next.mutation}${open ? ` · ${open} open test${open === 1 ? '' : 's'}` : ''} · ${r.corruption.note}` };
        })(),
        {
            id: 'insanity',
            label: st('Res.Insanity', 'Insanity'),
            path: 'system.insanity',
            value: r.insanity.value,
            max: null,
            tooltip: `Insanity ${r.insanity.value} · ${r.insanity.note}${actor.bio?.background === 'Exorcised' ? ` · counts as ${fearInsanityBonus(actor.bio, actor.system.insanityBonus)} for avoiding Fear Tests (Exorcised)` : ''}`,
            garden: actor.bio?.homeWorld === 'Garden World',
        },
    ];
}

/** Enriched description of every power (inline rolls like [[@pr/2]] use the psy rating of the actor) */
export async function enrichPowerDescriptions(actor, powers) {
    const enrich = foundry.applications.ux.TextEditor.implementation.enrichHTML;
    // all powers at once: the sheet waits for the slowest one, not for the sum of them (a sheet with many powers redraws on every change)
    await Promise.all(
        powers.map(async (p) => {
            const item = actor.items.get(p.id);
            p.descriptionHtml = await enrich(prettifyDescription(item?.system?.description ?? '', actor.psy?.rating ?? 0, item?.name), { rollData: { actor, item, pr: actor.psy?.rating ?? 0 } });
        }),
    );
}

/**
 * Small values of the overview: body armour, the lists of the "Quick Info" column and whether any effect exists.
 * Needs the result of buildTalentsAndTraits().
 */
export function buildOverview(actor, dossier, effects = []) {
    const body = dossier.armour?.find((z) => z.key === 'body');
    const names = (list, max) => {
        const sorted = list.map((x) => x.name).sort((a, b) => a.localeCompare(b));
        return sorted.length > max ? [...sorted.slice(0, max), `+ ${sorted.length - max} more`] : sorted;
    };
    return {
        armour: body ? body.total : '—',
        influence: actor.characteristics?.influence?.total ?? '—',
        aptitudeText: (dossier.aptitudes ?? []).map((a) => a.name).join(', ') || '—',
        talents: names(dossier.talents ?? [], 6),
        traits: names(dossier.traits ?? [], 6),
        hasEffects: effects.length > 0 || !!dossier.psychic?.sustainedPowers?.length,
    };
}

/** Primary Hand / Off Hand: the choices and why a choice does not count (two-handed weapons occupy both hands) */
export function buildHands(actor, weapons) {
    const h = handsOfActor(actor, SYSTEM_ID);
    const options = weapons.filter((w) => w.equipped && !w.innate).map((w) => ({ id: w.id, name: w.name }));
    // per weapon row: the hand the weapon is in and what can be chosen for it
    const byId = Object.fromEntries(h.weapons.filter((w) => w.equipped).map((w) => [w.id, { value: handOfWeapon(h, w), oneHanded: w.oneHanded }]));
    return { primary: h.stored.primary ?? '', off: h.stored.off ?? '', options, notes: h.notes, byId };
}
