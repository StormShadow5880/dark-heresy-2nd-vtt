/**
 * Treasure board window (the design of the "Schatztafel"): the same board for the GM and all players, live.
 * The window is built ONCE (shell with five regions); a change only repaints the region / group whose HTML changed, so scroll position,
 * the focused input and collapsed groups survive. Animations come from the DIFF of two board states, never from a repaint.
 * The character of a player is fixed (game.user.character, frozen when the board opens): there is no choice in the window.
 * The HTML itself: loot-html.mjs (pure, tested); the rules: rules/loot/board.mjs + view.mjs.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import * as B from '../rules/loot/board.mjs';
import { buildViewModel, diffBoards, tooltipOf } from '../rules/loot/view.mjs';
import * as H from './loot-html.mjs';
import { LOOT_BOARD, currentBoard, linesOfTokens, lootOp, rollRandomLoot, suggestedWear, wearOn } from './loot-service.mjs';

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const T = (k, p) => tr(`DH2.Loot.${k}`, p);
const REGIONS = ['header', 'listhead', 'list', 'aside', 'footer'];
const SOUNDS = { claim: 'sounds/lock.wav', open: 'sounds/notify.wav', add: 'sounds/dice.wav', close: 'sounds/notify.wav' };

export class LootWindow extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-loot', classes: ['dh-ui', 'dh-loot-window'], position: { width: 1120, height: 760 }, window: { title: 'DH2.Loot.Title', icon: 'fa-solid fa-sack-dollar', resizable: true, contentClasses: ['dh-loot-content'] } };
    #prev = null;
    #collapsed = new Set();
    #cache = {};
    #hooks = [];
    #timer = null;

    static open() {
        const w = foundry.applications.instances.get(LootWindow.DEFAULT_OPTIONS.id) ?? new LootWindow();
        return w.render({ force: true });
    }

    /** Foundry data of a character for the people list */
    static #info(actorId, userId) {
        const a = game.actors.get(actorId);
        return { name: a?.name, img: a?.img, active: userId ? game.users.get(userId)?.active !== false : true };
    }

    async _renderHTML() {
        const board = currentBoard();
        if (!board) { this.#prev = null; return { regions: H.noBoardRegions(game.user.isGM, T), board: null, fx: {}, diff: null }; }
        const me = { userId: game.user.id, isGM: game.user.isGM };
        const vm = buildViewModel(board, me, LootWindow.#info);
        const diff = diffBoards(this.#prev, board);
        const fx = { added: new Set(diff.addedLines), claims: new Set(diff.newClaims.map((c) => `${c.lineId}:${c.actorId}`)), closed: diff.closed };
        this.#prev = foundry.utils.deepClone(board);
        const regions = vm.phase === 'draft' && vm.role !== 'gm'
            ? { ...H.regions({ ...vm, groups: [], people: [], count: 0 }, T, fx), list: H.emptyHtml(vm, T), aside: '', footer: '', listhead: '' }
            : H.regions(vm, T, fx, this.#collapsed);
        return { regions, board, vm, fx, diff };
    }

    async _replaceHTML(result, content) {
        let fresh = false;
        if (!content.querySelector('.lb-main')) { content.innerHTML = H.SHELL; this.#cache = {}; this.#bind(content); fresh = true; }
        const root = content.querySelector('.lb-main');
        if (fresh && result.vm) { root.classList.add('opening'); setTimeout(() => root.classList.remove('opening'), 1200); }
        const { regions, diff } = result;
        root.classList.toggle('is-done', result.vm?.phase === 'done');
        if (diff?.opened) { root.classList.add('opening'); setTimeout(() => root.classList.remove('opening'), 1200); }
        for (const name of REGIONS) {
            const el = root.querySelector(`[data-region="${name}"]`);
            const html = regions[name] ?? '';
            if (name === 'list') this.#patchList(el, html);
            else if (name === 'aside') this.#patchAside(el, html, diff);
            else if (this.#cache[name] !== html) { el.innerHTML = html; this.#cache[name] = html; }
        }
        if (diff && !diff.first) this.#sounds(diff, result.vm);
    }

    /** Group by group: an unchanged group is not touched (hover, scroll and focus stay) */
    #patchList(el, html) {
        const next = document.createElement('div');
        next.innerHTML = html;
        const wanted = [...next.children];
        const have = new Map([...el.children].map((c) => [c.dataset.key ?? '#', c]));
        if (!wanted.every((c) => c.dataset.key) || wanted.length === 0) { if (this.#cache.list !== html) { el.innerHTML = html; this.#cache.list = html; } return; }
        el.querySelectorAll(':scope > :not([data-key])').forEach((c) => c.remove());
        let anchor = null;
        for (const w of wanted) {
            const old = have.get(w.dataset.key);
            if (old) {
                if (old.outerHTML !== w.outerHTML) {
                    // a collapsed group keeps its state; the rows are replaced one by one
                    this.#patchRows(old, w);
                }
                have.delete(w.dataset.key);
                if (anchor ? old.previousElementSibling !== anchor : el.firstElementChild !== old) (anchor ? anchor.after(old) : el.prepend(old));
                anchor = old;
            } else {
                (anchor ? anchor.after(w) : el.prepend(w));
                anchor = w;
            }
        }
        for (const c of have.values()) c.remove();
        this.#cache.list = html;
    }

    #patchRows(oldGroup, newGroup) {
        const oldHead = oldGroup.querySelector(':scope > .lb-grouphead');
        const newHead = newGroup.querySelector(':scope > .lb-grouphead');
        if (oldHead.outerHTML !== newHead.outerHTML) oldHead.replaceWith(newHead);
        oldGroup.className = newGroup.className;
        const box = oldGroup.querySelector(':scope > .lb-rows');
        const nextRows = [...newGroup.querySelectorAll(':scope > .lb-rows > .lb-row')];
        const have = new Map([...box.children].map((c) => [c.dataset.key, c]));
        let anchor = null;
        for (const n of nextRows) {
            const old = have.get(n.dataset.key);
            let cur = n;
            if (old) {
                have.delete(n.dataset.key);
                const strip = (e) => e.outerHTML.replace(/ enter(?=[" ])/g, '');
                if (strip(old) !== strip(n)) old.replaceWith(n); else cur = old;
            }
            if (anchor ? cur.previousElementSibling !== anchor : box.firstElementChild !== cur) (anchor ? anchor.after(cur) : box.prepend(cur));
            anchor = cur;
        }
        for (const c of have.values()) c.remove();
    }

    /** Aside: keeps a focused input (value, caret) and animates the Solar counter and bar */
    #patchAside(el, html, diff) {
        if (this.#cache.aside === html) return;
        this.#cache.aside = html;
        const focus = el.querySelector('input:focus');
        const keep = focus ? { value: focus.value, a: focus.selectionStart, b: focus.selectionEnd } : null;
        const oldCount = Number(el.querySelector('[data-count]')?.dataset.count);
        const oldBar = [...el.querySelectorAll('.lb-bar i')].map((i) => i.style.width);
        el.innerHTML = html;
        if (keep) {
            const input = el.querySelector('input[data-money]');
            if (input) { input.value = keep.value; input.focus(); try { input.setSelectionRange(keep.a, keep.b); } catch { /* number input */ } }
        }
        if (!diff || diff.first) return;
        const bars = [...el.querySelectorAll('.lb-bar i')];
        bars.forEach((b, i) => { const to = b.style.width; if (oldBar[i] !== undefined) { b.style.width = oldBar[i]; void b.offsetWidth; requestAnimationFrame(() => { b.style.width = to; }); } });
        const num = el.querySelector('[data-count]');
        if (num && Number.isFinite(oldCount) && oldCount !== Number(num.dataset.count) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const to = Number(num.dataset.count);
            const t0 = performance.now();
            const step = (t) => { const k = Math.min(1, (t - t0) / 450); num.textContent = String(Math.round(oldCount + (to - oldCount) * k)); if (k < 1 && num.isConnected) requestAnimationFrame(step); };
            requestAnimationFrame(step);
        }
    }

    #sounds(diff, vm) {
        if (!game.settings.get(SYSTEM_ID, 'lootSounds')) return;
        const play = (src) => { try { foundry.audio.AudioHelper.play({ src, volume: 0.35, autoplay: true, loop: false }, false); } catch { /* sound is optional */ } };
        if (diff.closed) play(SOUNDS.close);
        else if (diff.opened) play(SOUNDS.open);
        else if (diff.newClaims.some((c) => c.actorId === vm.myActorId)) play(SOUNDS.claim);
        else if (diff.addedLines.length) play(SOUNDS.add);
    }

    /* ---------------------------------- events ---------------------------------- */

    #bind(content) {
        content.addEventListener('click', (ev) => {
            const el = ev.target.closest('[data-act]');
            if (!el || el.disabled) return;
            this.#act(el.dataset.act, el, content);
        });
        const tip = (el, on) => {
            if (!on) return game.tooltip.deactivate();
            const line = currentBoard()?.lines.find((l) => l.id === el.dataset.tip);
            if (!line) return;
            game.tooltip.activate(el, { html: H.tooltipHtml(tooltipOf(line), line, T), cssClass: 'dh-tooltip lb-tooltip', direction: 'RIGHT' });
        };
        content.addEventListener('mouseover', (ev) => { const el = ev.target.closest('[data-tip]'); if (el && !el.contains(ev.relatedTarget)) tip(el, true); });
        content.addEventListener('mouseout', (ev) => { const el = ev.target.closest('[data-tip]'); if (el && !el.contains(ev.relatedTarget)) tip(el, false); });
        content.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('[data-money]')) { ev.preventDefault(); this.#act('money', ev.target, content); } });
    }

    #line(el) { return currentBoard()?.lines.find((l) => l.id === el.dataset.line); }

    async #act(act, el, content) {
        const board = currentBoard();
        switch (act) {
            case 'new': return lootOp('new', { name: content.querySelector('[data-name]')?.value ?? '' });
            case 'fold': {
                const g = el.dataset.group;
                if (this.#collapsed.has(g)) this.#collapsed.delete(g); else this.#collapsed.add(g);
                el.closest('.lb-group')?.classList.toggle('is-shut', this.#collapsed.has(g));
                el.setAttribute('aria-expanded', String(!this.#collapsed.has(g)));
                this.#cache.list = null;
                return;
            }
            case 'claim': {
                const l = this.#line(el);
                const mine = board?.players?.[game.user.id]?.actorId;
                if (!l || !mine) return;
                return lootOp(l.claims.includes(mine) ? 'unclaim' : 'claim', { lineId: l.id });
            }
            case 'money': {
                const mine = board?.players?.[game.user.id]?.actorId;
                const input = content.querySelector('[data-money]');
                const n = Number(input?.value);
                if (!board || !mine) return;
                const probe = B.setMoneyClaim(structuredClone(board), mine, n);
                if (!probe.ok) return ui.notifications.warn(T(`Rejected.${probe.reason}`) + (probe.available !== undefined ? ` (${probe.available})` : ''));
                return lootOp('money', { amount: n });
            }
            case 'sheet': return this.#sheet(this.#line(el));
            case 'edit': return this.#edit(this.#line(el));
            case 'tokens': return this.#addTokens();
            case 'random': return this.#addRandom();
            case 'fund': return this.#fund();
            case 'open': return lootOp('open');
            case 'review': return this.#review(board);
            case 'discard': if (await this.#ask('Discard', 'DiscardConfirm')) lootOp('discard'); return;
            case 'fresh': return lootOp('new', { name: '' });
            case 'summary': return this.#summary(board);
            default:
        }
    }

    /** Read-only look at the item: a temporary copy of the snapshot (nothing is created in the world) */
    async #sheet(line) {
        if (!line?.data) return;
        try {
            const data = foundry.utils.deepClone(line.data);
            delete data._id;
            data.ownership = { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER };
            const item = new Item.implementation(data);
            // read only for everybody (a GM owns everything): the sheet is told so and cannot save
            item.sheet.options.editable = false;
            item.sheet._updateObject = async () => {};
            await item.sheet.render(true, { editable: false });
        } catch (e) { console.warn('Dark Heresy 2e | loot sheet', e); }
    }

    async #ask(title, text) {
        return DialogV2.confirm({ window: { title: T(title) }, content: `<p>${foundry.utils.escapeHTML(T(text))}</p>`, classes: ['dh-ui', 'dh-dialog', 'dh-loot-dialog'], rejectClose: false, modal: false }).catch(() => false);
    }

    /** GM: decide (assign), split, remove */
    async #edit(line) {
        const board = currentBoard();
        if (!line || !board) return;
        const vm = buildViewModel(board, { userId: game.user.id, isGM: true }, LootWindow.#info);
        const dlg = new DialogV2({ window: { title: line.name, icon: 'fa-solid fa-gavel' }, classes: ['dh-ui', 'dh-dialog', 'dh-loot-dialog'], content: H.decideHtml(line, vm, T), buttons: [{ action: 'close', label: T('Close'), default: true }], modal: false });
        await dlg.render({ force: true });
        const root = dlg.element;
        root.addEventListener('click', (ev) => {
            const pick = ev.target.closest('[data-pick]');
            if (pick) { lootOp('assign', { lineId: line.id, actorId: pick.dataset.pick || null }); dlg.close(); }
            else if (ev.target.closest('[data-split]')) {
                const n = Number(root.querySelector('[name="qty"]')?.value);
                if (Number.isInteger(n) && n >= 1 && n < line.qty) { lootOp('split', { lineId: line.id, qty: n }); dlg.close(); }
            } else if (ev.target.closest('[data-unwear]')) { lootOp('unwear', { lineId: line.id }); dlg.close(); }
            else if (ev.target.closest('[data-remove]')) { lootOp('remove', { lineId: line.id }); dlg.close(); }
        });
    }

    async #fund() {
        const n = await DialogV2.prompt({ window: { title: T('AddMoney') }, classes: ['dh-ui', 'dh-dialog', 'dh-loot-dialog'], content: `<div class="lb-dialog"><p>${foundry.utils.escapeHTML(T('AddMoneyText'))}</p><input class="lb-input" type="number" name="n" min="1" step="1" value="100"></div>`, ok: { label: T('AddMoney'), callback: (e, b) => Number(b.form.elements.n.value) }, rejectClose: false, modal: false }).catch(() => null);
        if (Number.isSafeInteger(n) && n > 0) lootOp('addMoney', { amount: n });
    }

    /** GM: the whole distribution before the final close */
    async #review(board) {
        if (!board) return;
        const vm = buildViewModel(board, { userId: game.user.id, isGM: true }, LootWindow.#info);
        const ok = await DialogV2.confirm({ window: { title: T('ReviewTitle'), icon: 'fa-solid fa-scroll' }, classes: ['dh-ui', 'dh-dialog', 'dh-loot-dialog'], content: H.reviewHtml(board, vm, T), yes: { label: T('Finalize') }, no: { label: T('Cancel') }, rejectClose: false, modal: false }).catch(() => false);
        if (ok) lootOp('close');
    }

    async #summary(board) {
        if (!board) return;
        const vm = buildViewModel(board, { userId: game.user.id, isGM: false }, LootWindow.#info);
        const me = vm.people.find((p) => p.you);
        await DialogV2.prompt({ window: { title: board.status === 'closed' ? T('Protocol') : `${me?.name ?? ''} · ${vm.money.mine} Solar`, icon: 'fa-solid fa-scroll' }, classes: ['dh-ui', 'dh-dialog', 'dh-loot-dialog'], content: H.summaryHtml(board, vm, T), ok: { label: T('Close') }, rejectClose: false, modal: false }).catch(() => null);
    }

    /** House rule: the GM picks the wear per enemy (suggestion by the wounds at death). null = cancelled */
    async #askWear(tokens) {
        if (!wearOn()) return {};
        const rows = tokens.filter((t) => t.actor && t.actor.type !== 'acolyte').map((t) => `<label class="lb-wearrow"><span>${foundry.utils.escapeHTML(t.name)}</span><select name="${t.id}">${['clean', 'worn', 'shot'].map((l) => `<option value="${l}" ${suggestedWear(t) === l ? 'selected' : ''}>${foundry.utils.escapeHTML(T(`Wear.Level.${l}`))}</option>`).join('')}</select></label>`).join('');
        if (!rows) return {};
        return DialogV2.prompt({ window: { title: T('Wear.Title'), icon: 'fa-solid fa-shield-halved' }, classes: ['dh-ui', 'dh-dialog', 'dh-loot-dialog'], content: `<div class="lb-dialog"><p>${foundry.utils.escapeHTML(T('Wear.Text'))}</p>${rows}</div>`, ok: { label: T('Wear.Ok'), callback: (e, b) => Object.fromEntries([...new FormData(b.form)].map(([k, v]) => [k, String(v)])) }, rejectClose: false, modal: false }).catch(() => null);
    }

    async #addRandom() {
        const tokens = canvas?.tokens?.controlled ?? [];
        if (!tokens.length) return ui.notifications.warn(T('NoTokens'));
        const levels = await this.#askWear(tokens);
        if (!levels) return;
        const r = await rollRandomLoot(tokens, levels);
        if (!r) return;
        if (!r.lines.length && !r.money) return ui.notifications.info(T('RandomNothing'));
        if (r.lines.length) lootOp('addLines', { lines: r.lines });
        if (r.money) lootOp('addMoney', { amount: r.money });
        ui.notifications.info(T('RandomDone', { n: r.lines.length, money: r.money, tokens: tokens.length }));
    }

    async #addTokens() {
        const tokens = canvas?.tokens?.controlled ?? [];
        if (!tokens.length) return ui.notifications.warn(T('NoTokens'));
        const looted = tokens.filter((t) => t.document.getFlag(SYSTEM_ID, 'looted'));
        if (looted.length) {
            const ok = await DialogV2.confirm({ window: { title: T('AddFromTokens') }, classes: ['dh-ui', 'dh-dialog', 'dh-loot-dialog'], content: `<p>${foundry.utils.escapeHTML(T('AlreadyLooted', { names: looted.map((t) => t.name).join(', ') }))}</p>`, rejectClose: false, modal: false }).catch(() => false);
            if (!ok) return;
        }
        const levels = await this.#askWear(tokens);
        if (!levels) return;
        const { lines, skipped } = linesOfTokens(tokens, levels);
        if (!lines.length) return ui.notifications.info(T('NothingToLoot'));
        lootOp('addLines', { lines });
        const id = currentBoard()?.id;
        for (const t of tokens) await t.document.setFlag(SYSTEM_ID, 'looted', id).catch(() => {});
        ui.notifications.info(T('Added', { n: lines.length, skipped }));
    }

    /* ---------------------------------- live refresh ---------------------------------- */

    _onRender() {
        if (this.#hooks.length) return;
        const again = () => { clearTimeout(this.#timer); this.#timer = setTimeout(() => this.rendered && this.render(), 60); };
        const mine = (actor) => !!Object.values(currentBoard()?.players ?? {}).some((p) => p.actorId === actor.id);
        // the very first save CREATES the setting document (createSetting), later saves update it (updateSetting)
        for (const h of ['createSetting', 'updateSetting']) this.#hooks.push([h, Hooks.on(h, (s) => s.key === `${SYSTEM_ID}.${LOOT_BOARD}` && again())]);
        this.#hooks.push(['updateActor', Hooks.on('updateActor', (a) => mine(a) && again())]);
        this.#hooks.push(['updateUser', Hooks.on('updateUser', again)]);
        // connect / disconnect are no document updates: dims the seat of somebody who left
        this.#hooks.push(['userConnected', Hooks.on('userConnected', again)]);
    }

    _onClose() {
        this.#prev = null;
        this.#cache = {};
        for (const [h, id] of this.#hooks) Hooks.off(h, id);
        this.#hooks = [];
        clearTimeout(this.#timer);
        game.tooltip?.deactivate?.();
    }
}
