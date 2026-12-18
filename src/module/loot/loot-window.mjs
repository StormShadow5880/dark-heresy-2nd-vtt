/**
 * Treasure board window: the same board for the GM and all players, live. Players mark (claim) what they want; the GM decides
 * disputes and closes the board, only then items and Solar are delivered (loot-service.mjs).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import * as B from '../rules/loot/board.mjs';
import { LOOT_BOARD, claimants, currentBoard, linesOfTokens, lootOp, readLog, rollRandomLoot } from './loot-service.mjs';

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const T = (k, d) => tr(`DH2.Loot.${k}`, d);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));

const CSS = `<style>
.dh-loot{display:grid;grid-template-rows:auto 1fr auto;height:100%;min-width:760px;min-height:480px;background:#1B1B1B;color:#E5E1D8;font-size:13px}
.dh-loot header,.dh-loot footer{background:#242424;border:1px solid #625F59;padding:4px 8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.dh-loot header b{color:#C4A962}.dh-loot small,.dh-loot .dim{color:#AAA69E}
.dh-loot .body{display:grid;grid-template-columns:1fr 280px;min-height:0}
.dh-loot .body>*{border:1px solid #625F59;background:#242424;margin:4px;padding:8px;overflow:auto;min-height:0}
.dh-loot h4{color:#C4A962;margin:8px 0 4px;border:0;font-size:1em}.dh-loot h4:first-child{margin-top:0}
.dh-loot .line{display:grid;grid-template-columns:34px 1fr auto;gap:2px 8px;align-items:center;padding:4px 0;border-bottom:1px solid #625F59}
.dh-loot .line.ammo{margin-left:22px}
.dh-loot img.thumb{width:30px;height:30px;object-fit:cover;border:1px solid #625F59;background:#1B1B1B}
.dh-loot .chip{border:1px solid #625F59;padding:0 6px;border-radius:8px;font-size:.8em;color:#AAA69E;white-space:nowrap}
.dh-loot .chip.good{border-color:#C4A962;color:#C4A962}.dh-loot .chip.bad{color:#b46a5a;border-color:#b46a5a}
.dh-loot button{background:#242424;color:#E5E1D8;border:1px solid #625F59;cursor:pointer;width:auto;flex:none;height:auto;line-height:1.3;padding:2px 9px;margin:0}
.dh-loot button.gold{border-color:#C4A962;color:#C4A962}.dh-loot button:disabled{opacity:.5;cursor:not-allowed}
.dh-loot input,.dh-loot select{background:#1B1B1B;color:#E5E1D8;border:1px solid #625F59;height:auto;width:auto}
.dh-loot .acts{display:flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
</style>`;

export class LootWindow extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-loot', classes: ['dh-ui', 'dh-dialog'], position: { width: 960, height: 640 }, window: { title: 'DH2.Loot.Title', icon: 'fa-solid fa-sack-dollar', resizable: true } };
    #actorId = null;
    #hooked = false;

    static open() {
        const w = foundry.applications.instances.get(LootWindow.DEFAULT_OPTIONS.id) ?? new LootWindow();
        return w.render({ force: true });
    }

    #actors() { return claimants(); }
    #actor() {
        const list = this.#actors();
        return list.find((a) => a.id === this.#actorId) ?? list.find((a) => a.id === game.user.character?.id) ?? list[0] ?? null;
    }

    async _renderHTML() {
        const gm = game.user.isGM;
        const board = currentBoard();
        const actor = this.#actor();
        this.#actorId = actor?.id ?? null;
        const header = this.#header(board, gm, actor);
        if (!board || (board.status === 'draft' && !gm)) {
            return `${CSS}<div class="dh-loot">${header}<div class="body" style="grid-template-columns:1fr"><div>${board ? esc(T('NotOpenYet')) : esc(T('NoBoard'))}${gm && !board ? `<p><input data-name placeholder="${esc(T('BoardName'))}" style="width:20em"> <button class="gold" data-new>${esc(T('NewBoard'))}</button></p>` : ''}</div></div><footer></footer></div>`;
        }
        const names = new Map(game.actors.map((a) => [a.id, a.name]));
        const open = board.status === 'open';
        const lines = board.lines;
        const groups = [...new Set(lines.filter((l) => l.kind === 'item').map((l) => l.source))];
        const lineHtml = (l) => {
            const st = B.lineState(l);
            const claimed = l.claims.map((id) => `<span class="chip ${l.assignee === id ? 'good' : ''}">${esc(names.get(id) ?? '?')}</span>`).join(' ');
            const stateChip = st === 'disputed' ? `<span class="chip bad">${esc(T('Disputed'))}</span>` : st === 'assigned' ? `<span class="chip good">${esc(T('AssignedTo', { name: names.get(l.assignee) ?? '?' }))}</span>` : '';
            const mine = actor && l.claims.includes(actor.id);
            const markBtn = open && actor && !l.assignee ? `<button data-mark="${l.id}" class="${mine ? 'gold' : ''}">${esc(T(mine ? 'Withdraw' : 'Mark'))}</button>` : '';
            const gmBtns = gm ? `<select data-assign="${l.id}" title="${esc(T('Decide'))}"><option value="">${esc(T('NoDecision'))}</option>${this.#actors().map((a) => `<option value="${a.id}" ${l.assignee === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>${l.qty > 1 ? `<button data-split="${l.id}" title="${esc(T('SplitTip'))}">${esc(T('Split'))}</button>` : ''}<button data-remove="${l.id}" title="${esc(T('Remove'))}">×</button>` : '';
            const extra = l.kind === 'ammo' ? ` <small>${esc(l.loaded ? T('AmmoLoaded', { n: l.loaded }) : T('Ammo'))}</small>` : '';
            return `<div class="line ${l.kind}">${l.img ? `<img class="thumb" src="${esc(l.img)}" alt="">` : '<span></span>'}<div><b>${l.qty > 1 ? `${l.qty}× ` : ''}${esc(l.name)}</b>${extra}<br>${stateChip} ${claimed}${l.delivered ? `<span class="chip good">${esc(T('DeliveredTo', { name: l.delivered.actorName }))}</span>` : ''}</div><div class="acts">${l.delivered ? '' : markBtn + gmBtns}</div></div>`;
        };
        const sections = groups.map((g) => {
            const own = lines.filter((l) => l.source === g && l.kind === 'item');
            return `<h4>${esc(g)}</h4>${own.map((l) => lineHtml(l) + lines.filter((x) => x.linkedTo === l.id).map(lineHtml).join('')).join('')}`;
        }).join('');
        const orphan = lines.filter((l) => l.kind === 'ammo' && !lines.some((x) => x.id === l.linkedTo));
        const itemsHtml = lines.length ? sections + orphan.map(lineHtml).join('') : `<p class="dim">${esc(T('NoLines'))}</p>`;
        return `${CSS}<div class="dh-loot">${header}<div class="body"><div>${itemsHtml}</div><div>${this.#moneyHtml(board, gm, actor, names, open)}${gm ? this.#logHtml() : ''}</div></div>${this.#footer(board, gm)}</div>`;
    }

    #header(board, gm, actor) {
        const chip = board ? `<span class="chip ${board.status === 'open' ? 'good' : ''}">${esc(T(`Status.${board.status}`))}</span>` : '';
        const who = board?.status === 'open' || gm ? `<label>${esc(T('Character'))} <select data-actor>${this.#actors().map((a) => `<option value="${a.id}" ${a.id === actor?.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>` : '';
        return `<header><b>${esc(board?.name || T('Title'))}</b>${chip}${who}</header>`;
    }

    #moneyHtml(board, gm, actor, names, open) {
        const rest = B.moneyRest(board);
        const mine = actor ? Number(board.money.claims[actor.id]) || 0 : 0;
        const rows = Object.entries(board.money.claims).map(([id, n]) => `<tr><td>${esc(names.get(id) ?? '?')}</td><td style="text-align:right">${n}${board.money.delivered[id] ? ' ✓' : ''}</td></tr>`).join('');
        const pool = gm && board.status !== 'closed' ? `<input type="number" min="0" step="1" data-total value="${board.money.total}" style="width:6em"> <button data-addmoney>${esc(T('AddMoney'))}</button>` : `<b>${board.money.total}</b>`;
        const take = open && actor ? `<p><label>${esc(T('YouTake'))}</label> <input type="number" min="0" step="1" data-money value="${mine}" style="width:6em"> <button data-money-set class="gold">${esc(T('Set'))}</button></p>` : '';
        return `<h4>${esc(T('Money'))} (Solar)</h4><p>${esc(T('Pool'))}: ${pool}</p><table style="width:100%"><tbody>${rows}</tbody></table><p><small>${esc(T('Rest'))}: ${rest}</small></p>${take}`;
    }

    #logHtml() {
        const log = readLog().slice(0, 8);
        if (!log.length) return '';
        return `<h4>${esc(T('Protocol'))}</h4>${log.map((e) => `<details><summary>${esc(e.name || T('Title'))} <small>${esc(new Date(e.at).toLocaleString(game.i18n?.lang))}</small></summary><small>${e.lines.map((l) => `${esc(l.qty > 1 ? `${l.qty}× ` : '')}${esc(l.name)} → ${esc(l.to ?? T('NotTakenShort'))}`).join('<br>')}${e.money.taken.length ? `<br>Solar: ${e.money.taken.map((m) => `${esc(m.actor)} ${m.amount}`).join(', ')}` : ''}</small></details>`).join('')}`;
    }

    #footer(board, gm) {
        if (!gm) return '<footer></footer>';
        const check = B.canClose(board);
        const buttons = [];
        if (board.status === 'draft') buttons.push(`<button data-tokens class="gold">${esc(T('AddFromTokens'))}</button>`, `<button data-random title="${esc(T('RandomLootTip'))}">${esc(T('RandomLoot'))}</button>`, `<button data-open class="gold">${esc(T('OpenBoard'))}</button>`);
        if (board.status === 'open') buttons.push(`<button data-tokens>${esc(T('AddFromTokens'))}</button>`, `<button data-random title="${esc(T('RandomLootTip'))}">${esc(T('RandomLoot'))}</button>`, `<button data-close class="gold" ${check.ok ? '' : 'disabled'} title="${esc(check.ok ? '' : T('CloseDisputed'))}">${esc(T('CloseBoard'))}</button>`);
        buttons.push(`<button data-discard>${esc(T('Discard'))}</button>`);
        return `<footer>${buttons.join('')}${board.status === 'draft' ? `<small>${esc(T('DraftHint'))}</small>` : ''}</footer>`;
    }

    async _replaceHTML(html, content) {
        content.innerHTML = html;
        const q = (s) => content.querySelectorAll(s);
        const board = () => currentBoard();
        q('[data-new]').forEach((el) => el.addEventListener('click', () => lootOp('new', { name: content.querySelector('[data-name]')?.value ?? '' })));
        q('[data-actor]').forEach((el) => el.addEventListener('change', () => { this.#actorId = el.value; this.render(); }));
        q('[data-mark]').forEach((el) => el.addEventListener('click', () => {
            const l = board()?.lines.find((x) => x.id === el.dataset.mark);
            lootOp(l?.claims.includes(this.#actorId) ? 'unclaim' : 'claim', { lineId: el.dataset.mark, actorId: this.#actorId });
        }));
        q('[data-assign]').forEach((el) => el.addEventListener('change', () => lootOp('assign', { lineId: el.dataset.assign, actorId: el.value || null })));
        q('[data-remove]').forEach((el) => el.addEventListener('click', () => lootOp('remove', { lineId: el.dataset.remove })));
        q('[data-split]').forEach((el) => el.addEventListener('click', async () => {
            const l = board()?.lines.find((x) => x.id === el.dataset.split);
            const qty = await DialogV2.prompt({ window: { title: T('Split') }, content: `<p>${esc(T('SplitText', { name: l?.name, n: l?.qty }))}</p><input type="number" name="n" min="1" max="${(l?.qty ?? 2) - 1}" value="1">`, ok: { label: T('Split'), callback: (e, b) => Number(b.form.elements.n.value) }, rejectClose: false, modal: false }).catch(() => null);
            if (qty) lootOp('split', { lineId: el.dataset.split, qty });
        }));
        q('[data-money-set]').forEach((el) => el.addEventListener('click', () => {
            const n = Number(content.querySelector('[data-money]')?.value);
            const b = board();
            const probe = b ? B.setMoneyClaim(structuredClone(b), this.#actorId, n) : null;
            if (probe && !probe.ok) return ui.notifications.warn(T(`Rejected.${probe.reason}`, T('Rejected.other')) + (probe.available !== undefined ? ` (${probe.available})` : ''));
            lootOp('money', { actorId: this.#actorId, amount: n });
        }));
        q('[data-total]').forEach((el) => el.addEventListener('change', () => lootOp('setMoneyTotal', { amount: Number(el.value) })));
        q('[data-addmoney]').forEach((el) => el.addEventListener('click', async () => {
            const n = await DialogV2.prompt({ window: { title: T('AddMoney') }, content: `<input type="number" name="n" min="1" step="1" value="100" style="width:100%"> Solar`, ok: { label: T('AddMoney'), callback: (e, b) => Number(b.form.elements.n.value) }, rejectClose: false, modal: false }).catch(() => null);
            if (n) lootOp('addMoney', { amount: n });
        }));
        q('[data-tokens]').forEach((el) => el.addEventListener('click', () => this.#addTokens()));
        q('[data-random]').forEach((el) => el.addEventListener('click', () => this.#addRandom()));
        q('[data-open]').forEach((el) => el.addEventListener('click', () => lootOp('open')));
        q('[data-close]').forEach((el) => el.addEventListener('click', async () => {
            const ok = await DialogV2.confirm({ window: { title: T('CloseBoard') }, content: `<p>${esc(T('CloseConfirm'))}</p>`, rejectClose: false, modal: false }).catch(() => false);
            if (ok) lootOp('close');
        }));
        q('[data-discard]').forEach((el) => el.addEventListener('click', async () => {
            const ok = await DialogV2.confirm({ window: { title: T('Discard') }, content: `<p>${esc(T('DiscardConfirm'))}</p>`, rejectClose: false, modal: false }).catch(() => false);
            if (ok) lootOp('discard');
        }));
    }

    async #addRandom() {
        const tokens = canvas?.tokens?.controlled ?? [];
        if (!tokens.length) return ui.notifications.warn(T('NoTokens'));
        const r = await rollRandomLoot(tokens);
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
            const ok = await DialogV2.confirm({ window: { title: T('AddFromTokens') }, content: `<p>${esc(T('AlreadyLooted', { names: looted.map((t) => t.name).join(', ') }))}</p>`, rejectClose: false, modal: false }).catch(() => false);
            if (!ok) return;
        }
        const { lines, skipped } = linesOfTokens(tokens);
        if (!lines.length) return ui.notifications.info(T('NothingToLoot'));
        lootOp('addLines', { lines });
        const id = currentBoard()?.id;
        for (const t of tokens) await t.document.setFlag(SYSTEM_ID, 'looted', id).catch(() => {});
        ui.notifications.info(T('Added', { n: lines.length, skipped }));
    }

    _onRender() {
        if (this.#hooked) return;
        this.#hooked = true;
        let timer = null;
        const again = () => { clearTimeout(timer); timer = setTimeout(() => this.rendered && this.render(), 120); };
        // the very first save CREATES the setting document (createSetting), later saves update it (updateSetting)
        for (const h of ['createSetting', 'updateSetting']) Hooks.on(h, (s) => s.key === `${SYSTEM_ID}.${LOOT_BOARD}` && again());
        for (const h of ['updateActor', 'createActor', 'deleteActor']) Hooks.on(h, again);
    }
}
