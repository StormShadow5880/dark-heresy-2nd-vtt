/**
 * Curios: the GM rolls the D100 table or picks an entry and hands it to a character. No trade, no price, no player request. Runs on the GM's
 * own client (only a GM sees the tab); the assignment is made once per click.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { validRoll } from '../rules/market/curios.mjs';
import { curioList } from './services-service.mjs';

const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

/** Rolls 1d100 (shown in the chat); returns { n, curio } or null */
export async function rollCurio() {
    if (!game.user.isGM) return null;
    const list = await curioList();
    if (!list) return (ui.notifications.error(T('Curio.Incomplete')), null);
    const roll = await new Roll('1d100').evaluate();
    await roll.toMessage({ flavor: T('Curio.RollFlavor') });
    const n = roll.total;
    return validRoll(n) && list.has(n) ? { n, curio: list.get(n) } : null;
}

/** Hands the curio to a character (a copy of the compendium item, quantity 1) */
export async function giveCurio({ actor, key }) {
    if (!game.user.isGM || !actor) return null;
    const source = await fromUuid(key).catch(() => null);
    if (!source || source.pack !== `${SYSTEM_ID}.mrg-curios`) return null;
    const data = source.toObject();
    delete data._id;
    data.system = { ...data.system, quantity: 1 };
    const [item] = await actor.createEmbeddedDocuments('Item', [data]);
    await ChatMessage.create({ content: `<div class="dh-ui dh-card"><p class="dh-note">${esc(T('Curio.Given', { item: source.name, who: actor.name }))}</p></div>`, whisper: game.users.filter((u) => u.isGM).map((u) => u.id) });
    return item;
}
