import { AcolyteDossierSheet } from './dossier-sheet.mjs';

const T = 'systems/dark-heresy-2nd/templates/actor/dossier';

/**
 * The NPC sheet: the character sheet (dossier) without advancement and biography. Same parts, same actions; the context
 * (dossier-sheet.mjs) leaves out what only characters have (origin, aptitudes, experience, patron).
 */
export class NpcDossierSheet extends AcolyteDossierSheet {
    static DEFAULT_OPTIONS = {
        classes: ['dossier', 'dossier--npc'],
        position: { width: 1000, height: 760 },
    };

    static PARTS = {
        header: { template: `${T}/header.hbs` },
        nav: { template: `${T}/nav.hbs` },
        overview: { template: `${T}/overview.hbs`, scrollable: [''] },
        skills: { template: `${T}/skills.hbs`, scrollable: [''] },
        combat: { template: `${T}/combat.hbs`, scrollable: [''] },
        gear: { template: `${T}/gear.hbs`, scrollable: [''] },
        talents: { template: `${T}/talents.hbs`, scrollable: [''] },
        psychic: { template: `${T}/psychic.hbs`, scrollable: [''] },
    };
}
