/**
 * The window of the psychic disciplines: five trees (graph and list), the state of every power and, per power, what it asks for.
 * Nothing is bought or calculated here: prices and checks come from the "Spend EP" catalogue, "Learn" opens its confirmation.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { buildCatalog } from '../rules/catalog.mjs';
import { ACCENTS, buildTreeView } from '../rules/psychic-tree-view.mjs';
import { isPsychicPowerActive } from '../actions/psychic-effect-manager.mjs';
import { normalizeName } from '../rules/prerequisites.mjs';
import { DISCIPLINE_LIST } from '../rules/psychic-tree.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class PsychicTreeApp extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        classes: ['dh-ui', 'dh-dialog', 'dh-imperial', 'dh-psytree-window'],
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
            return { id: d.id, name: d.name, active: d.id === this.discipline, owned: v.owned, total: v.total, accent: ACCENTS[d.id] };
        });
        const images = new Map(powers.map((p) => [normalizeName(p.name), p.img]));
        // sustained powers burn as an aura in the picture
        const active = new Set(this.actor.items.filter((i) => i.type === 'psychicPower' && isPsychicPowerActive(this.actor, i)).map((i) => normalizeName(i.name)));
        const tree = buildTreeView(rows, this.discipline, { selected: this.selected, available: catalog.available, images, active });
        return { tabs, tree, showMaybe: !!this._showMaybe };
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
        el.querySelectorAll('[data-power]').forEach((b) => {
            b.addEventListener('click', () => {
                // a drag of the picture is no click on a power
                if (this._dragged) return;
                this.openPower(b.dataset.power);
            });
            b.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    this.openPower(b.dataset.power);
                }
            });
        });
        el.querySelector('[data-maybe]')?.addEventListener('change', (ev) => {
            this._showMaybe = ev.currentTarget.checked;
            el.querySelector('.dh-psytree__map')?.classList.toggle('hide-maybe', !this._showMaybe);
        });
        this._bindMap(el);
        this._bindPreview(el);
        this._igniteNew(el);
    }

    /** The way to a power: under the pointer (or the focus) the cheapest way lights up and the caption says what it costs */
    _bindPreview(el) {
        const svg = el.querySelector('.dh-psytree__map');
        const caption = el.querySelector('.dh-psytree__preview');
        if (!svg) return;
        const clear = () => {
            svg.querySelectorAll('.is-preview').forEach((n) => n.classList.remove('is-preview'));
            if (caption) caption.textContent = '';
        };
        const show = (node) => {
            clear();
            const ids = (node.dataset.previewNodes ?? '').split('|').filter(Boolean);
            const edges = (node.dataset.previewEdges ?? '').split('|').filter(Boolean);
            if (!ids.length) return;
            svg.querySelectorAll('[data-node]').forEach((n) => n.classList.toggle('is-preview', ids.includes(n.dataset.node)));
            svg.querySelectorAll('[data-edge]').forEach((e) => e.classList.toggle('is-preview', edges.includes(e.dataset.edge)));
            if (caption) caption.textContent = node.dataset.previewText ?? '';
        };
        svg.querySelectorAll('[data-node]').forEach((node) => {
            node.addEventListener('pointerenter', () => show(node));
            node.addEventListener('pointerleave', clear);
            node.addEventListener('focus', () => show(node));
            node.addEventListener('blur', clear);
        });
    }

    /** A power that is learned since the last drawing ignites (the star flares, the line to it draws itself) */
    _igniteNew(el) {
        const owned = new Set([...el.querySelectorAll('.dh-psytree__node.is-owned')].map((n) => n.dataset.node));
        const before = this._owned?.[this.discipline];
        this._owned ??= {};
        this._owned[this.discipline] = owned;
        if (!before) return;
        const fresh = [...owned].filter((id) => !before.has(id));
        for (const id of fresh) {
            el.querySelector(`.dh-psytree__node[data-node="${CSS.escape(id)}"]`)?.classList.add('is-new');
            el.querySelectorAll('[data-edge]').forEach((e) => {
                if (e.dataset.edge.endsWith(`>${id}`)) e.classList.add('is-new');
            });
        }
    }

    /** The window with the power: what it asks for, the power card and "Learn" (a modal dialog, the tree stays where it is) */
    async openPower(name) {
        const { tree } = await this._prepareContext();
        const detail = tree.nodes.find((n) => normalizeName(n.name) === normalizeName(name));
        if (!detail) return;
        const content = await foundry.applications.handlebars.renderTemplate('systems/dark-heresy-2nd/templates/prompt/psychic-tree-detail.hbs', { detail });
        const buttons = [{ action: 'close', label: 'Close', icon: 'fa-solid fa-xmark', default: true }];
        buttons.unshift({
            action: 'card',
            label: 'Power card',
            icon: 'fa-solid fa-book-open',
            callback: async () => {
                const entry = (await this._loadPowers()).find((p) => p.name === detail.name);
                const doc = entry ? await game.packs.get(`${SYSTEM_ID}.psychic-powers`)?.getDocument(entry.id) : null;
                if (doc) doc.sheet.render(true);
                else ui.notifications.warn('The power card could not be found.');
            },
        });
        if (detail.canBuy) {
            buttons.unshift({
                action: 'learn',
                label: 'Learn',
                icon: 'fa-solid fa-coins',
                callback: async () => {
                    const entry = (await this._loadPowers()).find((p) => p.name === detail.name);
                    if (!entry) return;
                    const { SpendCatalog } = await import('../prompts/spend-catalog.mjs');
                    SpendCatalog.open(this.actor, { kind: 'power', key: entry.id });
                },
            });
        }
        await foundry.applications.api.DialogV2.wait({
            window: { title: detail.name, icon: detail.stateIcon, resizable: false },
            classes: ['dh-ui', 'dh-dialog', 'dh-psymodal-window'],
            position: { width: 440 },
            modal: true,
            rejectClose: false,
            content,
            buttons,
        });
    }

    /** Drag to move, wheel and buttons to zoom (no library: a few lines on the SVG group; the view is kept per discipline) */
    _bindMap(el) {
        const svg = el.querySelector('.dh-psytree__map');
        const vp = el.querySelector('.dh-psytree__viewport');
        if (!svg || !vp) return;
        this._views ??= {};
        const view = (this._views[this.discipline] ??= { x: 0, y: 0, k: 1 });
        const sky = el.querySelector('.dh-psytree__sky');
        // the sky is far away: it follows the pan at 0.35 and the zoom at a fraction (parallax)
        const apply = () => {
            vp.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.k})`);
            const sk = 1 + (view.k - 1) * 0.25;
            sky?.setAttribute('transform', `translate(${view.x * 0.35} ${view.y * 0.35}) scale(${sk})`);
        };
        const zoomAt = (factor, cx, cy) => {
            const k = Math.min(2.5, Math.max(0.5, view.k * factor));
            const f = k / view.k;
            view.x = cx - (cx - view.x) * f;
            view.y = cy - (cy - view.y) * f;
            view.k = k;
            apply();
        };
        // the point of the pointer in the units of the picture
        const toUnits = (ev) => {
            const pt = svg.createSVGPoint();
            pt.x = ev.clientX;
            pt.y = ev.clientY;
            const p = pt.matrixTransform(svg.getScreenCTM().inverse());
            return { x: p.x, y: p.y };
        };
        apply();
        svg.addEventListener('wheel', (ev) => {
            ev.preventDefault();
            const p = toUnits(ev);
            zoomAt(ev.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y);
        }, { passive: false });
        let drag = null;
        svg.addEventListener('pointerdown', (ev) => {
            if (ev.button !== 0) return;
            const p = toUnits(ev);
            drag = { x: p.x, y: p.y, vx: view.x, vy: view.y, moved: false };
        });
        svg.addEventListener('pointermove', (ev) => {
            if (!drag) return;
            const p = toUnits(ev);
            const dx = p.x - drag.x;
            const dy = p.y - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) < 6) return;
            if (!drag.moved) {
                drag.moved = true;
                svg.setPointerCapture?.(ev.pointerId);
                svg.classList.add('is-dragging');
            }
            view.x = drag.vx + dx;
            view.y = drag.vy + dy;
            apply();
        });
        const end = () => {
            if (drag?.moved) {
                this._dragged = true;
                setTimeout(() => (this._dragged = false), 0);
            }
            drag = null;
            svg.classList.remove('is-dragging');
        };
        svg.addEventListener('pointerup', end);
        svg.addEventListener('pointercancel', end);
        const mid = () => ({ x: Number(svg.viewBox.baseVal.width) / 2, y: Number(svg.viewBox.baseVal.height) / 2 });
        el.querySelectorAll('[data-zoom]').forEach((b) =>
            b.addEventListener('click', () => {
                if (b.dataset.zoom === 'reset') Object.assign(view, { x: 0, y: 0, k: 1 }), apply();
                else zoomAt(b.dataset.zoom === 'in' ? 1.25 : 0.8, mid().x, mid().y);
            }),
        );
    }
}
