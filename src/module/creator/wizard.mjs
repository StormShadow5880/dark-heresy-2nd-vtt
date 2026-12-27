/**
 * The character creation wizard (ApplicationV2). It only edits the creation draft (draft.mjs) and shows what
 * character.mjs computes from it; the rules live there, not here.
 */
import { MAX_SKILL_RANK, characteristicBonus, kulLoreRanks } from '../rules/origin-grants.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { markTooltips } from '../ui/tooltips.mjs';
import { aptitudeName, buildQuotes, describeQuote, num } from '../rules/advancement.mjs';
import { readableSkillName, trainingText } from '../rules/skill-training.mjs';
import { isDlc, sourceLabel } from '../rules/sources.mjs';
import { differences, homeworldGroups, typeIdOf } from './homeworld-groups.mjs';
import { BACKGROUNDS, CHARACTERISTICS, HOMEWORLDS, POINT_BUY, ROLES, byId } from './data.mjs';
import { STEPS, computeCharacter, newDraft, replayAdvances, stepBlockers, stepStatus } from './character.mjs';
import { adoptHouseRule, applyFormData, characteristicsRule, logEvent, markStepDone, pruneChoices, rerollCharacteristic, resetAssignment, revalidateAdvances, setBackground, setCharacteristicRoll, setHomeWorld, setRole, swapCharacteristics, upgradeDraft } from './draft.mjs';
import { characteristicFormula, characteristicKind, evaluatePointBuy, pointBuyBase, rollBase } from './rules.mjs';
import { createCompendiumResolver, finalizeCharacter } from './finalize.mjs';
import { aptitudeId, talentQuote } from '../rules/advancement.mjs';
import { choiceInfoHtml } from './info.mjs';
import { loadStartSolar } from './start-solar-loader.mjs';
import { GUIDE_MODES, boxState, guideForStep, normalizeOpenMap, tipHtml } from './guide.mjs';
import { TOOLTIP_CLASS } from '../ui/tooltips.mjs';

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const DRAFT_FLAG = 'creatorDraft';

export const CREATOR_SETTINGS = { startingXp: 'creator-starting-xp', veteran: 'creator-veteran', random: 'creator-random', guide: 'creator-guide', guideOpen: 'creator-guide-open' };

/** Translator of the guide: localize or format a key of the language files */
const guideT = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/** Rolls dice with Foundry's roll engine; the result is also shown to the roller in the chat as documentation */
export async function rollDice(formula, flavor) {
    const roll = await new Roll(formula).evaluate();
    try {
        await roll.toMessage({ flavor: `Forging an agent: ${flavor}`, speaker: { alias: 'The Dossier' } }, { rollMode: 'selfroll' });
    } catch (error) {
        console.warn('Creator | roll could not be posted', error);
    }
    return roll.dice.flatMap((d) => d.results.map((r) => r.result));
}

const LEGACY_KIND_TEXT = { normal: '2d10', positive: '3d10, best two', negative: '3d10, worst two' };
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class CharacterCreator extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: 'dh-character-creator',
        tag: 'form',
        classes: ['dh-ui', 'dh-creator'],
        window: { title: 'Forge an Agent', icon: 'fa-solid fa-user-plus', resizable: true },
        position: { width: 1240, height: 780 },
        form: { handler: CharacterCreator.#onSubmit, submitOnChange: true, closeOnSubmit: false },
        actions: {
            goStep: CharacterCreator.#onGoStep,
            next: CharacterCreator.#onNext,
            back: CharacterCreator.#onBack,
            saveDraft: CharacterCreator.#onSaveDraft,
            restart: CharacterCreator.#onRestart,
            cancel: CharacterCreator.#onCancel,
            selectHomeWorld: CharacterCreator.#onSelectHomeWorld,
            selectHomeWorldType: CharacterCreator.#onSelectHomeWorldType,
            selectBackground: CharacterCreator.#onSelectBackground,
            selectRole: CharacterCreator.#onSelectRole,
            randomPick: CharacterCreator.#onRandomPick,
            rollCharacteristic: CharacterCreator.#onRollCharacteristic,
            rollAll: CharacterCreator.#onRollAll,
            reroll: CharacterCreator.#onReroll,
            swapChar: CharacterCreator.#onSwapChar,
            resetDice: CharacterCreator.#onResetDice,
            adoptRule: CharacterCreator.#onAdoptRule,
            pointBuy: CharacterCreator.#onPointBuy,
            rollVital: CharacterCreator.#onRollVital,
            rollConsequence: CharacterCreator.#onRollConsequence,
            buy: CharacterCreator.#onBuy,
            buyTalent: CharacterCreator.#onBuyTalent,
            removeAdvance: CharacterCreator.#onRemoveAdvance,
            toggleLog: CharacterCreator.#onToggleLog,
            toggleGuide: CharacterCreator.#onToggleGuide,
            openGuide: CharacterCreator.#onOpenGuide,
            guideTip: CharacterCreator.#onGuideTip,
            choiceInfo: CharacterCreator.#onChoiceInfo,
            finalize: CharacterCreator.#onFinalize,
        },
    };

    static PARTS = { body: { template: 'systems/dark-heresy-2nd/templates/creator/creator.hbs', scrollable: ['.creator__main'] } };

    step = 'welcome';
    showLog = false;
    talentIndex = null;
    startSolar = null;
    busy = false;

    constructor(options = {}) {
        super(options);
        this.draft = upgradeDraft(game.user.getFlag(SYSTEM_ID, DRAFT_FLAG) ?? newDraft());
        this.resumed = !!game.user.getFlag(SYSTEM_ID, DRAFT_FLAG);
        if (this.draft.currentStep) this.step = this.draft.currentStep;
    }

    /** Open the wizard (one per user) */
    static open() {
        const existing = foundry.applications.instances.get('dh-character-creator');
        if (existing) return existing.bringToFront();
        return new CharacterCreator().render({ force: true });
    }

    get env() {
        return {
            startingXp: num(game.settings.get(SYSTEM_ID, CREATOR_SETTINGS.startingXp), 1000),
            systemDefaults: foundry.utils.deepClone(game.model.Actor.acolyte),
            startSolar: this.startSolar ?? null,
        };
    }

    get expert() {
        return this.draft.mode === 'expert' && game.user.isGM;
    }

    /* -------------------------------------------- */
    /*  Context                                     */
    /* -------------------------------------------- */

    async _prepareContext() {
        const env = this.env;
        const draft = this.draft;
        const state = computeCharacter(draft, env);
        const status = stepStatus(state, draft);
        const sim = await replayAdvances(state, draft, env);
        const stepIndex = STEPS.findIndex((s) => s.id === this.step);
        // furthest step the player may open: every step before it is complete (optional steps count as complete)
        let reachable = 0;
        for (let i = 0; i < STEPS.length - 1; i++) {
            if (status[STEPS[i].id]) reachable = i + 1;
            else break;
        }
        if (this.expert) reachable = STEPS.length - 1;
        const steps = STEPS.map((s, i) => ({
            ...s,
            index: i + 1,
            current: s.id === this.step,
            done: !!status[s.id] && i < stepIndex + 1 && (s.optional ? draft.completedSteps.includes(s.id) : true),
            complete: !!status[s.id],
            locked: i > reachable,
        }));
        const current = STEPS[stepIndex];
        const choices = state.choices.map((c) => ({
            ...c,
            options: c.options.map((o) => ({ ...o, selected: o.value === c.value })),
            textValue: c.text ? (draft.choices[c.id] ?? '') : undefined,
        }));
        this.choiceIndex = new Map(choices.map((c) => [c.id, c]));
        const choicesFor = (...ids) => choices.filter((c) => ids.includes(c.step));

        const context = {
            infoLabel: guideT('DH2.Creator.Info.Button'),
            expert: this.expert,
            isGM: game.user.isGM,
            resumed: this.resumed,
            steps,
            step: this.step,
            at: Object.fromEntries(STEPS.map((s) => [s.id, s.id === this.step])),
            stepLabel: current.label,
            optional: !!current.optional,
            canBack: stepIndex > 0,
            canNext: stepIndex < STEPS.length - 1 && (this.expert || status[current.id] || current.optional),
            isLast: stepIndex === STEPS.length - 1,
            blockers: this.expert ? [] : (stepBlockers(state, draft)[this.step] ?? []),
            progress: Math.round((steps.filter((s) => s.complete && s.id !== 'review').length / (STEPS.length - 1)) * 100),
            draft,
            state,
            summary: this.#summary(state, sim.actor),
            mode: draft.mode,
            veteranAllowed: !!game.settings.get(SYSTEM_ID, CREATOR_SETTINGS.veteran),
            randomAllowed: !!game.settings.get(SYSTEM_ID, CREATOR_SETTINGS.random) || game.user.isGM,
            startingXp: env.startingXp,
            showLog: this.showLog,
            log: [...draft.log].reverse().slice(0, 40).map((e) => ({ ...e, date: new Date(e.time).toLocaleTimeString() })),
            overrides: draft.overrides,
        };

        // two steps: the type of home world, then (where it has variants) the general variant or a specific world
        const skillLabel = (key) => readableSkillName(key, this.env.systemDefaults?.skills?.[key]?.label);
        const hwCard = (h) => ({
            ...h,
            skillText: (h.skills ?? []).map((k) => `${skillLabel(k.skill)}${k.spec ? ` (${k.spec})` : ''}: ${trainingText(k.ranks ?? 1)}`),
            selected: h.id === draft.homeWorldId,
            positiveText: h.positive.map(label).join(', '),
            negativeText: label(h.negative),
            bookLabel: sourceLabel(h.bookPage),
            dlc: isDlc(h.bookPage),
        });
        const hwGroups = homeworldGroups(HOMEWORLDS);
        const currentTypeId = this.hwType ?? typeIdOf(HOMEWORLDS, draft.homeWorldId);
        const typeCard = (g) => ({
            id: g.type.id,
            name: g.type.name,
            bookLabel: sourceLabel(g.type.bookPage),
            dlc: isDlc(g.type.bookPage),
            variantCount: g.variants.length,
            current: g.type.id === currentTypeId,
            chosen: g.type.id === typeIdOf(HOMEWORLDS, draft.homeWorldId),
        });
        const cards = hwGroups.map(typeCard);
        context.hwTypeSections = [
            { title: 'The Worlds of the Imperium', types: cards.filter((c) => !c.dlc) },
            { title: 'Far Reaches and Forgotten Places', types: cards.filter((c) => c.dlc) },
        ].filter((x) => x.types.length);
        const hwCurrent = hwGroups.find((g) => g.type.id === currentTypeId);
        context.hwStage2 = hwCurrent
            ? {
                  typeName: hwCurrent.type.name,
                  hasVariants: hwCurrent.variants.length > 0,
                  entries: [hwCurrent.type, ...hwCurrent.variants].map((h, i) => ({
                      ...hwCard(h),
                      isGeneral: i === 0,
                      parent: h.parent,
                      diffs: i === 0 ? [] : differences(hwCurrent.type, h, label),
                      sameValues: i > 0 && differences(hwCurrent.type, h, label).length === 0,
                  })),
              }
            : null;
        // status line and preview: what is chosen and what is still missing
        const hwSelected = hwCurrent ? context.hwStage2.entries.find((e) => e.selected) ?? null : null;
        context.hwPreview = hwSelected;
        context.hwStatus = !hwCurrent
            ? { state: 'none', text: 'Where were you born? Choose the kind of world.' }
            : hwSelected
              ? { state: 'done', text: `Born on ${hwSelected.name}${hwSelected.parent ? ` (${hwSelected.parent})` : ''}.` }
              : { state: 'half', text: `A ${hwCurrent.type.name}, then. Now name your birthplace below: the common kind, or one of its ${hwCurrent.variants.length} particular places.` };
        context.hwChoices = choicesFor('homeworld');
        context.consequences = state.consequences.map((c) => ({ ...c, derivedText: c.derive === 'kul-lore' ? (() => { const k = kulLoreRanks(characteristicBonus(sim.actor.system.characteristics.intelligence)); return `With your characteristics now: Intelligence Bonus ${characteristicBonus(sim.actor.system.characteristics.intelligence)} → ${k.ranks} rank${k.ranks === 1 ? '' : 's'}${k.capped ? ` (half the bonus is ${k.wanted}, the maximum rank is ${MAX_SKILL_RANK}: the ranks are capped, check with the GM)` : ''}. The final value is calculated when you finish.`; })() : '', canRoll: c.status === 'open' && !!c.formula, resultText: c.result ? `${c.result.formula}: ${c.result.dice.join(' + ')}${c.result.total !== c.result.dice.reduce((a, b) => a + b, 0) ? ` → ${c.result.total}` : ''}` : '' }));
        context.backgrounds = BACKGROUNDS.map((b) => ({
            ...b,
            selected: b.id === draft.backgroundId,
            skillText: b.skills.map((s) => (s.pick ? 'Scholastic Lore (your pick)' : s.options.map((o) => `${skillName(o.skill)}${o.spec ? ` (${o.spec})` : ''}`).join(' / '))).join('; '),
            talentText: b.talents.map((t) => (t.options ? t.options.map((p) => p.map((x) => `${x.talent} (${x.spec})`).join(' + ')).join(' or ') : `${t.talent}${t.spec ? ` (${t.spec})` : ''}`)).join('; '),
            aptitudeText: b.aptitudeChoice.join(' or '),
            bookLabel: sourceLabel(b.bookPage),
            dlc: isDlc(b.bookPage),
        }));
        context.bgChoice = choices.find((c) => c.id === 'bg-apt');
        context.roles = ROLES.map((r) => ({
            ...r,
            selected: r.id === draft.roleId,
            aptitudeText: r.aptitudes.join(', '),
            talentText: r.talentOptions.map((t) => t.needsSpec ?? `${t.talent}${t.spec ? ` (${t.spec})` : ''}`).join(' or '),
            bookLabel: sourceLabel(r.bookPage),
            dlc: isDlc(r.bookPage),
        }));
        context.roleChoices = choicesFor('role');
        context.aptitudeChoices = choicesFor('aptitudes');
        context.skillChoices = choicesFor('skills');
        context.vitalChoices = choicesFor('vitals');
        context.equipmentChoices = choicesFor('equipment');
        context.skillList = Object.entries(state.skills).flatMap(([key, s]) => [
            ...(s.advance ? [{ name: skillLabel(key), rank: trainingText(s.advance) }] : []),
            ...Object.values(s.specs).map((sp) => ({ name: `${skillLabel(key)} (${sp.label})`, rank: trainingText(sp.advance) })),
        ]);

        // characteristics
        const gen = draft.characteristics;
        const kinds = state.kinds;
        const pb = evaluatePointBuy(gen.points, kinds);
        context.method = gen.method;
        context.veteran = !!gen.veteran;
        context.rerollUsed = gen.rerollUsed;
        context.pointBuy = { ...pb, total: POINT_BUY.points };
        const rule = characteristicsRule(draft);
        context.legacyRule = rule === 'legacy';
        context.swapping = this.swapFrom ?? null;
        context.dice = Object.fromEntries(['Hint', 'Tip', 'Reset', 'Base', 'Roll', 'Home', 'Total', 'LegacyNote', 'Adopt'].map((k) => [k.toLowerCase(), guideT(`DH2.Creator.Dice.${k}`)]));
        context.canResetDice = !!Object.keys(gen.assign ?? {}).length;
        context.chars = CHARACTERISTICS.map((c) => {
            const kind = kinds[c.key];
            // house rule: the result this characteristic uses now (a swap moves results between characteristics)
            const row = state.rows?.[c.key];
            const roll = rule === 'legacy' ? gen.rolls[c.key] : row ? gen.rolls[row.id] : null;
            const value = state.characteristics[c.key];
            const other = row ? value - row.value : 0;
            return {
                ...c,
                kind,
                formula: rule === 'legacy' ? LEGACY_KIND_TEXT[kind] : '2d10',
                dice: roll?.dice?.join(rule === 'legacy' ? ', ' : ' + ') ?? '',
                diceSum: row?.sum ?? null,
                modifier: row?.modifier ?? 0,
                modifierText: row?.modifier ? (row.modifier > 0 ? `+${row.modifier}` : `−${-row.modifier}`) : '–',
                modifierClass: row?.modifier > 0 ? 'pos' : row?.modifier < 0 ? 'neg' : '',
                otherText: other ? (other > 0 ? `+${other}` : `${other}`) : '',
                calcText: row ? `${row.base} + ${row.dice.join(' + ')}${row.modifier ? ` ${row.modifier > 0 ? '+' : '−'} ${Math.abs(row.modifier)}` : ''}${other ? ` ${other > 0 ? '+' : '−'} ${Math.abs(other)}` : ''} = ${value}` : '',
                rolled: !!roll,
                canSwap: rule === 'two-d10' && !!roll,
                swapFrom: this.swapFrom === c.key,
                previous: roll?.previous?.join(', '),
                value,
                canReroll: !!roll && !gen.rerollUsed,
                points: gen.points?.[c.key] ?? 0,
                base: gen.method === 'pointbuy' ? pointBuyBase(kind) : rollBase(gen.veteran),
                max: POINT_BUY.max,
            };
        });

        // vitals
        context.vitals = {
            fate: state.fate,
            divination: state.divination,
            divinationNotes: state.divinationNotes,
            fateRoll: draft.fate.roll,
            divinationRoll: draft.divination.roll,
            hasHomeWorld: !!state.homeWorld,
        };

        // elite
        context.elite = {
            psyker: state.elite.includes('Psyker'),
            sanctioned: state.psy?.sanctioned,
            corruptionPending: !!state.corruptionPending,
            corruption: state.corruption,
        };

        // experience
        const quotes = buildQuotes(sim.actor);
        const available = num(sim.actor.system.experience.total) - num(sim.actor.system.experience.used);
        const row = (q) => ({ ...q, detail: describeQuote(q), buyable: q.advanceable && !q.maxed && q.cost != null && q.cost <= available });
        context.xp = {
            total: sim.actor.system.experience.total,
            spent: sim.actor.system.experience.used,
            available,
            characteristics: quotes.characteristics.map(row),
            skills: quotes.skills.map(row),
            purchases: sim.applied.map((a, i) => ({ index: i, label: `${a.quote.label}: ${a.quote.fromName} → ${a.quote.toName}`, cost: a.quote.cost })),
            failed: sim.failed.map((f) => ({ label: f.adv.key, errors: f.errors.join(' '), index: this.draft.advances.indexOf(f.adv) })),
            talents: this.talentIndex ?? [],
            talentsLoaded: !!this.talentIndex,
        };

        // equipment hints: items that the compendium does not know, weapon training
        context.equipment = state.equipment.map((e) => ({ ...e, text: `${e.name}${e.quantity > 1 ? ` ×${e.quantity}` : ''}` }));

        // review
        context.review = {
            ready: status.review || this.expert,
            checklist: STEPS.filter((s) => s.id !== 'review').map((s) => ({ label: s.label, done: !!status[s.id], optional: !!s.optional })),
            warnings: [...state.warnings, ...sim.failed.map((f) => `${f.adv.key}: no longer possible with your characteristics (${f.errors.join(' ')}). Swap back or remove it before you seal the dossier.`)],
        };
        context.bio = draft.biography ?? {};
        this.#prepareGuide(context, state, sim, quotes);
        return context;
    }

    /** Guide of the creation: explanations only, built from the data that is already there (nothing is changed or calculated again) */
    #prepareGuide(context, state, sim, quotes) {
        const mode = GUIDE_MODES.includes(game.settings.get(SYSTEM_ID, CREATOR_SETTINGS.guide)) ? game.settings.get(SYSTEM_ID, CREATOR_SETTINGS.guide) : 'modal';
        const chars = {};
        for (const c of CHARACTERISTICS) {
            const v = sim.actor.system.characteristics?.[c.key];
            const total = Number(v?.total);
            chars[c.key] = Number.isFinite(total) && total > 0 ? total : state.characteristics[c.key];
        }
        const byKey = (list) => Object.fromEntries(list.map((q) => [q.key, q]));
        this.guideCtx = {
            chars,
            owned: new Set(state.aptitudes.map((a) => aptitudeId(a.name)).filter(Boolean)),
            quotes: { char: byKey(quotes.characteristics), skill: byKey(quotes.skills.filter((q) => q.kind === 'skill')), spec: byKey(quotes.skills.filter((q) => q.kind === 'spec')) },
            talents: this.talentIndex ?? [],
            fate: state.fate ? { threshold: state.fate.threshold, current: state.fate.current } : null,
            sampleValue: chars.intelligence ?? chars.agility ?? null,
            xp: { total: sim.actor.system.experience.total, spent: sim.actor.system.experience.used, available: num(sim.actor.system.experience.total) - num(sim.actor.system.experience.used) },
            sim: sim.actor,
        };
        const open = normalizeOpenMap(game.settings.get(SYSTEM_ID, CREATOR_SETTINGS.guideOpen));
        const bs = boxState(mode, open, this.step);
        const box = guideForStep(this.step, this.guideCtx, guideT);
        context.guide = box && bs.visible ? { ...box, ...bs, label: guideT('DH2.Creator.Guide.Ui.Info'), glossary: guideT('DH2.Creator.Guide.Ui.Glossary') } : { visible: false };
        context.guideMode = { label: guideT('DH2.Creator.Guide.Ui.ModeLabel'), hint: guideT('DH2.Creator.Guide.Ui.ModeHint'), value: mode, options: GUIDE_MODES.map((m) => ({ value: m, label: guideT(`DH2.Creator.Guide.Ui.Mode${m[0].toUpperCase()}${m.slice(1)}`), selected: m === mode })) };
    }

    #summary(state, simActor) {
        const chars = CHARACTERISTICS.map((c) => ({ short: c.short, value: state.characteristics[c.key] ?? '–', kind: state.kinds?.[c.key] }));
        return {
            name: this.draft.biography?.name || 'Nameless agent',
            homeWorld: state.homeWorld?.name ?? '–',
            background: state.background?.name ?? '–',
            role: state.role?.name ?? '–',
            chars,
            fate: state.fate?.threshold ?? '–',
            aptitudes: state.aptitudes.map((a) => a.name),
            xp: num(simActor.system.experience.total) - num(simActor.system.experience.used),
        };
    }

    async _onRender() {
        this.#setupGuide();
        markTooltips(this.element);
        if (this.step === 'xp' && !this.talentIndex) this.#loadTalents();
    }

    /** Original texts of talents and traits from the compendium for the choice explanation (loaded once, by lower case name) */
    async #infoSources() {
        if (this.infoSources) return this.infoSources;
        const load = async (name, fields) => {
            const pack = game.packs.get(`${SYSTEM_ID}.${name}`);
            const map = new Map();
            if (pack) for (const e of await pack.getIndex({ fields })) map.set(String(e.name).toLowerCase(), e.system ?? {});
            return map;
        };
        this.infoSources = {
            talents: await load('talents', ['system.benefit', 'system.prerequisites', 'system.aptitudes']),
            traits: await load('traits', ['system.description']),
        };
        return this.infoSources;
    }

    /** The explanation of one choice in a window of its own: what the entries are about, to judge what to pick */
    static async #onChoiceInfo(event, target) {
        const choice = this.choiceIndex?.get(target.dataset.choice);
        if (!choice) return;
        const sources = await this.#infoSources();
        const dialog = new DialogV2({
            window: { title: choice.label, icon: 'fa-solid fa-circle-info' },
            position: { width: 520 },
            classes: ['dh-guide-modal', 'dh-choice-info'],
            content: `<div class="choice-info__body">${choiceInfoHtml(choice, sources, this.guideCtx, guideT)}</div>`,
            buttons: [{ action: 'close', label: guideT('DH2.Creator.Info.Close'), icon: 'fa-solid fa-check', default: true }],
            rejectClose: false,
            modal: true,
        });
        await dialog.render({ force: true });
    }

    async #loadTalents() {
        const pack = game.packs.get(`${SYSTEM_ID}.talents`);
        const index = pack ? await pack.getIndex({ fields: ['img', 'system.aptitudes', 'system.tier', 'system.prerequisites'] }) : [];
        this.talentIndex = [...index]
            .map((e) => ({ id: e._id, name: e.name, img: e.img, aptitudes: e.system?.aptitudes ?? '', tier: e.system?.tier ?? 0, prerequisites: e.system?.prerequisites ?? '' }))
            .sort((a, b) => a.name.localeCompare(b.name));
        this.render();
    }

    /* -------------------------------------------- */
    /*  State changes                               */
    /* -------------------------------------------- */

    async #changed({ revalidate = true, prune = true } = {}) {
        if (prune) pruneChoices(this.draft, this.env);
        const failed = revalidate ? await revalidateAdvances(this.draft, this.env) : [];
        this.draft.currentStep = this.step;
        await game.user.setFlag(SYSTEM_ID, DRAFT_FLAG, this.draft); // autosave
        this.render();
        this.#reportFailed(failed, this.#tried);
        this.#tried = null;
        return failed;
    }

    #tried = null;

    /** Tells the player which purchases did not work and why (the chronicle alone is easy to overlook): the one just tried, or earlier ones that a changed decision made impossible */
    #reportFailed(failed, tried = null) {
        for (const f of failed) {
            const reason = f.errors.join(' ');
            const key = f.adv === tried ? 'DH2.Creator.PurchaseRefused' : 'DH2.Creator.PurchaseDropped';
            ui.notifications.warn(game.i18n.format(key, { name: f.adv.key, reason }), { permanent: f.adv === tried });
        }
    }

    static async #onSubmit(event, form, formData) {
        // FormDataExtended#object has flat names ("c.bg-apt"), applyFormData reads them
        applyFormData(this.draft, formData.object, {
            isGM: game.user.isGM,
            veteranAllowed: !!game.settings.get(SYSTEM_ID, CREATOR_SETTINGS.veteran),
            expert: this.expert,
        });
        await this.#changed();
    }

    static async #onGoStep(event, target) {
        this.step = target.dataset.step;
        await this.#changed({ revalidate: false });
    }

    static async #onNext() {
        markStepDone(this.draft, this.step);
        const i = STEPS.findIndex((s) => s.id === this.step);
        this.step = STEPS[Math.min(STEPS.length - 1, i + 1)].id;
        await this.#changed({ revalidate: false });
    }

    static async #onBack() {
        const i = STEPS.findIndex((s) => s.id === this.step);
        this.step = STEPS[Math.max(0, i - 1)].id;
        await this.#changed({ revalidate: false });
    }

    static async #onSaveDraft() {
        await game.user.setFlag(SYSTEM_ID, DRAFT_FLAG, this.draft);
        ui.notifications.info('Dossier kept. Your story waits for you.');
    }

    static async #onRestart() {
        const ok = await DialogV2.confirm({ window: { title: 'Start over' }, content: '<p>Burn this draft and begin anew?</p>', rejectClose: false, modal: false });
        if (!ok) return;
        this.draft = newDraft();
        this.step = 'welcome';
        this.resumed = false;
        await game.user.unsetFlag(SYSTEM_ID, DRAFT_FLAG);
        this.render();
    }

    static async #onCancel() {
        const ok = await DialogV2.confirm({ window: { title: 'Abandon the making' }, content: '<p>Step away for now? Your dossier is kept, and you may return to it.</p>', rejectClose: false, modal: false });
        if (!ok) return;
        await game.user.setFlag(SYSTEM_ID, DRAFT_FLAG, this.draft);
        this.close();
    }

    /** Step one: the type. A type without variants is the choice, otherwise the variants are shown. */
    static async #onSelectHomeWorldType(event, target) {
        const group = homeworldGroups(HOMEWORLDS).find((g) => g.type.id === target.dataset.id);
        if (!group) return;
        this.hwType = group.type.id;
        if (!group.variants.length) setHomeWorld(this.draft, group.type.id);
        await this.#changed();
    }

    /** Step two: the general variant or a specific world */
    static async #onSelectHomeWorld(event, target) {
        setHomeWorld(this.draft, target.dataset.id);
        this.hwType = typeIdOf(HOMEWORLDS, target.dataset.id);
        await this.#changed();
    }

    static async #onSelectBackground(event, target) {
        setBackground(this.draft, target.dataset.id);
        await this.#changed();
    }

    static async #onSelectRole(event, target) {
        setRole(this.draft, target.dataset.id);
        await this.#changed();
    }

    static async #onRandomPick(event, target) {
        const what = target.dataset.what;
        if (what === 'homeworld') {
            const id = pick(HOMEWORLDS).id;
            setHomeWorld(this.draft, id);
            this.hwType = typeIdOf(HOMEWORLDS, id);
        }
        if (what === 'background') setBackground(this.draft, pick(BACKGROUNDS).id);
        if (what === 'role') setRole(this.draft, pick(ROLES).id);
        await this.#changed();
    }

    async #rollKey(key) {
        const kind = characteristicKind(byId(HOMEWORLDS, this.draft.homeWorldId), key);
        const rule = characteristicsRule(this.draft);
        const dice = await rollDice(characteristicFormula(kind, rule), `${key} (${rule === 'legacy' ? LEGACY_KIND_TEXT[kind] : '2d10'})`);
        return { kind, dice };
    }

    /**
     * Swapping dice (house rule): the first click marks a characteristic, the second one on another swaps the dice results, a click on the
     * marked one (or Escape) cancels. Nothing is rolled; the home world modifiers and everything else stay with the characteristic.
     */
    static async #onSwapChar(event, target) {
        const key = target.dataset.key;
        if (characteristicsRule(this.draft) !== 'two-d10' || this.draft.characteristics.method !== 'roll') return;
        if (!this.swapFrom) {
            this.swapFrom = key;
            return this.render();
        }
        if (this.swapFrom === key) {
            this.swapFrom = null;
            return this.render();
        }
        const from = this.swapFrom;
        this.swapFrom = null;
        // no revalidation, no pruning: nothing the player decided is deleted; what no longer fits is shown and can be fixed by hand or by swapping back
        if (swapCharacteristics(this.draft, from, key)) await this.#changed({ revalidate: false, prune: false });
        else this.render();
    }

    static async #onResetDice() {
        this.swapFrom = null;
        if (resetAssignment(this.draft)) await this.#changed({ revalidate: false, prune: false });
    }

    static async #onAdoptRule() {
        const ok = await DialogV2.confirm({ window: { title: guideT('DH2.Creator.Dice.AdoptTitle') }, content: `<p>${guideT('DH2.Creator.Dice.AdoptConfirm')}</p>`, rejectClose: false, modal: false });
        if (!ok) return;
        adoptHouseRule(this.draft);
        await this.#changed({ revalidate: false, prune: false });
    }

    static async #onRollCharacteristic(event, target) {
        if (!this.draft.homeWorldId) return ui.notifications.warn('Name your home world first: every story starts somewhere.');
        const { dice } = await this.#rollKey(target.dataset.key);
        setCharacteristicRoll(this.draft, target.dataset.key, dice);
        await this.#changed();
    }

    static async #onRollAll() {
        if (!this.draft.homeWorldId) return ui.notifications.warn('Name your home world first: every story starts somewhere.');
        for (const c of CHARACTERISTICS) {
            if (this.draft.characteristics.rolls[c.key]) continue;
            const { dice } = await this.#rollKey(c.key);
            setCharacteristicRoll(this.draft, c.key, dice);
        }
        await this.#changed();
    }

    static async #onReroll(event, target) {
        if (this.draft.characteristics.rerollUsed) return ui.notifications.warn('Fate has been tempted once already.');
        const { dice } = await this.#rollKey(target.dataset.key);
        rerollCharacteristic(this.draft, target.dataset.key, dice);
        await this.#changed();
    }

    static async #onPointBuy(event, target) {
        const key = target.dataset.key;
        const points = this.draft.characteristics.points;
        points[key] = Math.max(0, num(points[key]) + Number(target.dataset.delta));
        await this.#changed();
    }

    /** A roll that comes with a home world or background (e.g. starting Corruption): rolled once, stored in the draft */
    static async #onRollConsequence(event, target) {
        const entry = computeCharacter(this.draft, this.env).consequences.find((c) => c.id === target.dataset.id);
        if (!entry || entry.status !== 'open' || !entry.formula) return;
        this.draft.consequenceRolls ??= {};
        if (this.draft.consequenceRolls[entry.id]) return; // never rolled twice
        const dice = await rollDice(entry.formula, entry.label);
        const modifier = Number((entry.formula.match(/([+-]\d+)$/) ?? [])[1] ?? 0);
        const total = dice.reduce((a, b) => a + b, 0) + modifier;
        this.draft.consequenceRolls[entry.id] = { formula: entry.formula, dice, total };
        logEvent(this.draft, `${entry.source}: ${entry.label} rolled ${total}`);
        await this.#changed();
    }

    static async #onRollVital(event, target) {
        const what = target.dataset.what;
        if (what === 'corruption') {
            if (this.draft.corruptionRoll) return;
            this.draft.corruptionRoll = (await rollDice('1d10', 'The Warp marks a rogue psyker (1d10+3)'))[0];
        } else if (!this.draft.homeWorldId) {
            return ui.notifications.warn('Name your home world first: every story starts somewhere.');
        } else if (what === 'fate' && !this.draft.fate.roll) {
            this.draft.fate.roll = (await rollDice('1d10', "Emperor's Blessing (1d10)"))[0];
            logEvent(this.draft, `Emperor's blessing: the dice fell on ${this.draft.fate.roll}`);
        } else if (what === 'divination' && !this.draft.divination.roll) {
            const roll = await new Roll('1d100').evaluate();
            await roll.toMessage({ flavor: 'Forging an agent: omen (1d100)', speaker: { alias: 'The Dossier' } }, { rollMode: 'selfroll' }).catch(() => {});
            this.draft.divination.roll = roll.total;
            logEvent(this.draft, `Omen: the dice fell on ${roll.total}`);
        }
        await this.#changed();
    }

    static async #onBuy(event, target) {
        const adv = { kind: target.dataset.kind, key: target.dataset.key };
        this.draft.advances.push(adv);
        logEvent(this.draft, `Purchase: ${target.dataset.key}`);
        this.#tried = adv;
        await this.#changed();
    }

    static async #onBuyTalent() {
        const select = this.element.querySelector('#creator-talent');
        const choice = this.element.querySelector('#creator-talent-choice')?.value?.trim() ?? '';
        const entry = this.talentIndex?.find((t) => t.id === select?.value);
        if (!entry) return;
        const pack = game.packs.get(`${SYSTEM_ID}.talents`);
        const doc = await pack.getDocument(entry.id);
        const talent = { ...entry, system: doc.toObject().system };
        const state = computeCharacter(this.draft, this.env);
        const sim = await replayAdvances(state, this.draft, this.env);
        const quote = talentQuote(sim.actor, entry, choice);
        if (quote.error) return ui.notifications.warn(game.i18n.format('DH2.Creator.PurchaseRefused', { name: entry.name, reason: quote.error }));
        const adv = { kind: 'talent', key: entry.name, talent, choice, prerequisitesConfirmed: !!this.element.querySelector('#creator-talent-prereq')?.checked };
        this.draft.advances.push(adv);
        this.#tried = adv;
        await this.#changed();
    }

    static async #onRemoveAdvance(event, target) {
        this.draft.advances.splice(Number(target.dataset.index), 1);
        await this.#changed();
    }

    /** Hover/focus/click explanations. Clicking an explanation never selects, buys or confirms anything. */
    #setupGuide() {
        const root = this.element;
        const label = guideT('DH2.Creator.Guide.Ui.TipLabel');
        const ctx = this.guideCtx;
        const fill = (el) => {
            const key = el.dataset.guideTip;
            const html = key === 'prereq' ? this.#prereqTip() : tipHtml(key, ctx, guideT);
            if (html) {
                el.dataset.tooltip = html;
                el.dataset.tooltipDirection = 'UP';
            }
            if (el.tagName === 'BUTTON' && !el.textContent.trim()) el.setAttribute('aria-label', label);
        };
        root.querySelectorAll('[data-guide-tip]').forEach(fill);
        root.querySelectorAll('[data-guide-tip]:not(button)').forEach((el) => {
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); el.click(); }
            });
        });
        root.querySelectorAll('[data-guide-tip]').forEach((el) => {
            el.addEventListener('focus', () => { if (el.dataset.tooltip) game.tooltip.activate(el, { html: el.dataset.tooltip, cssClass: `${TOOLTIP_CLASS} dh-guide`, direction: 'UP' }); });
            el.addEventListener('blur', () => { if (game.tooltip.element === el) { game.tooltip.deactivate(); this.openTip = null; } });
        });
        root.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && game.tooltip.element && root.contains(game.tooltip.element)) { e.stopPropagation(); game.tooltip.deactivate(); this.openTip = null; }
            else if (e.key === 'Escape' && this.swapFrom) { e.stopPropagation(); this.swapFrom = null; this.render(); }
        }, true);
        const refresh = () => { const b = root.querySelector('[data-guide-tip="prereq"]'); if (b) fill(b); };
        root.querySelector('#creator-talent')?.addEventListener('change', refresh);
        root.querySelector('#creator-talent-choice')?.addEventListener('input', refresh);
        // the form submits on every change and renders again, which reset the talent select to its first entry: these three fields are only
        // read when "Buy" is clicked, so their change must not reach the form
        for (const sel of ['#creator-talent', '#creator-talent-choice', '#creator-talent-prereq']) root.querySelector(sel)?.addEventListener('change', (e) => e.stopPropagation());
        root.querySelector('[data-guide-mode]')?.addEventListener('change', async (e) => {
            await game.settings.set(SYSTEM_ID, CREATOR_SETTINGS.guide, e.currentTarget.value);
            this.render();
        });
    }

    /** Prerequisites of the talent that is selected right now, taken from the existing check (talentQuote) */
    #prereqTip() {
        const ctx = this.guideCtx;
        const id = this.element.querySelector('#creator-talent')?.value;
        const entry = (this.talentIndex ?? []).find((t) => t.id === id);
        if (!entry || !ctx?.sim) return null;
        const choice = this.element.querySelector('#creator-talent-choice')?.value?.trim() ?? '';
        return tipHtml('prereq', { talentQuote: talentQuote(ctx.sim, entry, choice) }, guideT);
    }

    /** The explanation of the step in a window of its own (default); the term buttons inside still open their tooltips */
    static async #onOpenGuide(event, target) {
        const section = target.closest('.guide');
        const inner = section?.querySelector('.guide__inner');
        if (!inner) return;
        const title = section.querySelector('.guide__title')?.textContent ?? guideT('DH2.Creator.Guide.Ui.Info');
        const dialog = new DialogV2({
            window: { title, icon: 'fa-solid fa-circle-info' },
            position: { width: 560 },
            classes: ['dh-guide-modal'],
            content: `<div class="guide guide--modal is-open"><div class="guide__body"><div class="guide__inner">${inner.innerHTML}</div></div></div>`,
            buttons: [{ action: 'close', label: guideT('DH2.Creator.Guide.Ui.Close'), icon: 'fa-solid fa-check', default: true }],
            rejectClose: false,
            modal: true,
        });
        await dialog.render({ force: true });
        const show = (el) => {
            if (!el.dataset.tooltip) return;
            if (game.tooltip.element === el) return game.tooltip.deactivate();
            game.tooltip.activate(el, { html: el.dataset.tooltip, cssClass: `${TOOLTIP_CLASS} dh-guide`, direction: 'UP' });
        };
        dialog.element.querySelectorAll('[data-guide-tip]').forEach((el) => {
            el.removeAttribute('data-action');
            el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); show(el); });
        });
    }

    static async #onToggleGuide(event, target) {
        const section = target.closest('.guide');
        if (!section) return;
        const open = !section.classList.contains('is-open');
        section.classList.toggle('is-open', open);
        target.setAttribute('aria-expanded', String(open));
        const map = normalizeOpenMap(game.settings.get(SYSTEM_ID, CREATOR_SETTINGS.guideOpen));
        map[section.dataset.guideStep] = open;
        await game.settings.set(SYSTEM_ID, CREATOR_SETTINGS.guideOpen, map);
    }

    static #onGuideTip(event, target) {
        event.preventDefault();
        event.stopPropagation();
        const html = target.dataset.tooltip;
        if (!html) return;
        if (this.openTip === target) {
            game.tooltip.deactivate();
            this.openTip = null;
            return;
        }
        game.tooltip.activate(target, { html, cssClass: `${TOOLTIP_CLASS} dh-guide`, direction: 'UP' });
        this.openTip = target;
    }

    static async #onToggleLog() {
        this.showLog = !this.showLog;
        this.render();
    }

    static async #onFinalize() {
        if (this.busy) return;
        const ok = await DialogV2.confirm({
            window: { title: 'Seal the dossier' },
            content: `<p>Create <strong>${foundry.utils.escapeHTML(this.draft.biography?.name ?? '')}</strong> now? The rolls and choices can not be changed afterwards (use the Advancement tab for later changes).</p>`,
            rejectClose: false,
            modal: false,
        });
        if (!ok) return;
        this.busy = true;
        try {
            this.startSolar ??= await loadStartSolar();
            const { actor, missing, warnings, startSolar } = await finalizeCharacter(this.draft, this.env, createCompendiumResolver());
            await game.user.unsetFlag(SYSTEM_ID, DRAFT_FLAG);
            if (missing.length) ui.notifications.warn(`The archives hold no entry for: ${missing.join(', ')}. Placeholders were made.`);
            if (warnings.length) console.warn('Creator | warnings', warnings);
            ui.notifications.info(`${actor.name} steps into the grim darkness.`);
            if (startSolar !== null) ui.notifications.info(guideT('DH2.Creator.StartSolar.Granted', { amount: startSolar }));
            await this.close();
            actor.sheet.render(true);
        } catch (error) {
            console.error('Creator | character creation failed', error);
            ui.notifications.error(`The agent could not be created: ${error.message}`);
        } finally {
            this.busy = false;
        }
    }
}

const skillName = (key) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

function label(key) {
    return CHARACTERISTICS.find((c) => c.key === key)?.label ?? key ?? '–';
}

export { aptitudeName };
