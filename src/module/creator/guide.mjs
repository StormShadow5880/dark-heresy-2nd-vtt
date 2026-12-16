/**
 * Guide of the character creation (pure, no Foundry globals). It only EXPLAINS: it never changes a draft and never decides for the
 * player. Texts come from the language files through `t(key, data)` (keys below DH2.Creator.Guide); every number that the rules
 * calculate (bonus, XP costs, aptitude assignments, training bonus, price/availability of the craftsmanship) is taken from the
 * existing rule modules, nothing is calculated a second time here.
 */
import { APTITUDES, CHARACTERISTIC_APTITUDES, CHARACTERISTIC_COSTS, SKILL_APTITUDES, SKILL_COSTS, TALENT_COSTS } from '../rules/advancement-data.mjs';
import { aptitudeId, lookupCost, parseRequirement } from '../rules/advancement.mjs';
import { characteristicBonus } from '../rules/origin-grants.mjs';
import { TRAINING_BONUS, TRAINING_LEVELS, readableSkillName } from '../rules/skill-training.mjs';
import { CRAFTSMANSHIP } from '../rules/market/availability.mjs';

export const GUIDE_PREFIX = 'DH2.Creator.Guide.';
export const GUIDE_MODES = ['auto', 'collapsed', 'hidden'];
export const GUIDE_STEP_IDS = ['welcome', 'homeworld', 'characteristics', 'background', 'role', 'aptitudes', 'skills', 'vitals', 'elite', 'xp', 'equipment', 'biography', 'review'];

/** Explanation terms shown as small chips in the box of a step (the same terms also hang on labels, independent of the box) */
export const STEP_TERMS = {
    welcome: ['attribute', 'skill', 'talent', 'aptitude', 'xp'],
    homeworld: ['aptitude', 'wounds', 'fate'],
    characteristics: ['attribute', 'attributeBonus', 'd100', 'dos', 'modifier'],
    background: ['skill', 'talent', 'aptitude'],
    role: ['aptitude', 'talent', 'elite'],
    aptitudes: ['aptitude', 'xp', 'prerequisite'],
    skills: ['skill', 'specialisation', 'talent', 'modifier'],
    vitals: ['wounds', 'fate', 'fatigue'],
    elite: ['elite', 'psyRating'],
    xp: ['xp', 'aptitude', 'prerequisite', 'talent'],
    equipment: ['availability', 'solar', 'craftsmanship'],
    biography: [],
    review: ['xp', 'aptitude'],
};

/** How the box of a step starts: hidden = no box, otherwise open or closed; a choice of the player (opened/closed by hand) wins */
export function boxState(mode, openMap, stepId) {
    const m = GUIDE_MODES.includes(mode) ? mode : 'auto';
    if (m === 'hidden') return { visible: false, open: false };
    const own = openMap?.[stepId];
    if (typeof own === 'boolean') return { visible: true, open: own };
    return { visible: true, open: m === 'auto' };
}

export const normalizeOpenMap = (raw) => {
    const out = {};
    if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw)) if (GUIDE_STEP_IDS.includes(k) && typeof v === 'boolean') out[k] = v;
    return out;
};

const lines = (text) => String(text ?? '').split('|').filter(Boolean);
const pairs = (text) => lines(text).map((l) => { const [a, ...b] = l.split('::'); return { name: a, text: b.join('::') }; });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const has = (t, key) => { const v = t(`${GUIDE_PREFIX}${key}`); return v && v !== `${GUIDE_PREFIX}${key}`; };
const T = (t, key, data) => t(`${GUIDE_PREFIX}${key}`, data);

/** value -> bonus with the real rule (Unnatural does not apply to a plain value) */
export const bonusOfValue = (value) => characteristicBonus({ base: Number(value) || 0 });

/** The tables of the Dyn lines that show real XP prices (taken from the cost tables, never typed in) */
function costRows(table, level, t, tpl) {
    return [2, 1, 0].map((count) => T(t, 'Dyn.CostLine', { count, cost: lookupCost(table, count, level) }));
}

/**
 * The explanation of one step.
 * @param stepId one of GUIDE_STEP_IDS
 * @param ctx { chars: {key: total}, woundsDerived, derivedWounds, fate: {threshold,current}, sampleValue, talentExample }
 * @param t translator t(key, data)
 */
export function guideForStep(stepId, ctx, t) {
    if (!GUIDE_STEP_IDS.includes(stepId)) return null;
    const k = `Steps.${stepId}`;
    const box = {
        id: stepId,
        title: T(t, `${k}.Title`),
        paragraphs: [T(t, `${k}.Intro`)],
        why: T(t, `${k}.Why`),
        watch: T(t, `${k}.Watch`),
        whyHeading: T(t, 'Ui.Why'),
        watchHeading: T(t, 'Ui.Watch'),
        terms: (STEP_TERMS[stepId] ?? []).map((id) => ({ id, name: T(t, `Terms.${id}.Name`) })),
        example: null,
    };
    if (has(t, `${k}.SwapTitle`)) box.extra = { title: T(t, `${k}.SwapTitle`), paragraphs: [1, 2, 3, 4].map((n) => T(t, `${k}.Swap${n}`)) };
    const rows = has(t, `${k}.Rows`) ? pairs(T(t, `${k}.Rows`)) : null;
    const example = { title: T(t, 'Ui.ShowExample'), lines: [], rows: [] };
    if (stepId === 'homeworld' && rows) {
        example.rows = rows;
        if (ctx?.woundsDerived != null) example.lines.push(ctx.woundsDerived ? T(t, 'Dyn.WoundsDerived', { value: ctx.derivedWounds ?? '–' }) : T(t, 'Dyn.WoundsRolled'));
    }
    if (stepId === 'characteristics') {
        const mine = Object.entries(ctx?.chars ?? {}).filter(([, v]) => Number.isFinite(Number(v)) && Number(v) > 0);
        for (const v of [29, 30, 39, 40, 50]) example.lines.push(T(t, 'Dyn.BonusTable', { value: v, bonus: bonusOfValue(v) }));
        example.lines.push(T(t, 'Dyn.BonusUp', { from: 39, to: 40, bonusFrom: bonusOfValue(39), bonusTo: bonusOfValue(40) }));
        example.lines.push(T(t, 'Dyn.BonusSame', { from: 35, to: 39, bonusFrom: bonusOfValue(35) }));
        if (mine.length) example.lines.push(T(t, 'Dyn.YourChars', { list: mine.map(([key, v]) => `${key} ${v} (${bonusOfValue(v)})`).join(', ') }));
        for (const v of [20, 30, 40, 50, 60, 70]) example.lines.push(T(t, 'Dyn.ChanceLine', { value: v }));
    }
    if (stepId === 'role' && has(t, `${k}.Example`)) example.lines.push(T(t, `${k}.Example`));
    if (stepId === 'background' && rows) example.rows = rows;
    if (stepId === 'aptitudes') {
        example.rows = rows ?? [];
        example.lines.push(T(t, 'Dyn.CostCharLine', { from: 'Simple', to: 'Intermediate', list: costRows(CHARACTERISTIC_COSTS, 2, t).join(' · ') }));
        example.lines.push(T(t, 'Dyn.CostSkillLine', { from: TRAINING_LEVELS[1], to: TRAINING_LEVELS[2], list: costRows(SKILL_COSTS, 2, t).join(' · ') }));
        example.lines.push(T(t, 'Dyn.CostTalentLine', { tier: 1, list: costRows(TALENT_COSTS, 1, t).join(' · ') }));
        box.duplicates = T(t, 'Steps.aptitudes.Dup');
    }
    if (stepId === 'skills') {
        const base = Number(ctx?.sampleValue) || 40;
        example.lines.push(T(t, 'Dyn.SkillBase', { value: base }));
        for (const lvl of [0, 1, 2, 3, 4]) example.lines.push(T(t, 'Dyn.SkillTarget', { name: T(t, `Ui.Level${lvl}`), target: base + TRAINING_BONUS[lvl] }));
    }
    if (stepId === 'xp' && rows) {
        example.rows = rows;
        if (ctx?.xp) example.lines.push(T(t, 'Dyn.XpLine', ctx.xp));
    }
    if (stepId === 'vitals' && ctx?.fate) example.lines.push(T(t, 'Dyn.FateLine', ctx.fate));
    if (stepId === 'vitals' && ctx?.woundsDerived != null) example.lines.push(ctx.woundsDerived ? T(t, 'Dyn.WoundsDerived', { value: ctx.derivedWounds ?? '–' }) : T(t, 'Dyn.WoundsRolled'));
    if (stepId === 'equipment') {
        for (const key of ['poor', 'common', 'good', 'best']) {
            const c = CRAFTSMANSHIP[key];
            const price = 2 ** (c.doublings - c.halvings);
            const shift = c.shift === 0 ? '±0' : c.shift > 0 ? `+${c.shift}` : `${c.shift}`;
            example.lines.push(T(t, 'Dyn.CraftLine', { name: T(t, `Craft.${key}`), price, shift }));
        }
    }
    box.example = example.lines.length || example.rows.length ? example : null;
    return box;
}

/* -------------------------------------------- */
/*  Tooltips                                    */
/* -------------------------------------------- */

const box = (title, body, extra = '') => `<div class="dh-guide-tip"><b>${esc(title)}</b><p>${body}</p>${extra}</div>`;
const list = (items) => (items.length ? `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '');

/** Skills, characteristics and talents that really use an aptitude, from the rule tables and the loaded talent index */
export function aptitudeExamples(id, { talents = [], limit = 4 } = {}) {
    const skills = Object.entries(SKILL_APTITUDES).filter(([, req]) => req.includes(id)).map(([key]) => readableSkillName(key));
    const chars = Object.entries(CHARACTERISTIC_APTITUDES).filter(([, req]) => req.includes(id)).map(([key]) => key);
    const tal = talents.filter((x) => parseRequirement(x.aptitudes).some((group) => group.includes(id))).map((x) => x.name);
    return { skills, chars, talents: tal, limit };
}

/**
 * HTML of the tooltip for a key such as "term:aptitude", "char:agility", "apt:tech", "quote:char:strength", "prereq".
 * @param ctx { chars, owned: Set<aptitude id>, quotes: {char:{}, skill:{}, spec:{}}, talentQuote, talents }
 */
export function tipHtml(key, ctx, t) {
    const [kind, ...rest] = String(key).split(':');
    const id = rest.join(':');
    if (kind === 'term' && has(t, `Terms.${id}.Name`)) return box(T(t, `Terms.${id}.Name`), esc(T(t, `Terms.${id}.Text`)));
    if (kind === 'char' && has(t, `Char.${id}.Name`)) {
        const own = ctx?.chars?.[id];
        const items = lines(T(t, `Char.${id}.Affects`)).map(esc);
        const mine = Number.isFinite(Number(own)) && Number(own) > 0 ? `<p><b>${esc(T(t, 'Ui.YourValue'))}:</b> ${esc(T(t, 'Dyn.BonusLine', { value: own, bonus: bonusOfValue(own) }))}</p>` : '';
        return box(T(t, `Char.${id}.Name`), esc(T(t, `Char.${id}.Text`)), list(items) + mine);
    }
    if (kind === 'apt') {
        const apt = aptitudeId(id);
        if (!apt || !has(t, `Apt.${apt}.Name`)) return null;
        const ex = aptitudeExamples(apt, { talents: ctx?.talents ?? [] });
        const bits = [];
        const cut = (arr) => arr.slice(0, ex.limit).map(esc).join(', ') + (arr.length > ex.limit ? ` ${esc(T(t, 'Ui.More'))}` : '');
        if (ex.chars.length) bits.push(`<li><b>${esc(T(t, 'Ui.Characteristics'))}:</b> ${cut(ex.chars.map((c) => T(t, `Char.${c}.Name`)))}</li>`);
        if (ex.skills.length) bits.push(`<li><b>${esc(T(t, 'Ui.Skills'))}:</b> ${cut(ex.skills)}</li>`);
        if (ex.talents.length) bits.push(`<li><b>${esc(T(t, 'Ui.Talents'))}:</b> ${cut(ex.talents)}</li>`);
        const owned = ctx?.owned instanceof Set ? `<p>${esc(T(t, ctx.owned.has(apt) ? 'Ui.YouHave' : 'Ui.YouLack'))}</p>` : '';
        const body = esc(T(t, `Apt.${apt}.Text`)) + (bits.length ? '' : `<br><i>${esc(T(t, 'Ui.NoExamples'))}</i>`);
        const local = T(t, `Apt.${apt}.Name`);
        const shown = local === APTITUDES[apt] ? local : `${local} (${APTITUDES[apt]})`;
        return box(shown, body, (bits.length ? `<p><b>${esc(T(t, 'Ui.ExamplesHead'))}</b></p><ul>${bits.join('')}</ul>` : '') + owned);
    }
    if (kind === 'quote') return quoteHtml(rest[0], rest.slice(1).join(':'), ctx, t);
    if (kind === 'prereq') return prereqHtml(ctx?.talentQuote, t);
    return null;
}

/** Cost of one advance, from the existing quote (describeQuote's data), explained */
function quoteHtml(kind, key, ctx, t) {
    const q = ctx?.quotes?.[kind]?.[key];
    if (!q) return null;
    const title = T(t, 'Dyn.QuoteTitle');
    if (!q.advanceable && q.error) return box(title, esc(T(t, 'Dyn.QuoteError', { error: q.error })));
    if (q.maxed) return box(title, esc(T(t, 'Dyn.QuoteMax')));
    const out = [`<b>${esc(q.label)}</b>`, esc(T(t, 'Dyn.QuoteFrom', { from: q.fromName, to: q.toName }))];
    if (kind === 'char' && q.valueFrom != null) {
        const bf = bonusOfValue(q.valueFrom);
        const bt = bonusOfValue(q.valueTo);
        out.push(esc(T(t, 'Dyn.QuoteValue', { from: q.valueFrom, to: q.valueTo })), esc(bf === bt ? T(t, 'Dyn.QuoteBonusSame', { from: bf }) : T(t, 'Dyn.QuoteBonus', { from: bf, to: bt })));
    } else if (q.valueFrom != null) out.push(esc(T(t, 'Dyn.QuoteTarget', { from: q.valueFrom, to: q.valueTo })));
    const names = (q.required ?? []).map((a) => `${(q.matched ?? []).includes(a) ? '✓' : '✗'} ${esc(a)}`);
    out.push(`<b>${esc(T(t, 'Dyn.QuoteReq'))}</b>`, names.join('<br>'), esc(T(t, 'Dyn.QuoteMatch', { count: q.matches })), `<b>${esc(T(t, 'Dyn.QuoteCost', { cost: q.cost ?? '?' }))}</b>`);
    return `<div class="dh-guide-tip"><p>${out.filter(Boolean).join('</p><p>')}</p></div>`;
}

/** Prerequisites of a talent from the result of the existing check (talentQuote().prerequisiteCheck): no second check */
function prereqHtml(quote, t) {
    if (!quote) return null;
    const title = T(t, 'Dyn.PrereqTitle');
    const check = quote.prerequisiteCheck;
    if (!check || check.empty) return box(title, esc(T(t, 'Dyn.PrereqNone')));
    const rows = (check.clauses ?? []).map((c) => `${c.status === 'met' ? '✓' : c.status === 'unmet' ? '✗' : '?'} ${esc(c.text)}`);
    const summary = check.status === 'met' ? T(t, 'Dyn.PrereqMet') : check.unmet?.length ? T(t, 'Dyn.PrereqUnmet', { count: check.unmet.length }) : T(t, 'Dyn.PrereqManual', { list: (check.manual ?? []).join(', ') });
    return box(title, rows.join('<br>'), `<p>${esc(summary)}</p>`);
}

export { APTITUDES };
