import { processTurnStart } from '../combat/conditions.mjs';
import { sweepTactical } from '../tactical/tactical-actions.mjs';
import { onTurnStart } from '../ui/sustain-dialog.mjs';

/**
 * Combat hooks. The change of the combat reaches EVERY client: there the responsible one (the player of the character) opens the
 * "Holding the Warp" dialog, and the active GM client does the duties of the conditions (Bleeding, Burning, Stunned) of the character whose
 * turn starts. Those duties are claimed once per round and character (combat/conditions.mjs), so nothing happens twice.
 */
export class CombatActionManager {
    combatUpdateHook;

    initializeHooks() {
        this.combatUpdateHook = Hooks.on('updateCombat', (combat, changes) => {
            if (!combat?.started || (changes?.turn === undefined && changes?.round === undefined)) return;
            onTurnStart(combat).catch((err) => console.error('Dark Heresy | sustained powers', err));
            processTurnStart(combat);
            sweepTactical(combat).catch((err) => console.error('Dark Heresy | tactical actions', err));
        });
    }

    disableHooks() {
        game.dh.log('Disabling Hooks', { updateCombat: this.combatUpdateHook });
        Hooks.off('updateCombat', this.combatUpdateHook);
    }
}

export const DHCombatActionManager = new CombatActionManager();
