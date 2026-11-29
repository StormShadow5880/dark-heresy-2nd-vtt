import { SYSTEM_ID } from './system-id.mjs';
import { meleeModeOf } from './rules/opposed-melee.mjs';

/** The melee rules of the world (read when an attack is made; a card keeps its mode) */
export const meleeRulesMode = () => {
    try {
        return meleeModeOf(game.settings.get(SYSTEM_ID, 'melee-rules'));
    } catch {
        return 'dh2';
    }
};
