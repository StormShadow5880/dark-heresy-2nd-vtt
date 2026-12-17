/**
 * Manufactorum: booking a service. The client sends the service, the character and (GM, quote services) a price; the executor GM loads the
 * service from the system compendium, checks trade, place and world again and books through actions/market-service-flow.mjs.
 * A service is no item: nothing is added to the inventory, nothing is stocked, nothing can be sold again.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { intake, marketStamp } from './intake.mjs';
import { hasGM, isExecutor, sendRequest } from '../actions/gm-executor.mjs';
import { serviceFlow } from '../actions/market-service-flow.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { planService, serviceOf } from '../rules/market/services.mjs';
import { MRG_PACKS } from '../rules/market/mrg.mjs';
import { tradeStatus } from '../rules/market/location.mjs';
import { byIdOf } from '../rules/market/location-model.mjs';
import { newEntry } from '../rules/market/history.mjs';
import { locationLabel, recordHistory } from './history-service.mjs';
import { currentLocation, marketOn, marketState } from './location-store.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const chat = (title, lines) => ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(title)}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>` });
const writeAccount = (actor, account) => actor.update({ 'system.solar': account.balance, [`flags.${SYSTEM_ID}.solarLog`]: account.log });

async function runService({ actorId, userId, orderId, serviceKey, quote }) {
    const actor = game.actors.get(actorId);
    const user = game.users.get(userId);
    const mayAct = !!user && actor?.type === 'acolyte' && (user.isGM || actor.testUserPermission(user, 'OWNER'));
    if (!mayAct) return (ui.notifications.warn(tr('DH2.Transfer.Refused.type')), { status: 'refused' });
    const source = await fromUuid(serviceKey).catch(() => null);
    // only a service of the MRG service compendium of this system
    if (!source || source.documentName !== 'Item' || source.pack !== `${SYSTEM_ID}.${MRG_PACKS.services}`) return { status: 'refused', reason: 'invalid' };
    const service = serviceOf(source);
    const loc = currentLocation();
    const trade = tradeStatus(loc, byIdOf(marketState()));
    const plan = planService(service, { tradeOk: trade.ok, buyEnabled: loc?.buyEnabled, worldType: loc?.worldType ?? null, isGM: !!user.isGM, quote, balance: accountOf(actor).balance });
    if (!plan.ok) {
        ui.notifications.warn(T(`Service.Refused.${plan.reason}`, { service: service?.name ?? '', price: plan.price ?? '' }));
        return { status: 'refused', reason: plan.reason };
    }
    const result = await serviceFlow({
        orderId,
        actorName: actor.name,
        userName: user.name ?? '',
        at: game.time?.worldTime ?? null,
        service,
        plan,
        readAccount: () => accountOf(actor),
        writeAccount: (a) => writeAccount(actor, a),
        warn: (t) => ui.notifications.warn(t),
        tell: (title, lines) => chat(title, lines),
    });
    if (result?.status === 'done') {
        await recordHistory(newEntry({ id: orderId, kind: 'service', at: game.time.worldTime, actorId: actor.id, actorName: actor.name, userName: user.name ?? '', locationName: locationLabel(), lines: [{ name: service.name, qty: 1, unit: plan.price, sum: plan.price }], total: plan.price, created: [] }));
    }
    return result;
}

/** `orderId` is made when the button is pressed (a double click or a second client books once) */
export function requestService({ actor, serviceKey, quote = null, orderId = foundry.utils.randomID(16) }) {
    if (!marketOn()) return;
    const data = { type: 'market-service', actorId: actor.id, userId: game.user.id, orderId, opId: orderId, stamp: marketStamp(), serviceKey, quote };
    if (isExecutor()) return intake(data, runService);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    return sendRequest(data);
}

export function registerServices() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type !== 'market-service' || !isExecutor()) return;
        intake(data, runService);
    });
}
