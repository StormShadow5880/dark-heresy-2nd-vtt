import { stealthModifier } from '../rules/size.mjs';
import { L } from '../tactical/texts.mjs';
import { effectOnTest } from '../rules/tactical/haywire.mjs';
import { haywireLevelFor } from '../tactical/haywire-lookup.mjs';
import { carried } from '../combat/container-state.mjs';
import { armourModifier, armourStatus, statusText } from '../combat/heavy-state.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { moduleOn } from '../modules.mjs';
import { sendActionDataToChat } from '../rolls/roll-helpers.mjs';
import { actionDialog } from './dialog-helpers.mjs';
import { isSocialSkill } from '../rules/relations.mjs';
import { baseFor, choiceNote, optionText, rollLabel } from '../rules/skill-characteristic.mjs';
import { applicableOriginBonuses, applyOriginResult, planOriginRoll } from '../rules/origin-bonuses.mjs';
import { describeSpend } from '../rules/fate.mjs';
import { getDefaults as itemEffectDefaults, testBonuses } from '../rules/item-effects.mjs';
import { applicableItemBonuses, autoSuccess, itemBonusModifiers, itemNotes } from '../rules/item-bonuses.mjs';
import { pushOffer, pushOutcome, pushUsedThisRound } from '../rules/push-limit.mjs';
import { hotshotOffer } from '../rules/action-offers.mjs';
import { ironResolveOffer } from '../rules/reroll-offers.mjs';
import { flagellantOffer } from '../rules/flagellant.mjs';
import { flagellantOn } from '../combat/flagellant.mjs';
import { banishmentFor } from '../combat/banishment.mjs';
import { consumeInspired, inspiredOn } from '../combat/inspire.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { jawsOfHellOffer, retryOffer } from '../rules/rule-gaps.mjs';
import { adamantiumFaith, adamantiumOffer, masteryFateOption } from '../rules/reroll-offers.mjs';
import { banefulOffers, namedTalents, talentTestOffers } from '../rules/test-offers.mjs';
import { banefulCreaturesNear } from '../combat/baneful.mjs';
import { toRuleDegrees } from '../rules/degrees.mjs';
import { bindSection, handleSelection, relationContext, sectionHtml } from '../relations/roll.mjs';

/**
 *
 * @param simpleSkillData {SimpleSkillData}
 * @returns {Promise<void>}
 */
export async function prepareSimpleRoll(simpleSkillData) {
    let content = await foundry.applications.handlebars.renderTemplate('systems/dark-heresy-2nd/templates/prompt/simple-roll-prompt.hbs', simpleSkillData);
    // social skills: the relationship section (patron, faction, contact). Other tests never get it.
    const skillKey = simpleSkillData.skillKey;
    const actor = simpleSkillData.rollData.actor;
    let ctx = null;
    if (actor && isSocialSkill(skillKey) && moduleOn('relations')) {
        try {
            ctx = await relationContext(actor);
            const section = sectionHtml(ctx, simpleSkillData.relationPreset ?? {});
            if (section) content = content.replace(/\{\{relation\}\}/g, '').replace(/<\/div>\s*$/, `${section}</div>`);
            else ctx = null;
        } catch (error) {
            console.warn('Dark Heresy 2e | relationship section failed', error);
            ctx = null;
        }
    }
    // Heavy (X): worn armour above the Strength Bonus: -20 to every Agility based test (rules/heavy.mjs); shown as its own modifier, never stored
    const heavyFor = (key) => (actor ? armourModifier(actor, key) : 0);
    const applyHeavy = (key) => {
        const m = heavyFor(key);
        if (m) simpleSkillData.rollData.modifiers['heavy'] = m;
        else delete simpleSkillData.rollData.modifiers['heavy'];
        return m;
    };
    // Haywire: a Tech-Use test inside a field suffers the malus (rules/tactical/haywire.mjs); shown as its own modifier
    // Size (Table 4-6): the Stealth test of a larger creature is worse, of a smaller one better
    if (simpleSkillData.skillKey === 'stealth' && actor) {
        const m = stealthModifier(actor.system?.size);
        if (m) {
            simpleSkillData.rollData.modifiers['size'] = m;
            content = content.replace(/<\/div>\s*$/, `<p class="dh-note">${foundry.utils.escapeHTML(`Size ${actor.system.size}: ${m > 0 ? '+' : ''}${m} on Stealth (Table 4-6).`)}</p></div>`);
        }
    }
    if (simpleSkillData.skillKey === 'techUse' && actor) {
        const r = effectOnTest(haywireLevelFor(actor), 'affected');
        if (r.modifier) simpleSkillData.rollData.modifiers['haywire'] = r.modifier;
        if (r.note) content = content.replace(/<\/div>\s*$/, `<p class="dh-note">${foundry.utils.escapeHTML(L(r.note))}</p></div>`);
    }
    {
        const preset = simpleSkillData.charChoices?.options?.find((o) => o.selected)?.key;
        const m = applyHeavy(simpleSkillData.charKey ?? preset);
        if (m) content = content.replace(/<\/div>\s*$/, `<p class="dh-note">${foundry.utils.escapeHTML(statusText(armourStatus(actor).worst))} (${m})</p></div>`);
    }
    // the characteristic of this test: the default is preselected, a change counts for this roll only
    const choice = simpleSkillData.charChoices;
    if (choice?.options?.length > 1) {
        const esc = (t) => foundry.utils.escapeHTML?.(String(t)) ?? String(t);
        const opts = choice.options
            .map((o) => `<option value="${o.short}" data-base="${baseFor(o.total, simpleSkillData.trainingValue)}" ${o.selected ? 'selected' : ''}>${esc(optionText(o))}</option>`)
            .join('');
        const row = `<div class="dh-field__wrapper"><span class="dh-field__span">Characteristic</span><select class="dh-field__input" id="roll-characteristic" title="Alternative characteristic: this test only">${opts}</select></div>`;
        content = content.replace(/(<div class="dh-field__wrapper">\s*<span class="dh-field__span">Difficulty<\/span>)/, `${row}$1`);
    }
    // named origin bonuses and Fate options (rules/origin-bonuses.mjs); nothing is on by default
    const bio = actor?.system?.bio;
    const speciality = simpleSkillData.specKey;
    const avail = bio ? applicableOriginBonuses(bio, skillKey, speciality) : { modifiers: [], fate: [] };
    // Mastery (skill): an automatic success for one Fate Point (rules/reroll-offers.mjs)
    const mastery = actor && skillKey ? masteryFateOption({ talents: namedTalents(actor.items), skillKey, specKey: speciality, skillLabel: simpleSkillData.plainLabel, advance: (speciality ? actor.skills?.[skillKey]?.specialities?.[speciality] : actor.skills?.[skillKey])?.advance, characteristic: simpleSkillData.charKey ?? simpleSkillData.charChoices?.options?.find((o) => o.selected)?.key }) : null;
    if (mastery) avail.fate.push(mastery);
    const fatePoints = Number(actor?.system?.fate?.value ?? 0);
    if (avail.modifiers.length || avail.fate.length) content = content.replace(/<\/div>\s*$/, `${originSectionHtml(avail, fatePoints)}</div>`);
    // passive bonuses of carried equipment (rules/item-bonuses.mjs): chosen by hand, a condition needs human judgement
    const itemBonuses = [
        ...applicableItemBonuses(carried(actor?.items).map((i) => i.name), { skillKey, charKey: simpleSkillData.charKey }),
        // bonuses written as data on the items (rules/item-effects.mjs, src/data/item-effects.yml)
        ...testBonuses(carried(actor?.items).filter((i) => !i.isNestedItem?.()), itemEffectDefaults(), { skillKey, specKey: simpleSkillData.specKey, charKey: simpleSkillData.charKey }),
    ];
    // talents and traits that offer a modifier on this test (rules/test-offers.mjs): ticked by hand
    itemBonuses.push(
        ...talentTestOffers({ talents: namedTalents(actor?.items), skillKey, charKey: simpleSkillData.charKey }),
        ...banefulOffers({ creatures: banefulCreaturesNear(actor), skillKey, charKey: simpleSkillData.charKey, immune: hasTalent(talentsOf(actor?.items), 'Iron Faith') }),
        ...(banishmentFor(actor, simpleSkillData.charKey) ? [{ id: 'talent:banishment', item: 'Rites of Banishment', modifier: -10, condition: 'A Daemon within the reach of the litanies.', preset: true, label: 'Rites of Banishment' }] : []),
        ...(inspiredOn(actor) ? [{ id: 'talent:inspired', item: 'Inspired', modifier: 10, condition: 'Inspire (Command): the next test only, then the bonus is used up.', preset: true, label: 'Inspired' }] : []),
        ...pushOffer({ talents: talentsOf(actor?.items), skillKey, used: pushUsedThisRound({ used: actor?.getFlag?.(SYSTEM_ID, 'pushTheLimit') ?? null, combatId: game.combat?.id ?? null, round: game.combat?.round ?? 0 }) }),
        ...flagellantOffer({ active: flagellantOn(actor), skillKey, charKey: simpleSkillData.charKey }),
        ...jawsOfHellOffer({ talents: namedTalents(actor?.items), skillKey, charKey: simpleSkillData.charKey }),
        ...adamantiumOffer({ talents: namedTalents(actor?.items), skillKey, charKey: simpleSkillData.charKey }),
    );
    if (itemBonuses.length) content = content.replace(/<\/div>\s*$/, `${itemBonusHtml(itemBonuses)}</div>`);
    if (simpleSkillData.repair) {
        const r = simpleSkillData.repair;
        const sign = r.modifier > 0 ? `+${r.modifier}` : `${r.modifier}`;
        const note = `<p class="dh-note">${foundry.utils.escapeHTML(`${r.itemName} · ${r.craftsmanship}: ${sign}`)}</p>`;
        content = content.replace(/<\/div>\s*$/, `${note}</div>`);
    }
    // the target number that comes out, kept up to date while the dialog is open (what is known before the roll: base, difficulty, modifier, ticked bonuses)
    content = content.replace(/<\/div>\s*$/, `<div class="dh-panel spacer"><div class="dh-field__wrapper dh-rollsum__total"><span class="dh-field__span"><b>Target number</b></span><span class="dh-field__span"><b id="roll-total"></b></span></div></div></div>`);
    let section = null;
    const dialog = await actionDialog({
        title: 'Roll Modifier',
        content,
        width: ctx ? 400 : 300,
        action: {
            label: 'Roll',
            icon: 'fa-solid fa-dice-d20',
            callback: async (element) => {
                const rollData = simpleSkillData.rollData;
                // the chosen characteristic replaces the base for this roll only; rank bonus and all modifiers stay as they are
                const picked = element.querySelector('#roll-characteristic')?.value;
                if (choice && picked) {
                    const o = choice.options.find((x) => x.short === picked);
                    if (o) {
                        rollData.baseTarget = baseFor(o.total, simpleSkillData.trainingValue);
                        rollData.characteristicShort = o.short;
                        rollData.characteristicNote = choiceNote(choice, picked);
                        rollData.nameOverride = rollLabel(simpleSkillData.plainLabel ?? rollData.nameOverride, o.label);
                        applyHeavy(o.key);
                    }
                }
                // the characteristic of THIS test (the chosen one, else the preselected / given one) decides which Unnatural bonus counts
                rollData.unnaturalKey = (choice && picked ? choice.options.find((x) => x.short === picked)?.key : null) ?? simpleSkillData.charKey ?? choice?.options?.find((o) => o.selected)?.key ?? null;
                rollData.modifiers['difficulty'] = parseInt(element.querySelector('#difficulty').value);
                rollData.modifiers['modifier'] = element.querySelector('#modifier').value;
                const plan = planOriginRoll({
                    bio,
                    skillKey,
                    specKey: speciality,
                    selected: [...element.querySelectorAll('input[data-origin-bonus]:checked')].map((e) => e.dataset.originBonus),
                    fateId: element.querySelector('input[name="origin-fate"]:checked')?.value || null,
                    fatePoints,
                });
                for (const error of plan.errors) ui.notifications.warn(`Origin bonus: ${error}`);
                const originSum = Object.values(plan.modifiers).reduce((a, b) => a + b, 0);
                if (section) {
                    const outcome = await handleSelection({
                        actor,
                        simpleSkillData,
                        section,
                        skillKey,
                        skillLabel: rollData.nameOverride,
                        difficulty: rollData.modifiers['difficulty'],
                        // the GM-resolved path rolls elsewhere: the named bonuses are added to the manual modifier, no Fate Point is spent
                        modifier: Number(rollData.modifiers['modifier'] || 0) + originSum,
                    });
                    if (outcome === 'handled') {
                        if (plan.fate) ui.notifications.info('No Fate Point was spent: this one is the GM\'s to judge.');
                        if (picked && choice && picked !== choice.default) ui.notifications.info('The alternative is not used: the GM judges this with the usual value.');
                        return;
                    }
                }
                Object.assign(rollData.modifiers, plan.modifiers);
                Object.assign(rollData.modifiers, itemBonusModifiers([...element.querySelectorAll('input[data-item-bonus]:checked')].map((e) => e.dataset.itemBonus), itemBonuses));
                await rollData.calculateTotalModifiers();
                // Mastery needs a final modifier of +0 or better; otherwise the Fate Point stays unspent and the test is rolled as it is
                if (plan.fate?.minModifier !== undefined && Number(rollData.modifierTotal) < plan.fate.minModifier) {
                    ui.notifications.warn(`${plan.fate.name}: the final modifier is below +0, the Fate Point is not spent.`);
                    plan.fate = null;
                }
                await simpleSkillData.calculateSuccessOrFailure();
                if (plan.fate || plan.degrees.length) {
                    const bonus = plan.fate?.characteristic ? Number(actor.system.characteristics?.[plan.fate.characteristic]?.bonus ?? 0) : 0;
                    const result = applyOriginResult({ success: rollData.success, dos: rollData.dos, dof: rollData.dof }, plan, bonus);
                    Object.assign(rollData, { success: result.success, dos: result.dos, dof: result.dof });
                    rollData.ruleDos = toRuleDegrees(result.dos);
                    rollData.originNotes = result.notes;
                    // one Fate Point, spent once, only after the roll and only when the ability took effect
                    if (result.spendFate) {
                        const spent = await actor.spendFate({ label: `${plan.fate.name} (${rollData.nameOverride})`, requestId: simpleSkillData.id ?? foundry.utils.randomID() });
                        rollData.originNotes = [...result.notes, describeSpend(spent)].filter(Boolean);
                    }
                }
                const chosenIds = [...element.querySelectorAll('input[data-item-bonus]:checked')].map((e) => e.dataset.itemBonus);
                const noteIds = itemBonuses.filter((b) => b.kind === 'note').map((b) => b.id);
                const auto = autoSuccess(chosenIds, itemBonuses);
                if (auto.applies) {
                    Object.assign(rollData, { success: true, dof: 0, dos: Number(rollData.success ? rollData.dos : 0) || 0 });
                    rollData.ruleDos = toRuleDegrees(rollData.dos);
                }
                // Adamantium Faith (Willpower Bonus) and Into the Jaws of Hell (Fellowship Bonus), ticked: the bonus is taken from the degrees of failure of a failed Fear or Pinning test
                for (const [tick, bonusKey] of [['talent:adamantium', 'willpower'], ['talent:jaws', 'fellowship']]) {
                    if (!chosenIds.includes(tick) || rollData.success) continue;
                    const af = adamantiumFaith({ ruleDof: rollData.ruleDof, willpowerBonus: actor?.system?.characteristics?.[bonusKey]?.bonus });
                    const text = af.text.replace('Adamantium Faith', tick === 'talent:jaws' ? 'Into the Jaws of Hell' : 'Adamantium Faith').replace('Willpower Bonus', bonusKey === 'fellowship' ? 'Fellowship Bonus' : 'Willpower Bonus');
                    if (af.passes) Object.assign(rollData, { success: true, dof: 0, dos: 0, ruleDof: 0, ruleDos: 1 });
                    else if (af.text) rollData.ruleDof = af.ruleDof;
                    if (text) rollData.originNotes = [...(rollData.originNotes ?? []), text];
                }
                // Push the Limit: the tick was used (once per round), a bad failure names the Critical table
                if (chosenIds.includes('talent:pushlimit')) {
                    if (game.combat?.started) await actor.setFlag(SYSTEM_ID, 'pushTheLimit', { combatId: game.combat.id, round: game.combat.round });
                    const failed = !rollData.success && (Number(rollData.ruleDof) || toRuleDegrees(Number(rollData.dof) || 0)) >= 4;
                    const d5 = failed ? (await new Roll('1d5').evaluate()).total : 0;
                    const note = pushOutcome({ ticked: true, success: !!rollData.success, ruleDof: Number(rollData.ruleDof) || toRuleDegrees(Number(rollData.dof) || 0), d5 });
                    if (note) rollData.originNotes = [...(rollData.originNotes ?? []), note];
                }
                // Hotshot Pilot: after the roll the player may take 1 Fatigue for degrees (nothing happens unless he says yes)
                {
                    const hot = hotshotOffer({ talents: talentsOf(actor?.items), skillKey: simpleSkillData.skillKey ?? '', success: !!rollData.success, ruleDof: rollData.ruleDof ?? toRuleDegrees(Number(rollData.dof) || 0), agilityBonus: actor?.system?.characteristics?.agility?.bonus });
                    if (hot.offered && (await foundry.applications.api.DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Hotshot Pilot' }, content: `<p>${hot.text}</p>`, rejectClose: false, modal: false })) === true) {
                        await (await import('../combat/conditions.mjs')).applyFatigue(actor, 1);
                        if (rollData.success) Object.assign(rollData, { dos: (Number(rollData.dos) || 0) + hot.gain * 1, ruleDos: (Number(rollData.ruleDos) || toRuleDegrees(Number(rollData.dos) || 0)) + hot.gain });
                        else Object.assign(rollData, { ruleDof: hot.newDof });
                        rollData.originNotes = [...(rollData.originNotes ?? []), `Hotshot Pilot: 1 level of Fatigue, ${rollData.success ? `+${hot.gain} degree${hot.gain === 1 ? '' : 's'} of success` : `degrees of failure lowered to ${hot.newDof}`}.`];
                    }
                }
                if (chosenIds.includes('talent:inspired')) await consumeInspired(actor);
                const extra = [...(auto.applies ? [auto.note] : []), ...itemNotes(noteIds, itemBonuses)];
                if (extra.length) rollData.originNotes = [...(rollData.originNotes ?? []), ...extra];
                const message = await sendActionDataToChat(simpleSkillData, simpleSkillData.repair ? { [SYSTEM_ID]: { repair: { itemUuid: simpleSkillData.repair.itemUuid, target: rollData.modifiedTarget, modifier: simpleSkillData.repair.modifier, helperActorId: simpleSkillData.repair.helperActorId ?? null, applied: false } } } : undefined);
                if (simpleSkillData.repair) (await import('../combat/repair-service.mjs')).submitRepair(message);
                const retried = await offerRetry(actor, simpleSkillData, rollData);
                try { await simpleSkillData.onResult?.(retried ?? { success: !!rollData.success, dos: Number(rollData.dos) || 0, dof: Number(rollData.dof) || 0, ruleDof: Number(rollData.ruleDof) || toRuleDegrees(Number(rollData.dof) || 0), roll: Number(rollData.roll?.total) || 0 }); } catch (error) { console.warn('Dark Heresy 2e | result handler failed', error); }
            },
        },
    });
    // the total at the end of the dialog: base + every modifier that is already known (limit ±60 as in the roll)
    {
        const el = dialog.element;
        const fixed = Object.entries(simpleSkillData.rollData.modifiers).filter(([k]) => !['difficulty', 'modifier'].includes(k)).reduce((a, [, v]) => a + (Number.parseInt(v, 10) || 0), 0);
        const refresh = () => {
            const base = Number(el.querySelector('#roll-base')?.textContent) || 0;
            const chosen = [...el.querySelectorAll('input[data-item-bonus]:checked')].map((e) => e.dataset.itemBonus);
            const items = Object.values(itemBonusModifiers(chosen, itemBonuses)).reduce((a, b) => a + b, 0);
            const origin = [...el.querySelectorAll('input[data-origin-bonus]:checked')].reduce((a, e) => {
                const b = avail.modifiers.find((x) => String(x.id) === e.dataset.originBonus);
                return a + (b && b.kind !== 'degree' ? Number(b.value) || 0 : 0);
            }, 0);
            const sum = fixed + items + origin + (Number.parseInt(el.querySelector('#difficulty')?.value, 10) || 0) + (Number.parseInt(el.querySelector('#modifier')?.value, 10) || 0);
            const total = el.querySelector('#roll-total');
            if (total) total.textContent = String(base + Math.max(-60, Math.min(60, sum)));
        };
        el.addEventListener('change', refresh);
        el.addEventListener('input', refresh);
        refresh();
    }
    // the base shown in the dialog follows the chosen characteristic
    dialog.element?.querySelector('#roll-characteristic')?.addEventListener('change', (ev) => {
        const base = ev.target.selectedOptions[0]?.dataset.base;
        const span = dialog.element.querySelector('#roll-base');
        if (span && base !== undefined) span.textContent = base;
    });
    if (ctx) section = bindSection(dialog.element, ctx, { skillKey, skillLabel: simpleSkillData.rollData.nameOverride, base: simpleSkillData.rollData.baseTarget });
}

export async function prepareCreateSpecialistSkillPrompt(simpleSkillData) {
    const content = await foundry.applications.handlebars.renderTemplate('systems/dark-heresy-2nd/templates/prompt/add-speciality-prompt.hbs', simpleSkillData);
    await actionDialog({
        title: 'Create Specialist Skill',
        content,
        action: {
            label: 'Add',
            icon: 'fa-solid fa-plus',
            callback: async (element) => {
                const speciality = element.querySelector('#speciality-name').value;
                await simpleSkillData.actor.addSpecialitySkill(simpleSkillData.skillName, speciality);
            },
        },
    });
}

/** The origin section of the dialog: named bonuses as tick boxes, Fate options as one radio group */
function itemBonusHtml(bonuses) {
    const esc = (t) => foundry.utils.escapeHTML?.(String(t)) ?? String(t);
    const rows = bonuses.map((b) => b.kind === 'note'
        ? `<p class="dh-origin-row"><b>${esc(b.item)}</b> <i>${esc(b.condition)}</i></p>`
        : `<label class="dh-origin-row"><input type="checkbox" data-item-bonus="${esc(b.id)}" ${b.preset ? 'checked' : ''} /> <b>${esc(b.item)}</b> ${b.kind === 'auto' ? 'automatic success' : b.modifier !== undefined ? `${b.modifier >= 0 ? '+' : ''}${b.modifier}` : `+${b.degrees * 10} (${b.degrees} EG)`} <i>${esc(b.condition)}</i></label>`);
    return `<div class="dh-panel spacer dh-origin"><h1 class="dh-panel__header">Equipment bonuses</h1>${rows.join('')}</div>`;
}

function originSectionHtml({ modifiers, fate }, fatePoints) {
    const esc = (t) => foundry.utils.escapeHTML?.(String(t)) ?? String(t);
    const rows = modifiers.map((b) => {
        const effect = b.kind === 'degree' ? `+${b.value} degree of success` : `+${b.value}`;
        return `<label class="dh-origin-row"><input type="checkbox" data-origin-bonus="${b.id}" /> <b>${esc(b.name)}</b> ${effect} <i>${esc(b.condition)}</i></label>`;
    });
    const fateRows = fate.map((f) => {
        const effect = f.kind === 'bonus' ? `+${f.value}` : 'automatic success';
        return `<label class="dh-origin-row"><input type="radio" name="origin-fate" value="${f.id}" ${fatePoints < 1 ? 'disabled' : ''} /> <b>${esc(f.name)}</b> ${effect} · costs 1 Fate Point <i>${esc(f.condition)}</i></label>`;
    });
    return `<div class="dh-panel spacer dh-origin"><h1 class="dh-panel__header">Origin bonuses</h1>${rows.join('')}
        <h1 class="dh-panel__header">Fate Point (${fatePoints} available)</h1>
        <label class="dh-origin-row"><input type="radio" name="origin-fate" value="" checked /> No Fate Point</label>${fateRows.join('')}</div>`;
}

/** After a failed test: a retry of a talent (Keen Intuition: once at -10, Clues from the Crowds: once per day), asked once (rules/rule-gaps.mjs) */
async function offerRetry(actor, simpleSkillData, rollData) {
    if (actor && !simpleSkillData.skillKey && !simpleSkillData.isRetry) {
        // Iron Resolve: the retry of a failed Willpower test; the handler of the first test gets the result of the retry (the card shows one outcome)
        const iron = ironResolveOffer({ talents: talentsOf(actor.items), charKey: simpleSkillData.charKey, typeLabel: rollData.type, success: !!rollData.success, retried: false });
        if (!iron) return;
        if ((await foundry.applications.api.DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: iron.label }, content: `<p>${foundry.utils.escapeHTML(iron.text)}</p>`, rejectClose: false, modal: false })) !== true) return;
        const handler = simpleSkillData.onResult;
        simpleSkillData.onResult = null;
        return new Promise((resolve) => {
            actor.rollCharacteristic(simpleSkillData.charKey, rollData.type === 'Characteristic' ? null : rollData.type, { presetModifier: iron.modifier, retry: true, onResult: async (res) => resolve(res) }).then((started) => { if (started === false) resolve(undefined); }).catch(() => resolve(undefined));
        }).finally(() => { simpleSkillData.onResult = handler; });
    }
    if (!actor || !simpleSkillData.skillKey || simpleSkillData.isRetry) return;
    const FLAG = 'cluesFromTheCrowds';
    const now = Number(game.time?.worldTime ?? 0);
    const offer = retryOffer({ talents: namedTalents(actor.items), skillKey: simpleSkillData.skillKey, success: !!rollData.success, retried: !!simpleSkillData.isRetry, usedAt: actor.getFlag(SYSTEM_ID, FLAG) ?? null, now, ambassadorUsed: !!actor.getFlag(SYSTEM_ID, 'ambassadorImperialis') });
    if (!offer) return;
    const ok = await foundry.applications.api.DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: offer.label }, content: `<p>${foundry.utils.escapeHTML(offer.label)}?</p>`, rejectClose: false, modal: false });
    if (ok !== true) return;
    if (offer.once === 'day') await actor.setFlag(SYSTEM_ID, FLAG, now);
    if (offer.once === 'encounter') await actor.setFlag(SYSTEM_ID, 'ambassadorImperialis', true);
    await actor.rollSkill(simpleSkillData.skillKey, simpleSkillData.specKey ?? null, { presetModifier: offer.modifier, retry: true });
}
