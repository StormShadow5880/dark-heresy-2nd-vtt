/** Group test: the Foundry side (the process is in group-roll-flow.mjs) */
import { tr } from '../i18n.mjs';
import { targetOf } from '../rules/party.mjs';
import { visibilityOf } from '../rules/roll-visibility.mjs';
import { groupRollFlow } from './group-roll-flow.mjs';

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));

/** The tests offered: characteristics, plain skills and every taken speciality of the chosen characters (one entry per skill + speciality) */
export function testChoices(actors) {
    const first = actors[0];
    if (!first) return { chars: [], skills: [], specs: [] };
    const chars = Object.entries(first.system.characteristics ?? {}).map(([k, c]) => ({ value: `char:${k}`, label: c.label }));
    const skills = Object.entries(first.system.skills ?? {}).filter(([, s]) => !s.isSpecialist).map(([k, s]) => ({ value: `skill:${k}`, label: s.label }));
    const specs = new Map();
    for (const actor of actors) {
        for (const [k, s] of Object.entries(actor.system.skills ?? {})) {
            if (!s.isSpecialist) continue;
            for (const [specKey, spec] of Object.entries(s.specialities ?? {})) if (spec.taken) specs.set(`spec:${k}.${specKey}`, `${s.label}: ${spec.label}`);
        }
    }
    return { chars, skills, specs: [...specs].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)) };
}

// no animation of its own: the rolls travel with the chat message, which carries the visibility of the whole test
const roll = (actor, target) => actor.rollCheck(target, { show: false });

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
export async function rollGroupTest(actors, test, modifier, mode = game.settings.get('core', 'rollMode')) {
    const env = {
        isGM: () => !!game.user?.isGM,
        targetOf,
        roll,
        post: async (card) => {
            // the single rolls, the summary and the card are one message: one visibility for all of it
            const visibility = visibilityOf(mode, { authorId: game.user.id, gmIds: game.users.filter((u) => u.isGM).map((u) => u.id) });
            await ChatMessage.create({
                author: game.user.id,
                style: CONST.CHAT_MESSAGE_STYLES.OTHER,
                content: cardHtml(card),
                rolls: card.rows.map((r) => r.roll).filter(Boolean),
                speaker: { alias: tr('DH2.Party.Speaker') },
                ...(visibility.whisper ? { whisper: visibility.whisper } : {}),
                blind: visibility.blind,
            });
        },
        notify: (key) => ui.notifications.warn(tr(`DH2.Party.Msg.${key}`)),
    };
    return groupRollFlow(env, { actors, test, modifier });
}
