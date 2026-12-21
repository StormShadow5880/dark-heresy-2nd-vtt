/**
 * The party overview of the GM: one row per player character with the numbers that are needed at the table, and a group test on the
 * chosen characters. Nothing is changed here; the values are read from the characters and the window follows them.
 */
import { tr } from '../i18n.mjs';
import { buildConditions } from '../combat/condition-list.mjs';
import { solarView } from '../actions/transfers-view.mjs';
import { partyRow } from '../rules/party.mjs';
import { resolveOperation, unclearOperations } from '../actions/gm-executor.mjs';
import { rollGroupTest, testChoices } from '../actions/group-roll.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class PartyOverview extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: 'dh-party-overview',
        classes: ['dh-ui', 'dh-dialog', 'dh-imperial', 'dh-party'],
        position: { width: 860, height: 'auto' },
        window: { title: 'DH2.Party.Title', icon: 'fa-solid fa-people-group', resizable: true },
        actions: {
            openSheet: PartyOverview.#openSheet,
            toggleAll: PartyOverview.#toggleAll,
            rollGroup: PartyOverview.#rollGroup,
            resolveOp: PartyOverview.#resolveOp,
        },
    };

    static PARTS = { body: { template: 'systems/dark-heresy-2nd/templates/prompt/party-overview.hbs', scrollable: ['.dh-party__rows'] } };

    static open() {
        if (!game.user.isGM) return null;
        const app = foundry.applications.instances.get('dh-party-overview') ?? new PartyOverview();
        app.render({ force: true });
        return app;
    }

    showAll = false;
    chosen = new Set();

    actors() {
        return game.actors.filter((a) => a.type === 'acolyte' && (this.showAll || a.hasPlayerOwner));
    }

    async _prepareContext() {
        const actors = this.actors();
        const rows = actors.map((a) => {
            const s = a.system;
            const row = partyRow({
                id: a.id,
                name: a.name,
                img: a.img,
                wounds: s.wounds,
                fatigue: s.fatigue,
                fate: s.fate,
                corruption: s.corruption,
                insanity: s.insanity,
                solar: solarView(a).balance,
                xp: s.experience?.available ?? (s.experience?.total ?? 0) - (s.experience?.used ?? 0),
                conditions: buildConditions(a, { worldTime: game.time?.worldTime, round: game.combat?.started ? game.combat.round : null, isGM: true }).map((c) => c.label),
                owner: game.users.find((u) => !u.isGM && a.testUserPermission(u, 'OWNER'))?.name ?? '',
            });
            return { ...row, chosen: this.chosen.has(a.id) };
        });
        const choices = testChoices(actors);
        const unclear = unclearOperations().map((o) => ({ id: o.id, label: o.label || o.kind, when: new Date(o.at).toLocaleString(game.i18n.lang) }));
        const modes = Object.entries(CONFIG.Dice?.rollModes ?? {}).map(([value, m]) => ({ value, label: game.i18n.localize(m?.label ?? m), selected: value === game.settings.get('core', 'rollMode') }));
        return { modes, unclear, rows, showAll: this.showAll, choices, hasRows: rows.length > 0, title: tr('DH2.Party.Title') };
    }

    /** The window follows the characters */
    _onFirstRender() {
        const again = (doc) => {
            const actor = doc?.parent ?? doc?.actor ?? doc;
            if (actor?.type === 'acolyte') this._refresh();
        };
        this._hooks = ['updateActor', 'createActiveEffect', 'deleteActiveEffect', 'updateActiveEffect', 'createActor', 'deleteActor'].map((name) => [name, Hooks.on(name, again)]);
    }

    _refresh() {
        clearTimeout(this._timer);
        this._timer = setTimeout(() => this.render(), 100);
    }

    _onClose() {
        clearTimeout(this._timer);
        for (const [name, id] of this._hooks ?? []) Hooks.off(name, id);
        this._hooks = [];
    }

    /** the checkboxes are read before every redraw */
    _syncChoice() {
        for (const box of this.element.querySelectorAll('input[data-actor]')) {
            if (box.checked) this.chosen.add(box.dataset.actor);
            else this.chosen.delete(box.dataset.actor);
        }
    }

    static #openSheet(event, target) {
        game.actors.get(target.dataset.actor)?.sheet?.render({ force: true });
    }

    static #toggleAll() {
        this._syncChoice();
        this.showAll = !this.showAll;
        this.render();
    }

    static async #resolveOp(event, target) {
        await resolveOperation(target.dataset.id, target.dataset.decision);
        this.render();
    }

    static async #rollGroup() {
        this._syncChoice();
        const form = this.element.querySelector('.dh-party__test');
        const test = form.elements.test.value;
        const modifier = form.elements.modifier.value;
        const actors = this.actors().filter((a) => this.chosen.has(a.id));
        await rollGroupTest(actors, test, modifier, form.elements.mode.value);
    }
}
