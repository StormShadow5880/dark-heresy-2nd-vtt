/**
 * Player overview (GM only, read-only): EP, Solar and gear of all player characters; one table for the party, one view per character.
 * The numbers come from what the characters record (xpLog, solarLog, items); see rules/overview.mjs.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { partyOverview, overviewText } from '../rules/overview.mjs';
import { regions } from './player-overview-html.mjs';

const { ApplicationV2 } = foundry.applications.api;
const T = (k, p) => tr(`DH2.Overview.${k}`, p);

/** Item types that are belongings (no talents, traits, powers or injuries) */
const GEAR_TYPES = ['ammunition', 'armour', 'armourModification', 'backpack', 'consumable', 'cybernetic', 'drug', 'forceField', 'gear', 'tool', 'weapon', 'weaponModification'];

/** The player characters (an owner who is not a GM) as plain data for the pure module */
export function readCharacters() {
    return game.actors.filter((a) => a.type === 'acolyte' && a.hasPlayerOwner).map((a) => ({
        id: a.id,
        name: a.name,
        xp: { total: a.system?.experience?.total, used: a.system?.experience?.used, log: a.getFlag(SYSTEM_ID, 'xpLog') ?? [] },
        solar: { balance: a.system?.solar, log: a.getFlag(SYSTEM_ID, 'solarLog') ?? [] },
        items: [...a.items].filter((i) => GEAR_TYPES.includes(i.type)).map((i) => ({ name: i.name, type: i.type, qty: i.system?.quantity, start: !!i.getFlag(SYSTEM_ID, 'startItem') })),
        startSolar: a.getFlag(SYSTEM_ID, 'creator')?.startSolar?.amount ?? 0,
    }));
}

export class PlayerOverview extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-player-overview', classes: ['dh-ui', 'dh-dialog', 'dh-imperial', 'dh-player-overview'], position: { width: 880, height: 640 }, window: { title: 'DH2.Overview.Title', icon: 'fa-solid fa-table-list', resizable: true } };
    #tab = 'xp';
    #char = '';

    static open() {
        if (!game.user.isGM) return null;
        const w = foundry.applications.instances.get(PlayerOverview.DEFAULT_OPTIONS.id) ?? new PlayerOverview();
        return w.render({ force: true });
    }

    #ctx() {
        return {
            tab: this.#tab, char: this.#char,
            fmt: (ts) => new Date(ts).toLocaleString(game.i18n?.lang, { dateStyle: 'short', timeStyle: 'short' }),
            category: (c) => (game.i18n.has(`DH2.Overview.Cat.${c.replace(/ /g, '')}`) ? tr(`DH2.Overview.Cat.${c.replace(/ /g, '')}`) : c),
            typeName: (t) => tr(`DH2.Overview.Type.${t}`),
        };
    }

    async _renderHTML() {
        const party = partyOverview(readCharacters());
        return { party, html: regions(party, this.#ctx(), T) };
    }

    _replaceHTML(result, content) {
        this._party = result.party;
        content.innerHTML = `<div class="po-main"><div class="po-nav-wrap">${result.html.nav}</div><div class="po-body">${result.html.body}</div></div>`;
        content.classList.add('dh-po-content');
        const root = content.querySelector('.po-main');
        root.querySelector('[data-pick]')?.addEventListener('change', (e) => { this.#char = e.target.value; this.render(); });
        for (const b of root.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { this.#tab = b.dataset.tab; this.render(); });
        for (const b of root.querySelectorAll('[data-char]')) b.addEventListener('click', () => { this.#char = b.dataset.char; this.render(); });
        root.querySelector('[data-copy]')?.addEventListener('click', async () => {
            await navigator.clipboard.writeText(overviewText(this._party, (k) => T(k)));
            ui.notifications.info(T('Copied'));
        });
    }
}
