/** Dialogs for Solar and for giving items. A transfer id is made when the dialog opens: sending the same dialog twice books once. */
import { amountOf } from '../rules/solar.mjs';
import { bookOwnSolar, newId, requestItemTransfer, requestSolarTransfer } from '../actions/transfers.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';
import { solarView } from '../actions/transfers-view.mjs';
import { tr } from '../i18n.mjs';

const { DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const field = (label, input) => `<div class="form-group"><label>${esc(label)}</label><div class="form-fields">${input}</div></div>`;

/**
 * The account behind the balance: recent bookings and the actions (earn, spend, buy, give). The sheet only shows the balance.
 * A player without ownership only reads the log.
 */
export async function openSolarAccount(actor) {
    const view = solarView(actor);
    const rows = view.log.map((e) => `<li><span class="grow">${esc(e.kindText)}${e.who ? ` ${esc(e.who)}` : ''}${e.note ? ` <small>${esc(e.note)}</small>` : ''}</span> <strong>${e.sign}${e.amount}</strong> <small>= ${e.balance}</small></li>`).join('');
    const content = `<p class="dh-solar-balance">${esc(tr('DH2.Solar.Panel'))}: <strong>${view.balance}</strong></p>
        <h4>${esc(tr('DH2.Solar.Log'))}</h4>
        <ul class="rows dh-solar-log">${rows || `<li class="empty">${esc(tr('DH2.Solar.Empty'))}</li>`}</ul>`;
    const act = (action, icon, label) => ({ action, label: `<i class="fa-solid ${icon}"></i> ${esc(label)}`, callback: () => action });
    const buttons = view.canEdit
        ? [act('earn', 'fa-circle-plus', tr('DH2.Solar.Earn')), act('spend', 'fa-circle-minus', tr('DH2.Solar.Spend')), act('buy', 'fa-cart-shopping', tr('DH2.Trade.Buy')), act('give', 'fa-hand-holding-dollar', tr('DH2.Solar.Give'))]
        : [];
    buttons.push({ action: 'close', label: esc(tr('DH2.Solar.Close')), default: true, callback: () => 'close' });
    const choice = await DialogV2.wait({ classes: ['dh-ui', 'dh-dialog'], window: { title: `${tr('DH2.Solar.Account')}: ${actor.name}` }, content, buttons, rejectClose: false });
    if (choice === 'earn' || choice === 'spend') return openSolarBooking(actor, choice);
    if (choice === 'give') return openSolarGive(actor);
    if (choice === 'buy') return (await import('./trade-dialogs.mjs')).openBuy(actor);
}

const recipients = (actor, types) => game.actors.filter((a) => types.includes(a.type) && a.id !== actor.id && (game.user.isGM || a.testUserPermission(game.user, 'LIMITED')));
const recipientField = (list) => field(tr('DH2.Solar.To'), `<select name="to">${list.map((a) => `<option value="${esc(a.uuid)}">${esc(a.name)}</option>`).join('')}</select>`);
const ask = (title, content, label) =>
    DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title },
        content,
        ok: { label, callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
        rejectClose: false,
    });

/** Earn or spend on the own character */
export async function openSolarBooking(actor, kind) {
    const txId = newId();
    const data = await ask(tr(`DH2.Solar.${kind === 'earn' ? 'EarnTitle' : 'SpendTitle'}`), field(tr('DH2.Solar.Amount'), '<input type="number" name="amount" min="1" step="1" autofocus />') + field(tr('DH2.Solar.Note'), '<input type="text" name="note" />'), tr('DH2.Solar.Book'));
    if (!data) return;
    if (amountOf(data.amount) === null) return ui.notifications.warn(tr('DH2.Solar.Refused.amount'));
    await bookOwnSolar(actor, { txId, kind, amount: data.amount, note: data.note });
}

export async function openSolarGive(actor) {
    const list = recipients(actor, ['acolyte']);
    if (!list.length) return ui.notifications.warn(tr('DH2.Solar.NoRecipient'));
    const txId = newId();
    const data = await ask(tr('DH2.Solar.GiveTitle'), recipientField(list) + field(tr('DH2.Solar.Amount'), '<input type="number" name="amount" min="1" step="1" />'), tr('DH2.Solar.Give'));
    if (!data) return;
    const to = list.find((a) => a.uuid === data.to);
    if (!to) return;
    if (amountOf(data.amount) === null) return ui.notifications.warn(tr('DH2.Solar.Refused.amount'));
    requestSolarTransfer({ from: actor, to, amount: data.amount, txId });
}

export async function openItemGive(actor, itemId, { copy = false } = {}) {
    const item = actor.items.get(itemId);
    if (!item) return;
    const list = copy ? game.actors.filter((a) => ['acolyte', 'npc'].includes(a.type)) : recipients(actor, ['acolyte', 'npc']);
    if (!list.length) return ui.notifications.warn(tr('DH2.Solar.NoRecipient'));
    const have = quantityOf(item);
    const txId = newId();
    const data = await ask(tr(copy ? 'DH2.Transfer.CopyTitle' : 'DH2.Transfer.GiveTitle', { item: item.name }), recipientField(list) + field(tr('DH2.Transfer.Quantity'), `<input type="number" name="qty" min="1" max="${have}" step="1" value="1" />`), tr(copy ? 'DH2.Transfer.Copy' : 'DH2.Solar.Give'));
    if (!data) return;
    const to = list.find((a) => a.uuid === data.to);
    if (!to) return;
    requestItemTransfer({ from: actor, itemId, to, qty: data.qty, txId, copy });
}
