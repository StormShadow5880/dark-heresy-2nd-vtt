/** Loads the table of the starting Solar (src/data/mrg-start-solar.json, shipped with the system). Returns the table or null; never throws. */
import { SYSTEM_ID } from '../system-id.mjs';
import { startSolarTable } from '../rules/start-solar.mjs';

let cache = null;
export async function loadStartSolar() {
    if (cache) return cache;
    try {
        const response = await fetch(`systems/${SYSTEM_ID}/data/mrg-start-solar.json`);
        if (!response.ok) return null;
        cache = startSolarTable(await response.json());
    } catch (error) {
        console.warn('Dark Heresy 2e | starting Solar table', error);
    }
    return cache;
}
