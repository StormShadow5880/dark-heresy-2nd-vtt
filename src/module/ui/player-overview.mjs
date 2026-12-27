/**
 * Player overview data (GM only, read-only): EP, Solar and gear of all player characters; one table for the party, one view per character.
 * The numbers come from what the characters record (xpLog, solarLog, items); see rules/overview.mjs.
 */
import { SYSTEM_ID } from '../system-id.mjs';

/** Item types that are belongings (no talents, traits, powers or injuries) */
const GEAR_TYPES = ['ammunition', 'armour', 'armourModification', 'backpack', 'consumable', 'cybernetic', 'drug', 'forceField', 'gear', 'tool', 'weapon', 'weaponModification'];

/** The player characters (an owner who is not a GM) as plain data for the pure module */
export function readCharacters() {
    return game.actors.filter((a) => a.type === 'acolyte' && a.hasPlayerOwner).map((a) => ({
        id: a.id,
        name: a.name,
        xp: { total: a.system?.experience?.total, used: a.system?.experience?.used, log: a.getFlag(SYSTEM_ID, 'xpLog') ?? [] },
        solar: { balance: a.system?.solar, log: a.getFlag(SYSTEM_ID, 'solarLog') ?? [] },
        items: [...a.items].filter((i) => GEAR_TYPES.includes(i.type)).map((i) => ({ name: i.name, type: i.type, qty: i.system?.quantity, start: !!i.getFlag(SYSTEM_ID, 'startItem') })),
        startSolar: a.getFlag(SYSTEM_ID, 'creator')?.startSolar?.amount ?? 0,
    }));
}

/** The player overview is a tab of the GM dashboard */
export const PlayerOverview = { open: async () => (await import('./gm-dashboard.mjs')).GmDashboard.open('players') };
