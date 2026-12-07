/** Group test: the Foundry side (the process is in group-roll-flow.mjs) */
import { tr } from '../i18n.mjs';
import { showDice } from '../rolls/dice-animation.mjs';
import { degreesOfFailure, degreesOfSuccess } from '../rules/degrees.mjs';
import { groupRollFlow } from './group-roll-flow.mjs';

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));

/** The tests offered: characteristics and plain skills (specialist skills have no single value) */
export function testChoices(actors) {
    const first = actors[0];
    if (!first) return { chars: [], skills: [] };
    const chars = Object.entries(first.system.characteristics ?? {}).map(([k, c]) => ({ value: `char:${k}`, label: c.label }));
    const skills = Object.entries(first.system.skills ?? {}).filter(([, s]) => !s.isSpecialist).map(([k, s]) => ({ value: `skill:${k}`, label: s.label }));
    return { chars, skills };
}

function targetOf(actor, test) {
    if (test.kind === 'char') {
        const c = actor.system.characteristics?.[test.key];
        return c ? { base: c.total, label: c.label } : null;
    }
    const s = actor.system.skills?.[test.key];
    return s && !s.isSpecialist ? { base: s.current, label: s.label } : null;
}

async function roll(actor, target) {
    const r = await actor.rollCheck(target);
    return r;
}

function cardHtml(card) {
    const line = (r) => {
        const result = r.success ? tr('DH2.Party.Success', { dos: r.dos }) : tr('DH2.Party.Failure', { dof: r.dof });
        return `<tr class="${r.success ? 'is-success' : 'is-failure'}"><td>${esc(r.name)}</td><td>${r.target}</td><td>${r.rollTotal}</td><td>${result}</td></tr>`;
    };
    const s = card.summary;
    const names = (list) => list.map(esc).join(', ');
    return `<div class="dh-group-roll">
        <h3>${tr('DH2.Party.CardTitle', { test: esc(card.label) })}${card.modifier ? ` <small>${card.modifier > 0 ? '+' : ''}${card.modifier}</small>` : ''}</h3>
        <table><thead><tr><th>${tr('DH2.Party.Who')}</th><th>${tr('DH2.Party.Target')}</th><th>${tr('DH2.Party.Roll')}</th><th>${tr('DH2.Party.Result')}</th></tr></thead><tbody>${card.rows.map(line).join('')}</tbody></table>
        <p><b>${tr('DH2.Party.Summary', { ok: s.succeeded, total: s.total })}</b></p>
        <p><small>${tr('DH2.Party.Best', { names: names(s.best) })} · ${tr('DH2.Party.Worst', { names: names(s.worst) })}</small></p>
        ${card.skipped.length ? `<p><small>${tr('DH2.Party.Skipped', { names: names(card.skipped) })}</small></p>` : ''}
        <p class="hint"><small>${tr('DH2.Party.NoRule')}</small></p>
    </div>`;
}

/** @param actors acolyte actors; @param test 'char:key' | 'skill:key' */
export async function rollGroupTest(actors, test, modifier) {
    const env = {
        isGM: () => !!game.user?.isGM,
        targetOf,
        roll,
        post: async (card) => {
            await ChatMessage.create({
                author: game.user.id,
                style: CONST.CHAT_MESSAGE_STYLES.OTHER,
                content: cardHtml(card),
                rolls: card.rows.map((r) => r.roll).filter(Boolean),
                speaker: { alias: tr('DH2.Party.Speaker') },
            });
        },
        notify: (key) => ui.notifications.warn(tr(`DH2.Party.Msg.${key}`)),
    };
    return groupRollFlow(env, { actors, test, modifier });
}
