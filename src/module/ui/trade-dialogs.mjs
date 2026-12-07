/** Dialogs for buying and selling. The transaction id is made when the dialog opens: confirming twice books once. */
import { tr } from '../i18n.mjs';
import { amountOf, balanceOf } from '../rules/solar.mjs';
import { planBuy, planSell } from '../rules/trade.mjs';
import { buyItem, buyableItems, sellItem } from '../actions/trade.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';
import { newId } from '../actions/transfers.mjs';

const { DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const field = (label, input) => `<div class="form-group"><label>${esc(label)}</label><div class="form-fields">${input}</div></div>`;

/** Shows what is about to happen and asks to confirm (item, quantity, unit price, total, balance before and after) */
async function confirmSummary({ title, rows, yes }) {
    return DialogV2.confirm({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title },
        content: `<table class="dtable"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`,
        yes: { label: yes },
        rejectClose: false,
        modal: false,
    });
}

export async function openBuy(actor) {
    const items = await buyableItems();
    if (!items.length) return ui.notifications.warn(tr('DH2.Trade.NoOffer'));
    const txId = newId();
    const gm = game.user.isGM;
    const content = `<datalist id="dh-buy-items">${items.map((i) => `<option value="${esc(i.name)}">${i.price}</option>`).join('')}</datalist>
        ${field(tr('DH2.Trade.Item'), '<input type="text" name="item" list="dh-buy-items" autofocus autocomplete="off" />')}
        ${field(tr('DH2.Trade.Quantity'), '<input type="number" name="qty" min="1" step="1" value="1" />')}
        ${field(tr('DH2.Trade.UnitPrice'), `<input type="number" name="unit" min="1" step="1" ${gm ? '' : 'readonly'} />`)}
        <p class="hint" data-total></p>`;
    const data = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: tr('DH2.Trade.BuyTitle') },
        content,
        render: (event, dialog) => {
            const form = dialog.element.querySelector('form');
            const refresh = (fromItem) => {
                const found = items.find((i) => i.name.toLowerCase() === form.elements.item.value.trim().toLowerCase());
                if (fromItem && found) form.elements.unit.value = found.price;
                const plan = planBuy({ account: accountOf(actor), unitPrice: form.elements.unit.value, qty: form.elements.qty.value });
                form.querySelector('[data-total]').textContent = found && plan.total ? tr('DH2.Trade.Total', { total: plan.total, balance: balanceOf(accountOf(actor)) }) : '';
            };
            form.elements.item.addEventListener('input', () => refresh(true));
            form.elements.qty.addEventListener('input', () => refresh(false));
            form.elements.unit.addEventListener('input', () => refresh(false));
        },
        ok: { label: tr('DH2.Trade.Continue'), callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
        rejectClose: false,
    });
    if (!data) return;
    const item = items.find((i) => i.name.toLowerCase() === String(data.item).trim().toLowerCase());
    if (!item) return ui.notifications.warn(tr('DH2.Trade.Unknown'));
    // players buy at the price of the list; only the GM may confirm another price
    const unit = gm ? data.unit : item.price;
    const plan = planBuy({ account: accountOf(actor), unitPrice: unit, qty: data.qty });
    if (!plan.ok && plan.reason !== 'funds') return ui.notifications.warn(tr(`DH2.Trade.Refused.${plan.reason}`, plan));
    if (plan.reason === 'funds') return ui.notifications.warn(tr('DH2.Trade.Refused.funds', plan));
    const ok = await confirmSummary({
        title: tr('DH2.Trade.ConfirmBuy'),
        yes: tr('DH2.Trade.Buy'),
        rows: [[tr('DH2.Trade.Item'), item.name], [tr('DH2.Trade.Quantity'), plan.qty], [tr('DH2.Trade.UnitPrice'), plan.unit], [tr('DH2.Trade.TotalPrice'), plan.total], [tr('DH2.Trade.Balance'), `${plan.balance} → ${plan.balance - plan.total}`]],
    });
    if (ok) await buyItem(actor, { uuid: item.uuid, qty: plan.qty, unitPrice: plan.unit, txId });
}

export async function openSell(actor, itemId) {
    const item = actor.items.get(itemId);
    if (!item) return;
    const txId = newId();
    const gm = game.user.isGM;
    const have = quantityOf(item);
    const price = Number(item.system?.price) || 0;
    const data = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: tr('DH2.Trade.SellTitle', { item: item.name }) },
        content: field(tr('DH2.Trade.Quantity'), `<input type="number" name="qty" min="1" max="${have}" step="1" value="1" />`) + field(tr('DH2.Trade.SellPrice'), `<input type="number" name="unit" min="1" step="1" value="${price || ''}" ${gm ? '' : 'readonly'} />`) + `<p class="hint">${esc(tr('DH2.Trade.NoDiscount'))}</p>`,
        ok: { label: tr('DH2.Trade.Continue'), callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
        rejectClose: false,
    });
    if (!data) return;
    const plan = planSell({ owned: have, equipped: !!item.system?.equipped, unitPrice: gm ? data.unit : price, qty: data.qty });
    if (!plan.ok) return ui.notifications.warn(tr(`DH2.Trade.Refused.${plan.reason}`, plan));
    const ok = await confirmSummary({
        title: tr('DH2.Trade.ConfirmSell'),
        yes: tr('DH2.Trade.Sell'),
        rows: [[tr('DH2.Trade.Item'), item.name], [tr('DH2.Trade.Quantity'), plan.qty], [tr('DH2.Trade.SellPrice'), plan.unit], [tr('DH2.Trade.TotalPrice'), plan.total], [tr('DH2.Trade.Balance'), `${balanceOf(accountOf(actor))} → ${balanceOf(accountOf(actor)) + plan.total}`]],
    });
    if (ok) await sellItem(actor, { itemId, qty: plan.qty, unitPrice: plan.unit, txId });
}
