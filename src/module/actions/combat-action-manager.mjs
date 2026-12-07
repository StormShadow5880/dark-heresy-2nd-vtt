import { handleBleeding, handleOnFire } from '../rules/active-effects.mjs';
import { onTurnStart } from '../ui/sustain-dialog.mjs';

export class CombatActionManager {
    combatTurnHook;
    combatRoundHook;
    combatStartHook;
    combatUpdateHook;

    initializeHooks() {
        // Initialize Combat Hooks
        this.combatTurnHook = Hooks.on('combatTurn', async (combat, data) => await this.updateCombat(combat, data));
        this.combatRoundHook = Hooks.on('combatRound', async (combat, data) => await this.updateCombat(combat, data));
        // combatTurn / combatRound / combatStart only run on the client of the one who pressed the button (the GM). The change of the combat
        // itself reaches EVERY client: there the responsible one (the player of the character) opens the "Holding the Warp" dialog.
        this.combatUpdateHook = Hooks.on('updateCombat', (combat, changes) => {
            if (!combat?.started || (changes?.turn === undefined && changes?.round === undefined)) return;
            onTurnStart(combat).catch((err) => console.error('Dark Heresy | sustained powers', err));
        });
    }

    disableHooks() {
        game.dh.log('Disabling Hooks', {'cth': this.combatTurnHook, 'crh': this.combatRoundHook})
        Hooks.off('combatTurn', this.combatTurnHook);
        Hooks.off('combatRound', this.combatRoundHook);
        Hooks.off('combatStart', this.combatStartHook);
        Hooks.off('updateCombat', this.combatUpdateHook);
    }

    async updateCombat(combat, data) {
        // Only Run on the first GM -- so it will only run once
        if(game.userId === this.getFirstGM()) {
            game.dh.log('updateCombat - this should only be running on first GM');
            this.processCombatActiveEffects(combat, data);
        }
    }

    async processCombatActiveEffects(combat, data) {
        const currentCombatant = combat.turns[data.turn];
        game.dh.log('processCombatActiveEffects', currentCombatant);

        if (currentCombatant) {
            // Handle Actor Effects
            if(currentCombatant.actor && currentCombatant.actor.effects) {
                for(const effect of currentCombatant.actor.effects.contents) {
                    // On Fire!
                    if(effect.name === 'Burning') {
                        await handleOnFire(currentCombatant.actor);
                    } else if (effect.name === 'Bleeding') {
                        await handleBleeding(currentCombatant.actor);
                    }
                }
            }
        }
    }

    getFirstGM() {
        for(const user of game.users.contents) {
            if (user.active && user.isGM) return user.id;
        }
    }
}



export const DHCombatActionManager = new CombatActionManager();
