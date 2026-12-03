/**
 * Starts a general opposed test (skills and characteristics, DH2 core rules p. 24) between this character and the targeted token:
 * the initiator and the opponent each choose their characteristic or skill, then the exchange card takes over (actions/opposed-exchange.mjs).
 */
import { startExchange } from './opposed-exchange.mjs';
import { DIALOG_CLASSES } from '../prompts/dialog-helpers.mjs';

/** The tests an actor can be opposed with: characteristics and skills (specialisations are not offered) */
export function testOptions(actor) {
    const characteristics = Object.entries(actor.characteristics ?? {}).map(([key, c]) => ({ value: `c:${key}`, label: `${c.label ?? c.short} (${c.total})` }));
    const skills = Object.entries(actor.skills ?? {})
        .filter(([, s]) => !s.isSpecialist)
        .map(([name, s]) => ({ value: `s:${name}`, label: `${s.label ?? name} (${s.current})` }));
    return [...characteristics, ...skills];
}

/** One chosen test as the side of the exchange */
export function sideOf(actor, value) {
    const [kind, key] = value.split(/:(.+)/);
    if (kind === 'c') {
        const c = actor.characteristics[key];
        return { uuid: actor.uuid, name: actor.name, label: c.short ?? c.label, target: c.total, bonus: c.bonus ?? Math.floor(c.total / 10) };
    }
    const skill = actor.skills[key];
    return { uuid: actor.uuid, name: actor.name, label: skill.label ?? key, target: skill.current, bonus: actor.skillBonus(skill) };
}

const options = (list, selected) => list.map((o) => `<option value="${o.value}" ${o.value === selected ? 'selected' : ''}>${foundry.utils.escapeHTML(o.label)}</option>`).join('');

export async function startGeneralOpposed(actor) {
    const targetToken = game.user.targets?.first?.() ?? [...(game.user.targets ?? [])][0];
    const opponent = targetToken?.actor;
    if (!actor || !opponent) return ui.notifications.warn('Target the token you test against first (select it and press T, or right click > Target).');
    if (opponent.id === actor.id && opponent.uuid === actor.uuid) return ui.notifications.warn('Choose another character as the opponent.');
    const mine = testOptions(actor);
    const theirs = testOptions(opponent);
    const content = `<form class="dh-ui dh-dialog">
        <div class="form-group"><label>${foundry.utils.escapeHTML(actor.name)}</label><select name="initiator">${options(mine, 'c:strength')}</select></div>
        <div class="form-group"><label>${foundry.utils.escapeHTML(opponent.name)}</label><select name="opponent">${options(theirs, 'c:strength')}</select></div>
    </form>`;
    const choice = await foundry.applications.api.DialogV2.prompt({
        classes: DIALOG_CLASSES,
        window: { title: 'Opposed Test' },
        content,
        rejectClose: false,
        ok: { label: 'Start', icon: 'fa-solid fa-dice-d20', callback: (event, button) => ({ initiator: button.form.elements.initiator.value, opponent: button.form.elements.opponent.value }) },
    });
    if (!choice) return null;
    const a = sideOf(actor, choice.initiator);
    const b = sideOf(opponent, choice.opponent);
    return startExchange({ kind: 'Opposed Test', title: a.label === b.label ? `Opposed ${a.label}` : `${a.label} vs ${b.label}`, subtitle: `${actor.name} → ${opponent.name}`, variant: 'dh2', initiator: a, opponent: b });
}
