import { ActorContainerSheet } from './actor-container-sheet.mjs';

/**
 * The vehicle sheet in the dossier look (same style as the character sheet). A single page: hull, armour, movement,
 * weapons and traits. Item buttons use the shared item actions (create, edit, roll, delete).
 */
export class VehicleSheet extends ActorContainerSheet {
    static DEFAULT_OPTIONS = {
        classes: ['dossier', 'dossier--vehicle'],
        position: { width: 900, height: 760 },
    };

    static DEFAULT_TAB = 'main';

    static PARTS = {
        sheet: { template: `systems/dark-heresy-2nd/templates/actor/actor-vehicle-sheet.hbs`, scrollable: ['.dossier-vehicle'] },
    };

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const items = [...this.actor.items];
        const sys = this.actor.system;
        const max = Number(sys.integrity?.max) || 0;
        const value = Number(sys.integrity?.value) || 0;
        context.vehicle = {
            weapons: items.filter((i) => i.type === 'weapon').map((i) => ({
                id: i.id, name: i.name, img: i.img, class: i.system.class, type: i.system.type, equipped: !!i.system.equipped,
            })),
            traits: items.filter((i) => i.type === 'trait').map((i) => ({ id: i.id, name: i.name, img: i.img })),
            integrityPct: max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0,
        };
        return context;
    }

    async _onItemDamage(event) {
        event.preventDefault();
        game.dh.warn('Vehicle weapons do not roll damage yet.');
    }
}
