/**
 * Explanation of a choice of the character creation (pure, no Foundry globals). The info button next to a choice opens a window that
 * says what each option is about. It only EXPLAINS: nothing is changed or decided here.
 *
 * Options carry a `ref` ({type: 'apt'|'char'|'skill'|'talent'|'trait', ...}, or a list of refs for a package) set by character.mjs.
 * Texts: aptitudes and characteristics from the guide, skills from DH2.Creator.Skill, talents and traits from the compendium
 * (`sources.talents` / `sources.traits`, maps by name) - the original book text, nothing rewritten.
 */
import { tipHtml } from './guide.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = (s) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim();
const has = (t, key) => { const v = t(key); return v && v !== key; };
const I = (t, k, d) => t(`DH2.Creator.Info.${k}`, d);

/** Text of one reference: { name, html } or null when nothing is stored */
export function refDetail(ref, sources, ctx, t) {
    if (!ref) return null;
    if (ref.type === 'apt') {
        const html = tipHtml(`apt:${ref.name}`, ctx, t);
        return html ? { name: ref.name, html } : null;
    }
    if (ref.type === 'char') {
        const html = tipHtml(`char:${ref.key}`, ctx, t);
        return html ? { name: ref.key, html } : null;
    }
    if (ref.type === 'skill') {
        const key = `DH2.Creator.Skill.${ref.skill}`;
        if (!has(t, `${key}.Name`)) return null;
        const spec = ref.spec ? `<p><b>${esc(I(t, 'Speciality'))}:</b> ${esc(ref.spec)}</p>` : '';
        return { name: t(`${key}.Name`), html: `<p>${esc(t(`${key}.Text`))}</p>${spec}` };
    }
    if (ref.type === 'talent' || ref.type === 'trait') {
        const hit = (ref.type === 'talent' ? sources?.talents : sources?.traits)?.get(String(ref.name).toLowerCase());
        const text = plain(ref.type === 'talent' ? hit?.benefit : hit?.description);
        if (!text) return null;
        const bits = [];
        if (ref.spec) bits.push(`<p><b>${esc(I(t, 'Speciality'))}:</b> ${esc(ref.spec)}</p>`);
        if (ref.type === 'talent' && hit.prerequisites) bits.push(`<p><b>${esc(I(t, 'Prereq'))}:</b> ${esc(hit.prerequisites)}</p>`);
        if (ref.type === 'talent' && hit.aptitudes) bits.push(`<p><b>${esc(I(t, 'Aptitudes'))}:</b> ${esc(hit.aptitudes)}</p>`);
        return { name: ref.name, html: `<p>${esc(text)}</p>${bits.join('')}<p class="dim"><small>${esc(I(t, 'Book'))}</small></p>` };
    }
    return null;
}

const refsOf = (option) => (Array.isArray(option.ref) ? option.ref : option.ref ? [option.ref] : []);

/** The content of the window for one choice: the selected option first, then all options (a speciality list shares one text) */
export function choiceInfoHtml(choice, sources, ctx, t) {
    const options = choice.options ?? [];
    const selected = options.find((o) => o.value === choice.value) ?? null;
    const parts = [];
    const render = (o) => {
        const details = refsOf(o).map((r) => refDetail(r, sources, ctx, t)).filter(Boolean);
        const body = details.length ? details.map((d) => (refsOf(o).length > 1 ? `<h6>${esc(d.name)}</h6>` : '') + d.html).join('') : `<p class="dim">${esc(I(t, 'NoText'))}</p>`;
        return `<section class="ci-opt ${o === selected ? 'is-selected' : ''}"><h5>${esc(o.label)}</h5>${body}</section>`;
    };
    // all options are specialities of one skill: one text for the skill, the specialities as a list
    const specs = options.length > 1 && options.every((o) => !Array.isArray(o.ref) && o.ref?.type === 'skill' && o.ref.spec !== undefined && o.ref.skill === options[0].ref.skill);
    if (specs) {
        const detail = refDetail({ type: 'skill', skill: options[0].ref.skill }, sources, ctx, t);
        parts.push(`<section class="ci-opt"><h5>${esc(detail?.name ?? options[0].ref.skill)}</h5>${detail?.html ?? ''}</section>`);
        if (selected) parts.push(`<p><b>${esc(I(t, 'Selected'))}:</b> ${esc(selected.label)}</p>`);
        parts.push(`<p><b>${esc(I(t, 'Options'))}:</b> ${options.map((o) => `<span class="ci-chip ${o === selected ? 'is-selected' : ''}">${esc(o.label)}</span>`).join(' ')}</p>`);
        return parts.join('');
    }
    if (selected) parts.push(`<h4>${esc(I(t, 'Selected'))}</h4>${render(selected)}`);
    else parts.push(`<p class="dim">${esc(I(t, 'Empty'))}</p>`);
    const rest = options.filter((o) => o !== selected);
    if (rest.length) parts.push(`<h4>${esc(I(t, 'Options'))}</h4>${rest.map(render).join('')}`);
    return parts.join('');
}
