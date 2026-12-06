/**
 * The window of the psychic disciplines: five trees (graph and list), the state of every power and, per power, what it asks for.
 * Nothing is bought or calculated here: prices and checks come from the "Spend EP" catalogue, "Learn" opens its confirmation.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { buildCatalog } from '../rules/catalog.mjs';
import { buildTreeView } from '../rules/psychic-tree-view.mjs';
import { DISCIPLINE_LIST } from '../rules/psychic-tree.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class PsychicTreeApp extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        classes: ['dh-ui', 'dh-dialog', 'dh-psytree-window'],
        position: { width: 900, height: 780 },
        window: { title: 'Psychic Disciplines', icon: 'fa-solid fa-eye', resizable: true },
    };

    static PARTS = { body: { template: 'systems/dark-heresy-2nd/templates/prompt/psychic-tree.hbs', scrollable: ['.dh-psytree'] } };

    static open(actor, discipline = null) {
        const app = new PsychicTreeApp(actor, discipline);
        app.render({ force: true });
        return app;
    }

    constructor(actor, discipline = null, options = {}) {
        super({ ...options, id: `dh-psytree-${actor.id}` });
        this.actor = actor;
        this.discipline = discipline ?? DISCIPLINE_LIST[0].id;
        this.selected = null;
        this._index = null;
    }

    async _loadPowers() {
        if (this._index) return this._index;
        const pack = game.packs.get(`${SYSTEM_ID}.psychic-powers`);
        const entries = pack ? [...(await pack.getIndex({ fields: ['img', 'system.cost', 'system.discipline', 'system.prerequisite'] }))] : [];
        this._index = entries.map((e) => ({ id: e._id, name: e.name, img: e.img, discipline: e.system?.discipline ?? '', prerequisite: e.system?.prerequisite ?? '', cost: Number(e.system?.cost) || 0 }));
        return this._index;
    }

    async _prepareContext() {
        const powers = await this._loadPowers();
        const catalog = buildCatalog(this.actor, { talents: [], powers }, { isGM: game.user.isGM });
        const rows = catalog.tabs.power;
        const tabs = DISCIPLINE_LIST.map((d) => {
            const v = buildTreeView(rows, d.id);
            return { id: d.id, name: d.name, active: d.id === this.discipline, owned: v.owned, total: v.total };
        });
        const tree = buildTreeView(rows, this.discipline, { selected: this.selected, available: catalog.available });
        const detail = tree.nodes.find((n) => n.selected) ?? null;
        return { tabs, tree, detail };
    }

    /** The window follows the character: a learned power, spent EP or a changed Psy Rating draw it again */
    _onFirstRender() {
        const again = (doc) => {
            const actor = doc?.actor ?? doc;
            if (actor?.id === this.actor.id) this.render();
        };
        this._hooks = ['createItem', 'deleteItem', 'updateActor'].map((name) => [name, Hooks.on(name, again)]);
    }

    _onClose() {
        for (const [name, id] of this._hooks ?? []) Hooks.off(name, id);
        this._hooks = [];
    }

    _onRender() {
        const el = this.element;
        el.querySelectorAll('[data-discipline]').forEach((b) =>
            b.addEventListener('click', () => {
                this.discipline = b.dataset.discipline;
                this.selected = null;
                this.render();
            }),
        );
        el.querySelectorAll('[data-power]').forEach((b) =>
            b.addEventListener('click', () => {
                this.selected = b.dataset.power;
                this.render();
            }),
        );
        el.querySelectorAll('[data-open-power]').forEach((b) =>
            b.addEventListener('click', async () => {
                const entry = (await this._loadPowers()).find((p) => p.name === b.dataset.openPower);
                const doc = entry ? await game.packs.get(`${SYSTEM_ID}.psychic-powers`)?.getDocument(entry.id) : null;
                if (doc) doc.sheet.render(true);
                else ui.notifications.warn('The power card could not be found.');
            }),
        );
        el.querySelectorAll('[data-learn]').forEach((b) =>
            b.addEventListener('click', async () => {
                const entry = (await this._loadPowers()).find((p) => p.name === b.dataset.learn);
                if (!entry) return;
                const { SpendCatalog } = await import('../prompts/spend-catalog.mjs');
                SpendCatalog.open(this.actor, { kind: 'power', key: entry.id });
            }),
        );
    }
}
