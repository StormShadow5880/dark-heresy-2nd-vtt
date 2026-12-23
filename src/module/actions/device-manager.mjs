/**
 * Switches of the powered equipment on the sheet (rules/powered-device.mjs plans, this file writes the state to the item instance).
 * The time is the world time of the imperial clock. Every switch reads the state fresh, plans, writes once; a running switch ignores a second click.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { DEVICE_FLAG, addTank, charge, deviceSpec, durationText, remainingAt, settle, swapTank, switchOff, switchOn } from '../rules/powered-device.mjs';
import { book } from '../rules/solar.mjs';
import { accountOf } from './transfers-view.mjs';

const busy = new Set();
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const now = () => Number(game.time?.worldTime) || 0;
const stateOf = (item) => item.getFlag(SYSTEM_ID, DEVICE_FLAG);

const say = (actor, text) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${esc(text)}</p>` });

async function run(actor, item, plan, message) {
    if (!(game.user.isGM || actor.isOwner)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const spec = deviceSpec(item?.name);
    if (!spec) return;
    const key = item.uuid;
    if (busy.has(key)) return;
    busy.add(key);
    try {
        const t = now();
        const result = plan(spec, stateOf(item), t);
        if (!result.ok) {
            const reasons = { empty: 'It is empty: charge it or change the tank.', already: 'Nothing to do.', reserve: 'No reserve tank.', notank: 'This device has no tank.' };
            return ui.notifications.warn(reasons[result.reason] ?? 'Not possible.');
        }
        await item.setFlag(SYSTEM_ID, DEVICE_FLAG, result.state);
        if (message) await say(actor, message(item, remainingAt(spec, settle(spec, result.state, t), t)));
    } finally {
        busy.delete(key);
    }
}

export const toggleDevice = async (actor, item) => {
    const spec = deviceSpec(item?.name);
    if (!spec) return;
    const on = settle(spec, stateOf(item), now()).on;
    return on
        ? run(actor, item, switchOff, (i, left) => `${actor.name} switches off the ${i.name} (${durationText(left)} left).`)
        : run(actor, item, switchOn, (i, left) => `${actor.name} switches on the ${i.name} (${durationText(left)} left).`);
};

export const chargeDevice = (actor, item) => run(actor, item, charge, (i) => `${actor.name} charges the ${i.name}.`);
export const changeTank = (actor, item) => run(actor, item, swapTank, (i) => `${actor.name} changes the tank of the ${i.name} (one action).`);

/** Buys a reserve tank for its price in Solar: booked once, the tank only when the booking worked */
export async function buyTank(actor, item) {
    const spec = deviceSpec(item?.name);
    if (!spec?.tank) return;
    if (!(game.user.isGM || actor.isOwner)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const key = `${item.uuid}#tank`;
    if (busy.has(key)) return;
    busy.add(key);
    try {
        const booked = book(accountOf(actor), { id: foundry.utils.randomID(), kind: 'spend', amount: spec.tank.price, who: game.user.name, note: `${item.name}: reserve tank`, at: now() });
        if (!booked.ok) return ui.notifications.warn(booked.reason === 'funds' ? 'Not enough Solar.' : 'The booking failed.');
        await actor.update({ 'system.solar': booked.account.balance, [`flags.${SYSTEM_ID}.solarLog`]: booked.account.log });
        await item.setFlag(SYSTEM_ID, DEVICE_FLAG, addTank(spec, stateOf(item), now()).state);
        await say(actor, `${actor.name} buys a reserve tank for the ${item.name} (${spec.tank.price} Solar).`);
    } finally {
        busy.delete(key);
    }
}
